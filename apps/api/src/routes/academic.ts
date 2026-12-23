import { Router, type Request, type Response } from 'express';
import {
  bulkEnrollmentSchema,
  courseOfferingSchema,
  courseSchema,
  departmentSchema,
  enrollmentSchema,
  programSchema,
  roomSchema,
  semesterSchema,
} from '@cas-erp/shared';
import {
  CourseModel,
  CourseOfferingModel,
  DepartmentModel,
  EnrollmentModel,
  ProgramModel,
  RoomModel,
  SemesterModel,
  UserModel,
} from '../models/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();
router.use(authenticate);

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
  console.error('[AcademicRoute]', err);
  res.status(500).json({ error: fallback, code: 'INTERNAL_ERROR' });
}

// ---------- DEPARTMENTS ----------
router.get('/departments', requirePermission('academic:read'), async (_req: Request, res: Response) => {
  try {
    const departments = await DepartmentModel.find()
      .populate('hodUserId', 'name email employeeId')
      .sort({ code: 1 })
      .lean();
    res.json({ departments });
  } catch (err) {
    handleError(res, err, 'Failed to load departments');
  }
});

router.post('/departments', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(departmentSchema, req.body, res);
  if (!data) return;

  try {
    const department = await DepartmentModel.create({
      ...data,
      code: data.code.toUpperCase().trim(),
      hodUserId: data.hodUserId || null,
    });
    await logAudit({
      req,
      action: 'DEPARTMENT_CREATED',
      entityType: 'Department',
      entityId: String(department._id),
      summary: `Created department ${department.code} - ${department.name}`,
    });
    res.status(201).json({ department });
  } catch (err) {
    handleError(res, err, 'Failed to create department');
  }
});

router.put('/departments/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(departmentSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const update: Record<string, unknown> = { ...data };
    if (data.code) update.code = data.code.toUpperCase().trim();

    const department = await DepartmentModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!department) {
      res.status(404).json({ error: 'Department not found', code: 'NOT_FOUND' });
      return;
    }
    await logAudit({
      req,
      action: 'DEPARTMENT_UPDATED',
      entityType: 'Department',
      entityId: id,
      summary: `Updated department ${(department as any).code}`,
    });
    res.json({ department });
  } catch (err) {
    handleError(res, err, 'Failed to update department');
  }
});

router.delete('/departments/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const department = await DepartmentModel.findByIdAndUpdate(
      id,
      { $set: { status: 'INACTIVE' } },
      { new: true }
    ).lean<any>();
    if (!department) {
      res.status(404).json({ error: 'Department not found', code: 'NOT_FOUND' });
      return;
    }
    await logAudit({
      req,
      action: 'DEPARTMENT_DEACTIVATED',
      entityType: 'Department',
      entityId: id,
      summary: `Deactivated department ${department.code}`,
    });
    res.json({ ok: true, id, status: 'INACTIVE' });
  } catch (err) {
    handleError(res, err, 'Failed to deactivate department');
  }
});

// ---------- PROGRAMS ----------
router.get('/programs', requirePermission('academic:read'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.departmentId) filter.departmentId = String(req.query.departmentId);
    if (req.query.status) filter.status = String(req.query.status);

    const programs = await ProgramModel.find(filter)
      .populate('departmentId', 'code name')
      .sort({ code: 1 })
      .lean();
    res.json({ programs });
  } catch (err) {
    handleError(res, err, 'Failed to load programs');
  }
});

router.post('/programs', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(programSchema, req.body, res);
  if (!data) return;

  try {
    const program = await ProgramModel.create({
      ...data,
      code: data.code.toUpperCase().trim(),
    });
    await logAudit({
      req,
      action: 'PROGRAM_CREATED',
      entityType: 'Program',
      entityId: String(program._id),
      summary: `Created program ${program.code} - ${program.name}`,
    });
    res.status(201).json({ program });
  } catch (err) {
    handleError(res, err, 'Failed to create program');
  }
});

router.put('/programs/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(programSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const update: Record<string, unknown> = { ...data };
    if (data.code) update.code = data.code.toUpperCase().trim();

    const program = await ProgramModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!program) {
      res.status(404).json({ error: 'Program not found', code: 'NOT_FOUND' });
      return;
    }
    await logAudit({
      req,
      action: 'PROGRAM_UPDATED',
      entityType: 'Program',
      entityId: id,
      summary: `Updated program ${(program as any).code}`,
    });
    res.json({ program });
  } catch (err) {
    handleError(res, err, 'Failed to update program');
  }
});

