import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import {
  circularSchema,
  institutionSettingsSchema,
  PERMISSIONS,
  userCreateSchema,
  userUpdateSchema,
  type Permission,
} from '@cas-erp/shared';
import {
  AdmissionApplicationModel,
  AuditEventModel,
  CircularModel,
  CourseModel,
  CourseOfferingModel,
  DepartmentModel,
  EnrollmentModel,
  FeeInvoiceModel,
  InstitutionSettingsModel,
  ProgramModel,
  RoleModel,
  SessionModel,
  UserModel,
} from '../models/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';
import { ensureRoleDefinitions } from '../utils/roles.js';

const router = Router();
router.use(authenticate);

const CORE_SUPER_ADMIN_PERMISSIONS: Permission[] = [
  'dashboard:view',
  'settings:manage',
  'roles:manage',
  'audit:view',
  'users:read',
  'users:write',
];

function handleError(res: Response, err: any, fallback = 'Internal server error'): void {
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    res.status(409).json({
      error: `Duplicate value for ${field}`,
      code: 'DUPLICATE_KEY',
      field,
    });
    return;
  }
  if (err?.name === 'CastError') {
    res.status(400).json({ error: 'Invalid identifier format', code: 'INVALID_ID' });
    return;
  }
  console.error('[AdminRoute]', err);
  res.status(500).json({ error: fallback, code: 'INTERNAL_ERROR' });
}

// GET /dashboard
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const [
      users,
      departments,
      programs,
      courses,
      offerings,
      students,
      faculty,
      pendingAdmissions,
      unpaidInvoices,
      publishedCirculars,
      recentCirculars,
      myOfferings,
      myEnrollments,
    ] = await Promise.all([
      UserModel.countDocuments({}),
      DepartmentModel.countDocuments({ status: 'ACTIVE' }),
      ProgramModel.countDocuments({ status: 'ACTIVE' }),
      CourseModel.countDocuments({ status: 'ACTIVE' }),
      CourseOfferingModel.countDocuments({ status: 'ACTIVE' }),
      UserModel.countDocuments({ roleCode: 'STUDENT', status: 'ACTIVE' }),
      UserModel.countDocuments({ roleCode: { $in: ['FACULTY', 'DEAN_HOD'] }, status: 'ACTIVE' }),
      AdmissionApplicationModel.countDocuments({
        status: { $in: ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED'] },
      }),
      FeeInvoiceModel.countDocuments({ status: { $in: ['UNPAID', 'PARTIAL'] } }),
      CircularModel.countDocuments({ isPublished: true }),
      CircularModel.find({ isPublished: true })
        .sort({ isPinned: -1, publishedAt: -1 })
        .limit(5)
        .lean(),
      user.roleCode === 'FACULTY' || user.roleCode === 'DEAN_HOD'
        ? CourseOfferingModel.countDocuments({ facultyId: user.id, status: 'ACTIVE' })
        : Promise.resolve(0),
      user.roleCode === 'STUDENT'
        ? EnrollmentModel.countDocuments({ studentId: user.id, status: 'ACTIVE' })
        : Promise.resolve(0),
    ]);

    res.json({
      roleCode: user.roleCode,
      metrics: {
        users,
        departments,
        programs,
        courses,
        offerings,
        students,
        faculty,
        pendingAdmissions,
        unpaidInvoices,
        publishedCirculars,
        myOfferings,
        myEnrollments,
      },
      recentCirculars,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load dashboard');
  }
});

// GET /users
router.get('/users', requirePermission('users:read'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.roleCode) filter.roleCode = String(req.query.roleCode);
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.departmentId) filter.departmentId = String(req.query.departmentId);
    if (req.query.programId) filter.programId = String(req.query.programId);

    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { rollNo: regex }, { employeeId: regex }];
    }

    const users = await UserModel.find(filter)
      .select('-passwordHash')
      .populate('departmentId', 'code name')
      .populate('programId', 'code name')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ users });
  } catch (err) {
    handleError(res, err, 'Failed to load users');
  }
});

// POST /users
router.post('/users', requirePermission('users:write'), async (req: Request, res: Response) => {
  const data = parseBody(userCreateSchema, req.body, res);
  if (!data) return;

  try {
    const passwordHash = await bcrypt.hash(data.password, 12);
    const created = await UserModel.create({
      name: data.name,
      email: data.email.toLowerCase().trim(),
      passwordHash,
      roleCode: data.roleCode,
      status: data.status,
      phone: data.phone || '',
      rollNo: data.rollNo || undefined,
      programId: data.programId || null,
      semesterNumber: data.semesterNumber ?? null,
      section: data.section || '',
      parentIds: data.parentIds || [],
      employeeId: data.employeeId || undefined,
      departmentId: data.departmentId || null,
      designation: data.designation || '',
    });

    const user = await UserModel.findById(created._id).select('-passwordHash').lean();

    await logAudit({
      req,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: String(created._id),
      summary: `Created user ${created.email} (${created.roleCode})`,
    });

    res.status(201).json({ user });
  } catch (err) {
    handleError(res, err, 'Failed to create user');
  }
});

