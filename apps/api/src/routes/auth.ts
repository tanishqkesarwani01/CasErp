import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { RoleCode } from '@cas-erp/shared';
import { changePasswordSchema, loginSchema, setupSchema } from '@cas-erp/shared';
import { env } from '../config/env.js';
import { InstitutionSettingsModel, SessionModel, UserModel } from '../models/index.js';
import { authenticate, getSessionIdleMinutes } from '../middleware/auth.js';
import { randomToken, sha256Hex } from '../utils/crypto.js';
import { ensureRoleDefinitions, getPermissionsForRole } from '../utils/roles.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();

const REFRESH_COOKIE_NAME = 'cas_refresh';
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
    maxAge: REFRESH_TTL_MS,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  });
}

function signAccessToken(userId: string, sessionId: string, roleCode: RoleCode): string {
  return jwt.sign({ sub: userId, sid: sessionId, role: roleCode }, env.jwtAccessSecret, {
    expiresIn: '15m',
  });
}

function sanitizeUser(user: any, permissions: string[]) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    roleCode: user.roleCode,
    status: user.status,
    phone: user.phone || '',
    rollNo: user.rollNo || null,
    employeeId: user.employeeId || null,
    departmentId: user.departmentId ? String(user.departmentId) : null,
    programId: user.programId ? String(user.programId) : null,
    semesterNumber: user.semesterNumber ?? null,
    section: user.section || '',
    designation: user.designation || '',
    permissions,
  };
}

function handleRouteError(res: Response, err: any, fallback = 'Internal server error'): void {
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    res.status(409).json({
      error: `Duplicate value for ${field}`,
      code: 'DUPLICATE_KEY',
      field,
    });
    return;
  }
  console.error('[AuthRoute]', err);
  res.status(500).json({ error: fallback, code: 'INTERNAL_ERROR' });
}