router.delete('/programs/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const program = await ProgramModel.findByIdAndUpdate(
      id,
      { $set: { status: 'INACTIVE' } },
      { new: true }
    ).lean<any>();
    if (!program) {
      res.status(404).json({ error: 'Program not found', code: 'NOT_FOUND' });
      return;
    }
    await logAudit({
      req,
      action: 'PROGRAM_DEACTIVATED',
      entityType: 'Program',
      entityId: id,
      summary: `Deactivated program ${program.code}`,
    });
    res.json({ ok: true, id, status: 'INACTIVE' });
  } catch (err) {
    handleError(res, err, 'Failed to deactivate program');
  }
});

// ---------- SEMESTERS ----------
router.get('/semesters', requirePermission('academic:read'), async (_req: Request, res: Response) => {
  try {
    const semesters = await SemesterModel.find().sort({ startDate: -1 }).lean();
    res.json({ semesters });
  } catch (err) {
    handleError(res, err, 'Failed to load semesters');
  }
});

router.post('/semesters', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(semesterSchema, req.body, res);
  if (!data) return;

  try {
    const semester = await SemesterModel.create({
      ...data,
      code: data.code.toUpperCase().trim(),
    });
    await logAudit({
      req,
      action: 'SEMESTER_CREATED',
      entityType: 'Semester',
      entityId: String(semester._id),
      summary: `Created semester ${semester.code} (${semester.label})`,
    });
    res.status(201).json({ semester });
  } catch (err) {
    handleError(res, err, 'Failed to create semester');
  }
});

router.put('/semesters/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(semesterSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const update: Record<string, unknown> = { ...data };
    if (data.code) update.code = data.code.toUpperCase().trim();

    const semester = await SemesterModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!semester) {
      res.status(404).json({ error: 'Semester not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ semester });
  } catch (err) {
    handleError(res, err, 'Failed to update semester');
  }
});

router.delete('/semesters/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const semester = await SemesterModel.findByIdAndUpdate(
      id,
      { $set: { isActive: false } },
      { new: true }
    ).lean();
    if (!semester) {
      res.status(404).json({ error: 'Semester not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ ok: true, id, isActive: false });
  } catch (err) {
    handleError(res, err, 'Failed to deactivate semester');
  }
});

// ---------- COURSES ----------
router.get('/courses', requirePermission('academic:read'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.departmentId) filter.departmentId = String(req.query.departmentId);
    if (req.query.programId) filter.programId = String(req.query.programId);
    if (req.query.semesterNumber) filter.semesterNumber = Number(req.query.semesterNumber);

    const courses = await CourseModel.find(filter)
      .populate('departmentId', 'code name')
      .populate('programId', 'code name')
      .sort({ code: 1 })
      .lean();
    res.json({ courses });
  } catch (err) {
    handleError(res, err, 'Failed to load courses');
  }
});

router.post('/courses', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(courseSchema, req.body, res);
  if (!data) return;

  try {
    const course = await CourseModel.create({
      ...data,
      code: data.code.toUpperCase().trim(),
    });
    await logAudit({
      req,
      action: 'COURSE_CREATED',
      entityType: 'Course',
      entityId: String(course._id),
      summary: `Created course ${course.code} - ${course.title}`,
    });
    res.status(201).json({ course });
  } catch (err) {
    handleError(res, err, 'Failed to create course');
  }
});

router.put('/courses/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(courseSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const update: Record<string, unknown> = { ...data };
    if (data.code) update.code = data.code.toUpperCase().trim();

    const course = await CourseModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!course) {
      res.status(404).json({ error: 'Course not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ course });
  } catch (err) {
    handleError(res, err, 'Failed to update course');
  }
});

router.delete('/courses/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const course = await CourseModel.findByIdAndUpdate(
      id,
      { $set: { status: 'INACTIVE' } },
      { new: true }
    ).lean();
    if (!course) {
      res.status(404).json({ error: 'Course not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ ok: true, id, status: 'INACTIVE' });
  } catch (err) {
    handleError(res, err, 'Failed to deactivate course');
  }
});

// ---------- ROOMS ----------
router.get('/rooms', requirePermission('academic:read'), async (_req: Request, res: Response) => {
  try {
    const rooms = await RoomModel.find().sort({ code: 1 }).lean();
    res.json({ rooms });
  } catch (err) {
    handleError(res, err, 'Failed to load rooms');
  }
});