// PUT /users/:id
router.put('/users/:id', requirePermission('users:write'), async (req: Request, res: Response) => {
  const data = parseBody(userUpdateSchema, req.body, res);
  if (!data) return;

  try {
    const userId = String(req.params.id);
    const existing = await UserModel.findById(userId);
    if (!existing) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }

    // Protect last active SUPER_ADMIN (BR-15)
    const demotingOrDeactivating =
      existing.roleCode === 'SUPER_ADMIN' &&
      existing.status === 'ACTIVE' &&
      ((data.roleCode && data.roleCode !== 'SUPER_ADMIN') ||
        (data.status && data.status === 'INACTIVE'));

    if (demotingOrDeactivating) {
      const otherActiveSuperAdmins = await UserModel.countDocuments({
        _id: { $ne: existing._id },
        roleCode: 'SUPER_ADMIN',
        status: 'ACTIVE',
      });
      if (otherActiveSuperAdmins === 0) {
        res.status(409).json({
          error: 'Cannot deactivate or demote the last active Super Admin account',
          code: 'LAST_SUPER_ADMIN',
        });
        return;
      }
    }

    const update: Record<string, unknown> = {};
    if (data.name !== undefined) update.name = data.name;
    if (data.email !== undefined) update.email = data.email.toLowerCase().trim();
    if (data.roleCode !== undefined) update.roleCode = data.roleCode;
    if (data.status !== undefined) update.status = data.status;
    if (data.phone !== undefined) update.phone = data.phone;
    if (data.rollNo !== undefined) update.rollNo = data.rollNo || undefined;
    if (data.programId !== undefined) update.programId = data.programId || null;
    if (data.semesterNumber !== undefined) update.semesterNumber = data.semesterNumber;
    if (data.section !== undefined) update.section = data.section;
    if (data.parentIds !== undefined) update.parentIds = data.parentIds;
    if (data.employeeId !== undefined) update.employeeId = data.employeeId || undefined;
    if (data.departmentId !== undefined) update.departmentId = data.departmentId || null;
    if (data.designation !== undefined) update.designation = data.designation;
    if (data.password) {
      update.passwordHash = await bcrypt.hash(data.password, 12);
    }

    const updated = await UserModel.findByIdAndUpdate(
      userId,
      { $set: update },
      { new: true, runValidators: true }
    )
      .select('-passwordHash')
      .lean();

    if (data.status === 'INACTIVE') {
      await SessionModel.updateMany(
        { userId: existing._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    await logAudit({
      req,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: userId,
      summary: `Updated user ${existing.email}`,
    });

    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update user');
  }
});

// DELETE /users/:id (soft-deactivate)
router.delete('/users/:id', requirePermission('users:write'), async (req: Request, res: Response) => {
  try {
    const userId = String(req.params.id);
    const existing = await UserModel.findById(userId);
    if (!existing) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }

    if (existing.roleCode === 'SUPER_ADMIN' && existing.status === 'ACTIVE') {
      const otherActiveSuperAdmins = await UserModel.countDocuments({
        _id: { $ne: existing._id },
        roleCode: 'SUPER_ADMIN',
        status: 'ACTIVE',
      });
      if (otherActiveSuperAdmins === 0) {
        res.status(409).json({
          error: 'Cannot deactivate the last active Super Admin account',
          code: 'LAST_SUPER_ADMIN',
        });
        return;
      }
    }

    existing.status = 'INACTIVE';
    await existing.save();

    await SessionModel.updateMany(
      { userId: existing._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await logAudit({
      req,
      action: 'USER_DEACTIVATED',
      entityType: 'User',
      entityId: userId,
      summary: `Soft-deactivated user ${existing.email}`,
    });

    res.json({ ok: true, id: userId, status: 'INACTIVE' });
  } catch (err) {
    handleError(res, err, 'Failed to deactivate user');
  }
});

// GET /roles
router.get(
  '/roles',
  requirePermission('roles:manage', 'users:read'),
  async (_req: Request, res: Response) => {
    try {
      await ensureRoleDefinitions();
      const roles = await RoleModel.find().sort({ code: 1 }).lean();
      res.json({ roles, availablePermissions: PERMISSIONS });
    } catch (err) {
      handleError(res, err, 'Failed to load roles');
    }
  }
);

// PUT /roles/:code
router.put('/roles/:code', requirePermission('roles:manage'), async (req: Request, res: Response) => {
  try {
    const code = String(req.params.code).toUpperCase();
    const role = await RoleModel.findOne({ code });
    if (!role) {
      res.status(404).json({ error: 'Role not found', code: 'NOT_FOUND' });
      return;
    }

    const incomingPermissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.filter((p: unknown): p is Permission =>
          typeof p === 'string' && (PERMISSIONS as readonly string[]).includes(p)
        )
      : null;

    if (!incomingPermissions) {
      res.status(400).json({
        error: 'permissions array is required',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const uniquePermissions = Array.from(new Set(incomingPermissions));

    if (code === 'SUPER_ADMIN') {
      const missingCore = CORE_SUPER_ADMIN_PERMISSIONS.filter(
        (p) => !uniquePermissions.includes(p)
      );
      if (missingCore.length > 0) {
        res.status(409).json({
          error: `Cannot remove core permissions from SUPER_ADMIN: ${missingCore.join(', ')}`,
          code: 'CORE_PERMISSION_LOCKED',
          missingCore,
        });
        return;
      }
    }

    role.permissions = uniquePermissions;
    if (typeof req.body?.description === 'string') {
      role.description = req.body.description;
    }
    await role.save();

    await logAudit({
      req,
      action: 'ROLE_UPDATED',
      entityType: 'Role',
      entityId: code,
      summary: `Updated permissions for role ${code} (${uniquePermissions.length} permissions)`,
    });

    res.json({ role });
  } catch (err) {
    handleError(res, err, 'Failed to update role');
  }
});

// GET /settings
router.get('/settings', async (_req: Request, res: Response) => {
  try {
    const settings = await InstitutionSettingsModel.findOne({ key: 'PRIMARY' }).lean();
    res.json({ settings: settings || null });
  } catch (err) {
    handleError(res, err, 'Failed to load settings');
  }
});

// PUT /settings
router.put('/settings', requirePermission('settings:manage'), async (req: Request, res: Response) => {
  const data = parseBody(institutionSettingsSchema, req.body, res);
  if (!data) return;

  try {
    const settings = await InstitutionSettingsModel.findOneAndUpdate(
      { key: 'PRIMARY' },
      {
        $set: {
          key: 'PRIMARY',
          name: data.name,
          shortName: data.shortName,
          university: data.university,
          city: data.city,
          academicYear: data.academicYear,
          attendanceThreshold: data.attendanceThreshold,
          sessionIdleMinutes: data.sessionIdleMinutes,
          address: data.address || '',
          contactEmail: data.contactEmail || '',
          contactPhone: data.contactPhone || '',
        },
      },
      { upsert: true, new: true, runValidators: true }
    ).lean();

    await logAudit({
      req,
      action: 'SETTINGS_UPDATED',
      entityType: 'InstitutionSettings',
      entityId: 'PRIMARY',
      summary: `Updated institution settings for ${data.name}`,
    });

    res.json({ settings });
  } catch (err) {
    handleError(res, err, 'Failed to update settings');
  }
});

// GET /audit-logs
router.get('/audit-logs', requirePermission('audit:view'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.action) filter.action = String(req.query.action);
    if (req.query.entityType) filter.entityType = String(req.query.entityType);

    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ summary: regex }, { actorEmail: regex }, { action: regex }];
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      AuditEventModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditEventModel.countDocuments(filter),
    ]);

    res.json({
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    handleError(res, err, 'Failed to load audit logs');
  }
});

// GET /circulars
router.get('/circulars', requirePermission('circulars:read'), async (_req: Request, res: Response) => {
  try {
    const circulars = await CircularModel.find()
      .populate('createdBy', 'name email roleCode')
      .sort({ isPinned: -1, publishedAt: -1 })
      .lean();
    res.json({ circulars });
  } catch (err) {
    handleError(res, err, 'Failed to load circulars');
  }
});

// POST /circulars
router.post('/circulars', requirePermission('circulars:write'), async (req: Request, res: Response) => {
  const data = parseBody(circularSchema, req.body, res);
  if (!data) return;

  try {
    const circular = await CircularModel.create({
      ...data,
      publishedAt: data.isPublished ? new Date() : null,
      createdBy: req.user!.id,
    });

    await logAudit({
      req,
      action: 'CIRCULAR_CREATED',
      entityType: 'Circular',
      entityId: String(circular._id),
      summary: `Created circular: ${circular.titleEn}`,
    });

    res.status(201).json({ circular });
  } catch (err) {
    handleError(res, err, 'Failed to create circular');
  }
});

// PUT /circulars/:id
router.put('/circulars/:id', requirePermission('circulars:write'), async (req: Request, res: Response) => {
  const data = parseBody(circularSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const existing = await CircularModel.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'Circular not found', code: 'NOT_FOUND' });
      return;
    }

    const update: Record<string, unknown> = { ...data };
    if (data.isPublished === true && !existing.publishedAt) {
      update.publishedAt = new Date();
    }

    const circular = await CircularModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    await logAudit({
      req,
      action: 'CIRCULAR_UPDATED',
      entityType: 'Circular',
      entityId: id,
      summary: `Updated circular: ${existing.titleEn}`,
    });

    res.json({ circular });
  } catch (err) {
    handleError(res, err, 'Failed to update circular');
  }
});

// DELETE /circulars/:id
router.delete(
  '/circulars/:id',
  requirePermission('circulars:write'),
  async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const deleted = await CircularModel.findByIdAndDelete(id).lean<any>();
      if (!deleted) {
        res.status(404).json({ error: 'Circular not found', code: 'NOT_FOUND' });
        return;
      }

      await logAudit({
        req,
        action: 'CIRCULAR_DELETED',
        entityType: 'Circular',
        entityId: id,
        summary: `Deleted circular: ${deleted.titleEn}`,
      });

      res.json({ ok: true, id });
    } catch (err) {
      handleError(res, err, 'Failed to delete circular');
    }
  }
);

export default router;