// GET /setup-status
router.get('/setup-status', async (_req: Request, res: Response) => {
  try {
    const [userCount, institution] = await Promise.all([
      UserModel.countDocuments(),
      InstitutionSettingsModel.findOne({ key: 'PRIMARY' }).lean(),
    ]);
    res.json({
      needsSetup: userCount === 0,
      institution: institution || null,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to check setup status');
  }
});

// POST /setup
router.post('/setup', async (req: Request, res: Response) => {
  const data = parseBody(setupSchema, req.body, res);
  if (!data) return;

  try {
    const existingUsers = await UserModel.countDocuments();
    if (existingUsers > 0) {
      res.status(409).json({
        error: 'System setup has already been completed',
        code: 'SETUP_ALREADY_COMPLETED',
      });
      return;
    }

    await ensureRoleDefinitions();

    await InstitutionSettingsModel.findOneAndUpdate(
      { key: 'PRIMARY' },
      {
        $set: {
          key: 'PRIMARY',
          name: data.institutionName,
          shortName: data.shortName,
          university: data.university,
          city: data.city,
          academicYear: data.academicYear,
          attendanceThreshold: data.attendanceThreshold,
          sessionIdleMinutes: data.sessionIdleMinutes,
          contactEmail: data.adminEmail.toLowerCase(),
          contactPhone: data.adminPhone || '',
          setupCompletedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    const passwordHash = await bcrypt.hash(data.adminPassword, 12);
    const adminUser = await UserModel.create({
      name: data.adminName,
      email: data.adminEmail.toLowerCase(),
      passwordHash,
      roleCode: 'SUPER_ADMIN',
      status: 'ACTIVE',
      phone: data.adminPhone || '',
      designation: 'System Administrator',
    });

    const refreshToken = randomToken(32);
    const refreshTokenHash = sha256Hex(refreshToken);
    const session = await SessionModel.create({
      userId: adminUser._id,
      refreshTokenHash,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      lastActivityAt: new Date(),
      userAgent: req.headers['user-agent'] || '',
      ip: req.ip || req.socket?.remoteAddress || '',
    });

    const accessToken = signAccessToken(
      String(adminUser._id),
      String(session._id),
      'SUPER_ADMIN'
    );
    setRefreshCookie(res, refreshToken);

    const permissions = await getPermissionsForRole('SUPER_ADMIN');

    await logAudit({
      req,
      actorId: String(adminUser._id),
      actorEmail: adminUser.email,
      actorRole: adminUser.roleCode,
      action: 'SETUP_COMPLETED',
      entityType: 'InstitutionSettings',
      entityId: String(adminUser._id),
      summary: `Initial institution setup completed for ${data.institutionName}`,
    });

    res.status(201).json({
      accessToken,
      user: sanitizeUser(adminUser, permissions),
    });
  } catch (err) {
    handleRouteError(res, err, 'Setup failed');
  }
});

// POST /login
router.post('/login', async (req: Request, res: Response) => {
  const data = parseBody(loginSchema, req.body, res);
  if (!data) return;

  try {
    const email = data.email.toLowerCase().trim();
    const user = await UserModel.findOne({ email }).select('+passwordHash');

    if (!user) {
      await logAudit({
        req,
        actorEmail: email,
        actorRole: 'ANONYMOUS',
        action: 'LOGIN_FAILED',
        entityType: 'User',
        summary: `Failed login attempt for unknown email ${email}`,
      });
      res.status(401).json({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });
      return;
    }

    if (user.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Account is inactive', code: 'ACCOUNT_INACTIVE' });
      return;
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      const remainingMinutes = Math.ceil(
        (new Date(user.lockedUntil).getTime() - Date.now()) / 60000
      );
      res.status(423).json({
        error: `Account is temporarily locked. Try again in ${remainingMinutes} minute(s).`,
        code: 'ACCOUNT_LOCKED',
        lockedUntil: user.lockedUntil,
      });
      return;
    }

    const passwordMatch = await bcrypt.compare(data.password, user.passwordHash);
    if (!passwordMatch) {
      const attempts = (user.failedLoginAttempts || 0) + 1;
      const update: Record<string, unknown> = { failedLoginAttempts: attempts };
      let locked = false;

      if (attempts >= env.maxFailedLoginAttempts) {
        update.lockedUntil = new Date(Date.now() + env.lockoutMinutes * 60 * 1000);
        locked = true;
      }

      await UserModel.updateOne({ _id: user._id }, { $set: update });

      await logAudit({
        req,
        actorId: String(user._id),
        actorEmail: user.email,
        actorRole: user.roleCode,
        action: locked ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        entityType: 'User',
        entityId: String(user._id),
        summary: locked
          ? `Account locked after ${attempts} failed login attempts`
          : `Failed login attempt (${attempts}/${env.maxFailedLoginAttempts})`,
      });

      if (locked) {
        res.status(423).json({
          error: `Account locked due to too many failed attempts. Try again in ${env.lockoutMinutes} minutes.`,
          code: 'ACCOUNT_LOCKED',
        });
        return;
      }

      res.status(401).json({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' });
      return;
    }

    if (data.roleCode && data.roleCode !== user.roleCode) {
      await logAudit({
        req,
        actorId: String(user._id),
        actorEmail: user.email,
        actorRole: user.roleCode,
        action: 'LOGIN_ROLE_MISMATCH',
        entityType: 'User',
        entityId: String(user._id),
        summary: `Login denied: selected role ${data.roleCode} does not match account role ${user.roleCode}`,
      });
      res.status(403).json({
        error: 'Selected user role does not match your account. Please choose the correct role.',
        code: 'ROLE_MISMATCH',
      });
      return;
    }

    await UserModel.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: 0, lockedUntil: null } }
    );

    const refreshToken = randomToken(32);
    const refreshTokenHash = sha256Hex(refreshToken);
    const session = await SessionModel.create({
      userId: user._id,
      refreshTokenHash,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      lastActivityAt: new Date(),
      userAgent: req.headers['user-agent'] || '',
      ip: req.ip || req.socket?.remoteAddress || '',
    });

    const accessToken = signAccessToken(String(user._id), String(session._id), user.roleCode);
    setRefreshCookie(res, refreshToken);

    const permissions = await getPermissionsForRole(user.roleCode);

    await logAudit({
      req,
      actorId: String(user._id),
      actorEmail: user.email,
      actorRole: user.roleCode,
      action: 'LOGIN_SUCCESS',
      entityType: 'Session',
      entityId: String(session._id),
      summary: `User ${user.email} signed in`,
    });

    res.json({
      accessToken,
      user: sanitizeUser(user, permissions),
    });
  } catch (err) {
    handleRouteError(res, err, 'Login failed');
  }
});

// POST /refresh
router.post('/refresh', async (req: Request, res: Response) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      res.status(401).json({ error: 'Refresh token missing', code: 'REFRESH_MISSING' });
      return;
    }

    const tokenHash = sha256Hex(rawToken);
    const session = await SessionModel.findOne({ refreshTokenHash: tokenHash });

    if (!session || session.revokedAt || new Date(session.expiresAt).getTime() < Date.now()) {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Session expired or revoked', code: 'SESSION_REVOKED' });
      return;
    }

    const idleMinutes = await getSessionIdleMinutes();
    const idleMs = Date.now() - new Date(session.lastActivityAt).getTime();
    if (idleMs > idleMinutes * 60 * 1000) {
      session.revokedAt = new Date();
      await session.save();
      clearRefreshCookie(res);
      res.status(401).json({
        error: `Session expired after ${idleMinutes} minutes of inactivity`,
        code: 'SESSION_IDLE_TIMEOUT',
      });
      return;
    }

    const user = await UserModel.findById(session.userId).lean<{
      _id: unknown;
      roleCode: RoleCode;
      status: string;
    }>();

    if (!user || user.status !== 'ACTIVE') {
      session.revokedAt = new Date();
      await session.save();
      clearRefreshCookie(res);
      res.status(403).json({ error: 'Account is inactive or missing', code: 'ACCOUNT_INACTIVE' });
      return;
    }

    // Rotate refresh token
    const newRefreshToken = randomToken(32);
    session.refreshTokenHash = sha256Hex(newRefreshToken);
    session.lastActivityAt = new Date();
    session.expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
    await session.save();

    const accessToken = signAccessToken(String(user._id), String(session._id), user.roleCode);
    setRefreshCookie(res, newRefreshToken);

    res.json({ accessToken });
  } catch (err) {
    handleRouteError(res, err, 'Failed to refresh session');
  }
});

// POST /logout
router.post('/logout', async (req: Request, res: Response) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    let actorId: string | null = null;
    let sessionId: string | null = null;

    if (rawToken && typeof rawToken === 'string') {
      const tokenHash = sha256Hex(rawToken);
      const session = await SessionModel.findOneAndUpdate(
        { refreshTokenHash: tokenHash, revokedAt: null },
        { $set: { revokedAt: new Date() } },
        { new: true }
      );
      if (session) {
        actorId = String(session.userId);
        sessionId = String(session._id);
      }
    }

    clearRefreshCookie(res);

    await logAudit({
      req,
      actorId,
      action: 'LOGOUT',
      entityType: 'Session',
      entityId: sessionId,
      summary: 'User logged out and session revoked',
    });

    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err, 'Logout failed');
  }
});