router.post('/rooms', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(roomSchema, req.body, res);
  if (!data) return;

  try {
    const room = await RoomModel.create({
      ...data,
      code: data.code.toUpperCase().trim(),
    });
    await logAudit({
      req,
      action: 'ROOM_CREATED',
      entityType: 'Room',
      entityId: String(room._id),
      summary: `Created room ${room.code} (${room.name})`,
    });
    res.status(201).json({ room });
  } catch (err) {
    handleError(res, err, 'Failed to create room');
  }
});

router.put('/rooms/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(roomSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const update: Record<string, unknown> = { ...data };
    if (data.code) update.code = data.code.toUpperCase().trim();

    const room = await RoomModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!room) {
      res.status(404).json({ error: 'Room not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ room });
  } catch (err) {
    handleError(res, err, 'Failed to update room');
  }
});

router.delete('/rooms/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const room = await RoomModel.findByIdAndUpdate(
      id,
      { $set: { status: 'INACTIVE' } },
      { new: true }
    ).lean();
    if (!room) {
      res.status(404).json({ error: 'Room not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ ok: true, id, status: 'INACTIVE' });
  } catch (err) {
    handleError(res, err, 'Failed to deactivate room');
  }
});

// ---------- COURSE OFFERINGS ----------
router.get('/offerings', requirePermission('academic:read'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.semesterId) filter.semesterId = String(req.query.semesterId);
    if (req.query.courseId) filter.courseId = String(req.query.courseId);
    if (req.query.facultyId) filter.facultyId = String(req.query.facultyId);
    if (req.query.status) filter.status = String(req.query.status);

    const offerings = await CourseOfferingModel.find(filter)
      .populate({
        path: 'courseId',
        select: 'code title credits semesterNumber programId departmentId type',
        populate: [
          { path: 'programId', select: 'code name' },
          { path: 'departmentId', select: 'code name' },
        ],
      })
      .populate('semesterId', 'code label isActive')
      .populate('facultyId', 'name email employeeId')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ offerings });
  } catch (err) {
    handleError(res, err, 'Failed to load offerings');
  }
});

router.post('/offerings', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(courseOfferingSchema, req.body, res);
  if (!data) return;

  try {
    const offering = await CourseOfferingModel.create({
      ...data,
      section: (data.section || 'A').toUpperCase().trim(),
    });
    await logAudit({
      req,
      action: 'OFFERING_CREATED',
      entityType: 'CourseOffering',
      entityId: String(offering._id),
      summary: `Created course offering (section ${offering.section})`,
    });
    res.status(201).json({ offering });
  } catch (err) {
    handleError(res, err, 'Failed to create course offering');
  }
});

router.put('/offerings/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  const data = parseBody(courseOfferingSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const update: Record<string, unknown> = { ...data };
    if (data.section) update.section = data.section.toUpperCase().trim();

    const offering = await CourseOfferingModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!offering) {
      res.status(404).json({ error: 'Course offering not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ offering });
  } catch (err) {
    handleError(res, err, 'Failed to update course offering');
  }
});

router.delete('/offerings/:id', requirePermission('academic:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const offering = await CourseOfferingModel.findByIdAndUpdate(
      id,
      { $set: { status: 'CLOSED' } },
      { new: true }
    ).lean();
    if (!offering) {
      res.status(404).json({ error: 'Course offering not found', code: 'NOT_FOUND' });
      return;
    }
    res.json({ ok: true, id, status: 'CLOSED' });
  } catch (err) {
    handleError(res, err, 'Failed to close course offering');
  }
});

// ---------- ENROLLMENTS ----------
router.get('/enrollments', requirePermission('enrollments:read'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.offeringId) filter.offeringId = String(req.query.offeringId);
    if (req.query.studentId) filter.studentId = String(req.query.studentId);
    if (req.query.status) filter.status = String(req.query.status);

    const enrollments = await EnrollmentModel.find(filter)
      .populate('studentId', 'name email rollNo programId semesterNumber section status')
      .populate({
        path: 'offeringId',
        populate: [
          { path: 'courseId', select: 'code title credits semesterNumber' },
          { path: 'semesterId', select: 'code label' },
          { path: 'facultyId', select: 'name email' },
        ],
      })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ enrollments });
  } catch (err) {
    handleError(res, err, 'Failed to load enrollments');
  }
});