// GET /me
router.get('/me', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(req.user!.id)
      .populate('departmentId', 'code name')
      .populate('programId', 'code name')
      .lean<any>();

    if (!user) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }

    res.json({
      user: {
        ...sanitizeUser(user, req.user!.permissions),
        department: user.departmentId || null,
        program: user.programId || null,
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to fetch user profile');
  }
});

// POST /change-password
router.post('/change-password', authenticate, async (req: Request, res: Response) => {
  const data = parseBody(changePasswordSchema, req.body, res);
  if (!data) return;

  try {
    const user = await UserModel.findById(req.user!.id).select('+passwordHash');
    if (!user) {
      res.status(404).json({ error: 'User not found', code: 'NOT_FOUND' });
      return;
    }

    const matches = await bcrypt.compare(data.currentPassword, user.passwordHash);
    if (!matches) {
      res.status(400).json({ error: 'Current password is incorrect', code: 'INVALID_PASSWORD' });
      return;
    }

    user.passwordHash = await bcrypt.hash(data.newPassword, 12);
    await user.save();

    // Revoke all other active sessions for this user
    await SessionModel.updateMany(
      {
        userId: user._id,
        _id: { $ne: req.user!.sessionId },
        revokedAt: null,
      },
      { $set: { revokedAt: new Date() } }
    );

    await logAudit({
      req,
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: String(user._id),
      summary: `Password changed for ${user.email}; other sessions revoked`,
    });

    res.json({ ok: true, message: 'Password updated successfully' });
  } catch (err) {
    handleRouteError(res, err, 'Failed to change password');
  }
});

export default router;