router.post('/enrollments', requirePermission('enrollments:write'), async (req: Request, res: Response) => {
  const data = parseBody(enrollmentSchema, req.body, res);
  if (!data) return;

  try {
    // BR-01: only active students in active offerings
    const [student, offering] = await Promise.all([
      UserModel.findOne({ _id: data.studentId, roleCode: 'STUDENT', status: 'ACTIVE' }).lean(),
      CourseOfferingModel.findOne({ _id: data.offeringId, status: 'ACTIVE' }).lean(),
    ]);

    if (!student) {
      res.status(400).json({
        error: 'Only active student accounts can be enrolled',
        code: 'INACTIVE_OR_INVALID_STUDENT',
      });
      return;
    }
    if (!offering) {
      res.status(400).json({
        error: 'Only active course offerings accept enrollments',
        code: 'INACTIVE_OR_INVALID_OFFERING',
      });
      return;
    }

    // BR-07: duplicate active enrollment blocked with 409
    const existing = await EnrollmentModel.findOne({
      studentId: data.studentId,
      offeringId: data.offeringId,
    });

    if (existing) {
      if (existing.status === 'ACTIVE') {
        res.status(409).json({
          error: 'Student is already actively enrolled in this offering',
          code: 'DUPLICATE_ENROLLMENT',
        });
        return;
      }
      existing.status = 'ACTIVE';
      await existing.save();
      await logAudit({
        req,
        action: 'ENROLLMENT_REACTIVATED',
        entityType: 'Enrollment',
        entityId: String(existing._id),
        summary: `Reactivated enrollment for student ${data.studentId} in offering ${data.offeringId}`,
      });
      res.status(200).json({ enrollment: existing });
      return;
    }

    const enrollment = await EnrollmentModel.create({
      studentId: data.studentId,
      offeringId: data.offeringId,
      status: 'ACTIVE',
    });

    await logAudit({
      req,
      action: 'ENROLLMENT_CREATED',
      entityType: 'Enrollment',
      entityId: String(enrollment._id),
      summary: `Enrolled student ${data.studentId} in offering ${data.offeringId}`,
    });

    res.status(201).json({ enrollment });
  } catch (err) {
    handleError(res, err, 'Failed to create enrollment');
  }
});

// POST /enrollments/bulk
router.post('/enrollments/bulk', requirePermission('enrollments:write'), async (req: Request, res: Response) => {
  const data = parseBody(bulkEnrollmentSchema, req.body, res);
  if (!data) return;

  try {
    const offering = await CourseOfferingModel.findOne({
      _id: data.offeringId,
      status: 'ACTIVE',
    }).lean();
    if (!offering) {
      res.status(400).json({
        error: 'Only active course offerings accept enrollments',
        code: 'INACTIVE_OR_INVALID_OFFERING',
      });
      return;
    }

    const created: string[] = [];
    const skipped: string[] = [];
    const errors: Array<{ studentId: string; reason: string }> = [];

    for (const studentId of Array.from(new Set(data.studentIds))) {
      try {
        const student = await UserModel.findOne({
          _id: studentId,
          roleCode: 'STUDENT',
          status: 'ACTIVE',
        }).lean();

        if (!student) {
          errors.push({ studentId, reason: 'Student not found, inactive, or not a STUDENT role' });
          continue;
        }

        const existing = await EnrollmentModel.findOne({ studentId, offeringId: data.offeringId });
        if (existing) {
          if (existing.status === 'ACTIVE') {
            skipped.push(studentId);
          } else {
            existing.status = 'ACTIVE';
            await existing.save();
            created.push(studentId);
          }
          continue;
        }

        await EnrollmentModel.create({
          studentId,
          offeringId: data.offeringId,
          status: 'ACTIVE',
        });
        created.push(studentId);
      } catch (innerErr: any) {
        errors.push({ studentId, reason: innerErr?.message || 'Failed to enroll' });
      }
    }

    await logAudit({
      req,
      action: 'BULK_ENROLLMENT',
      entityType: 'CourseOffering',
      entityId: data.offeringId,
      summary: `Bulk enrollment: ${created.length} created, ${skipped.length} skipped, ${errors.length} errors`,
    });

    res.json({ created, skipped, errors });
  } catch (err) {
    handleError(res, err, 'Bulk enrollment failed');
  }
});

router.delete('/enrollments/:id', requirePermission('enrollments:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const enrollment = await EnrollmentModel.findByIdAndUpdate(
      id,
      { $set: { status: 'DROPPED' } },
      { new: true }
    ).lean();
    if (!enrollment) {
      res.status(404).json({ error: 'Enrollment not found', code: 'NOT_FOUND' });
      return;
    }
    await logAudit({
      req,
      action: 'ENROLLMENT_DROPPED',
      entityType: 'Enrollment',
      entityId: id,
      summary: `Dropped enrollment ${id}`,
    });
    res.json({ ok: true, id, status: 'DROPPED' });
  } catch (err) {
    handleError(res, err, 'Failed to drop enrollment');
  }
});

export default router;
