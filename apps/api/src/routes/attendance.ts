import { Router, type Request } from 'express';
import {
  attendanceSubmitSchema,
  calculateAttendancePercent,
  isAttendanceDefaulter,
  qrAttendanceSessionSchema,
} from '@cas-erp/shared';
import {
  AttendanceModel,
  CourseOfferingModel,
  EnrollmentModel,
  QrAttendanceSessionModel,
  UserModel,
} from '../models/index.js';
import {
  authenticate,
  getAttendanceThreshold,
  requirePermission,
} from '../middleware/auth.js';
import { randomToken, sha256Hex } from '../utils/crypto.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();
router.use(authenticate);

function canOverrideFacultyScope(roleCode: string): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'COLLEGE_ADMIN', 'DEAN_HOD', 'EXAM_CONTROLLER'].includes(
    roleCode
  );
}

async function resolveStudentIdForSelf(
  req: Request,
  requestedStudentId?: string
): Promise<{ studentId: string } | { error: string; status: number }> {
  const user = req.user!;
  if (user.roleCode === 'STUDENT') {
    return { studentId: user.id };
  }
  if (user.roleCode === 'PARENT') {
    const query: Record<string, unknown> = { parentIds: user.id, roleCode: 'STUDENT' };
    if (requestedStudentId) query._id = requestedStudentId;
    const ward = await UserModel.findOne(query).select('_id').lean<{ _id: unknown }>();
    if (!ward) {
      return { error: 'No linked student ward found for this account', status: 403 };
    }
    return { studentId: String(ward._id) };
  }
  if (requestedStudentId) {
    return { studentId: requestedStudentId };
  }
  return { studentId: user.id };
}

// GET /offerings — assigned offerings for faculty, or all active offerings for admin/HOD
router.get('/offerings', async (req, res, next) => {
  try {
    const user = req.user!;
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (user.roleCode === 'FACULTY') {
      filter.facultyId = user.id;
    } else if (!canOverrideFacultyScope(user.roleCode)) {
      res.status(403).json({ error: 'Access denied to offerings list', code: 'FORBIDDEN' });
      return;
    }

    const offerings = await CourseOfferingModel.find(filter)
      .populate('courseId', 'code title credits semesterNumber type programId departmentId')
      .populate('semesterId', 'code label isActive')
      .populate('facultyId', 'name email employeeId')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ offerings });
  } catch (err) {
    next(err);
  }
});

// GET /sheet?offeringId=...&date=YYYY-MM-DD
router.get(
  '/sheet',
  requirePermission('attendance:read', 'attendance:write'),
  async (req, res, next) => {
    try {
      const offeringId = typeof req.query.offeringId === 'string' ? req.query.offeringId : '';
      const date = typeof req.query.date === 'string' ? req.query.date : '';

      if (!offeringId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.status(400).json({ error: 'Valid offeringId and date (YYYY-MM-DD) are required' });
        return;
      }

      const offering = await CourseOfferingModel.findById(offeringId)
        .populate('courseId', 'code title credits semesterNumber')
        .populate('semesterId', 'code label')
        .populate('facultyId', 'name email')
        .lean<any>();

      if (!offering) {
        res.status(404).json({ error: 'Course offering not found' });
        return;
      }

      // BR-02: Assigned faculty check unless admin/HOD
      if (
        !canOverrideFacultyScope(req.user!.roleCode) &&
        String(offering.facultyId?._id ?? offering.facultyId) !== req.user!.id
      ) {
        res.status(403).json({
          error: 'You are not assigned as faculty for this course offering',
          code: 'NOT_ASSIGNED_FACULTY',
        });
        return;
      }

      const enrollments = await EnrollmentModel.find({
        offeringId,
        status: 'ACTIVE',
      })
        .populate('studentId', 'name email rollNo section semesterNumber')
        .lean<any[]>();

      const existing = await AttendanceModel.find({ offeringId, date }).lean<any[]>();
      const existingByEnrollment = new Map<string, any>(
        existing.map((a) => [String(a.enrollmentId), a])
      );

      let present = 0;
      let absent = 0;
      let unmarked = 0;

      const students = enrollments
        .filter((e) => e.studentId)
        .map((e) => {
          const rec = existingByEnrollment.get(String(e._id));
          if (rec?.status === 'PRESENT') present += 1;
          else if (rec?.status === 'ABSENT') absent += 1;
          else unmarked += 1;
          return {
            enrollmentId: String(e._id),
            studentId: String(e.studentId._id),
            name: e.studentId.name,
            email: e.studentId.email,
            rollNo: e.studentId.rollNo || '',
            section: e.studentId.section || '',
            status: rec?.status || null,
            method: rec?.method || null,
            remarks: rec?.remarks || '',
            markedAt: rec?.updatedAt || null,
          };
        })
        .sort((a, b) => (a.rollNo || a.name).localeCompare(b.rollNo || b.name));

      res.json({
        offering,
        date,
        students,
        summary: {
          total: students.length,
          present,
          absent,
          unmarked,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /submit — idempotent upsert on (enrollmentId, date) (BR-02, BR-08)
router.post('/submit', requirePermission('attendance:write'), async (req, res, next) => {
  try {
    const data = parseBody(attendanceSubmitSchema, req.body, res);
    if (!data) return;

    const offering = await CourseOfferingModel.findById(data.offeringId).lean<{
      _id: unknown;
      facultyId: unknown;
    }>();
    if (!offering) {
      res.status(404).json({ error: 'Course offering not found' });
      return;
    }

    if (
      !['SUPER_ADMIN', 'COLLEGE_ADMIN'].includes(req.user!.roleCode) &&
      String(offering.facultyId) !== req.user!.id
    ) {
      res.status(403).json({
        error: 'Only the assigned faculty can submit attendance for this offering',
        code: 'NOT_ASSIGNED_FACULTY',
      });
      return;
    }

    const enrollmentIds = data.entries.map((e) => e.enrollmentId);
    const enrollments = await EnrollmentModel.find({
      _id: { $in: enrollmentIds },
      offeringId: data.offeringId,
      status: 'ACTIVE',
    })
      .select('_id studentId')
      .lean<Array<{ _id: unknown; studentId: unknown }>>();

    const enrollmentMap = new Map<string, string>(
      enrollments.map((e) => [String(e._id), String(e.studentId)])
    );

    const ops = [];
    for (const entry of data.entries) {
      const studentId = enrollmentMap.get(entry.enrollmentId);
      if (!studentId) {
        continue;
      }
      ops.push({
        updateOne: {
          filter: { enrollmentId: entry.enrollmentId, date: data.date },
          update: {
            $set: {
              offeringId: data.offeringId,
              enrollmentId: entry.enrollmentId,
              studentId,
              date: data.date,
              status: entry.status,
              markedBy: req.user!.id,
              method: 'MANUAL',
              remarks: entry.remarks || '',
            },
          },
          upsert: true,
        },
      });
    }

    if (ops.length === 0) {
      res.status(400).json({ error: 'No valid active enrollments matched for this offering' });
      return;
    }

    await AttendanceModel.bulkWrite(ops);

    const dayRecords = await AttendanceModel.find({
      offeringId: data.offeringId,
      date: data.date,
    }).lean<Array<{ status: string }>>();

    const present = dayRecords.filter((r) => r.status === 'PRESENT').length;
    const absent = dayRecords.filter((r) => r.status === 'ABSENT').length;

    await logAudit({
      req,
      action: 'ATTENDANCE_SUBMITTED',
      entityType: 'CourseOffering',
      entityId: data.offeringId,
      summary: `Submitted attendance for ${ops.length} students on ${data.date} (Present: ${present}, Absent: ${absent})`,
    });

    res.json({
      savedCount: ops.length,
      summary: {
        date: data.date,
        totalMarked: dayRecords.length,
        present,
        absent,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /qr-session — generates short-lived token stored hashed
router.post('/qr-session', requirePermission('attendance:write'), async (req, res, next) => {
  try {
    const data = parseBody(qrAttendanceSessionSchema, req.body, res);
    if (!data) return;

    const offering = await CourseOfferingModel.findById(data.offeringId).lean<{
      _id: unknown;
      facultyId: unknown;
    }>();
    if (!offering) {
      res.status(404).json({ error: 'Course offering not found' });
      return;
    }

    if (
      !['SUPER_ADMIN', 'COLLEGE_ADMIN'].includes(req.user!.roleCode) &&
      String(offering.facultyId) !== req.user!.id
    ) {
      res.status(403).json({
        error: 'Only the assigned faculty can start a QR attendance session',
        code: 'NOT_ASSIGNED_FACULTY',
      });
      return;
    }

    const token = randomToken(24);
    const tokenHash = sha256Hex(token);
    const expiresAt = new Date(Date.now() + (data.durationMinutes ?? 10) * 60 * 1000);

    const session = await QrAttendanceSessionModel.create({
      offeringId: data.offeringId,
      date: data.date,
      tokenHash,
      expiresAt,
      createdBy: req.user!.id,
      isActive: true,
    });

    await logAudit({
      req,
      action: 'ATTENDANCE_QR_SESSION_CREATED',
      entityType: 'QrAttendanceSession',
      entityId: String(session._id),
      summary: `Created QR attendance session for offering ${data.offeringId} on ${data.date}`,
    });

    res.status(201).json({
      sessionId: String(session._id),
      token,
      expiresAt: expiresAt.toISOString(),
      date: data.date,
      offeringId: data.offeringId,
    });
  } catch (err) {
    next(err);
  }
});

// POST /qr-checkin — authenticated student marks self present via active QR token
router.post('/qr-checkin', async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.roleCode !== 'STUDENT') {
      res.status(403).json({ error: 'Only students can check in using a QR attendance token' });
      return;
    }

    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!token) {
      res.status(400).json({ error: 'QR attendance token is required' });
      return;
    }

    const tokenHash = sha256Hex(token);
    const session = await QrAttendanceSessionModel.findOne({ tokenHash }).lean<{
      _id: unknown;
      offeringId: unknown;
      date: string;
      expiresAt: Date;
      isActive: boolean;
    }>();

    if (!session || !session.isActive || new Date(session.expiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'QR attendance session is invalid or expired' });
      return;
    }

    const enrollment = await EnrollmentModel.findOne({
      studentId: user.id,
      offeringId: session.offeringId,
      status: 'ACTIVE',
    }).lean<{ _id: unknown }>();

    if (!enrollment) {
      res.status(403).json({ error: 'You are not actively enrolled in this course offering' });
      return;
    }

    await AttendanceModel.updateOne(
      { enrollmentId: enrollment._id, date: session.date },
      {
        $set: {
          offeringId: session.offeringId,
          enrollmentId: enrollment._id,
          studentId: user.id,
          date: session.date,
          status: 'PRESENT',
          markedBy: user.id,
          method: 'QR',
          remarks: 'QR self check-in',
        },
      },
      { upsert: true }
    );

    res.json({
      ok: true,
      offeringId: String(session.offeringId),
      date: session.date,
      status: 'PRESENT',
      method: 'QR',
    });
  } catch (err) {
    next(err);
  }
});

// GET /summary?offeringId=...
router.get('/summary', requirePermission('attendance:read'), async (req, res, next) => {
  try {
    const offeringId = typeof req.query.offeringId === 'string' ? req.query.offeringId : '';
    if (!offeringId) {
      res.status(400).json({ error: 'offeringId query parameter is required' });
      return;
    }

    const offering = await CourseOfferingModel.findById(offeringId)
      .populate('courseId', 'code title')
      .populate('semesterId', 'code label')
      .lean<any>();
    if (!offering) {
      res.status(404).json({ error: 'Course offering not found' });
      return;
    }

    if (
      !canOverrideFacultyScope(req.user!.roleCode) &&
      String(offering.facultyId) !== req.user!.id
    ) {
      res.status(403).json({ error: 'Not assigned to this course offering' });
      return;
    }

    const threshold = await getAttendanceThreshold();
    const enrollments = await EnrollmentModel.find({ offeringId, status: 'ACTIVE' })
      .populate('studentId', 'name email rollNo section')
      .lean<any[]>();

    const records = await AttendanceModel.find({ offeringId }).lean<
      Array<{ enrollmentId: unknown; status: string }>
    >();

    const stats = new Map<string, { attended: number; held: number }>();
    for (const r of records) {
      const key = String(r.enrollmentId);
      const curr = stats.get(key) || { attended: 0, held: 0 };
      curr.held += 1;
      if (r.status === 'PRESENT') curr.attended += 1;
      stats.set(key, curr);
    }

    const summary = enrollments
      .filter((e) => e.studentId)
      .map((e) => {
        const s = stats.get(String(e._id)) || { attended: 0, held: 0 };
        const percentage = calculateAttendancePercent(s.attended, s.held);
        return {
          enrollmentId: String(e._id),
          studentId: String(e.studentId._id),
          name: e.studentId.name,
          rollNo: e.studentId.rollNo || '',
          email: e.studentId.email,
          attended: s.attended,
          held: s.held,
          percentage,
          isDefaulter: isAttendanceDefaulter(s.attended, s.held, threshold),
        };
      })
      .sort((a, b) => (a.rollNo || a.name).localeCompare(b.rollNo || b.name));

    res.json({ offering, threshold, summary });
  } catch (err) {
    next(err);
  }
});

// GET /my — student self or parent linked ward
router.get('/my', requirePermission('attendance:self'), async (req, res, next) => {
  try {
    const requested = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
    const resolved = await resolveStudentIdForSelf(req, requested);
    if ('error' in resolved) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }

    const threshold = await getAttendanceThreshold();
    const enrollments = await EnrollmentModel.find({
      studentId: resolved.studentId,
      status: 'ACTIVE',
    })
      .populate({
        path: 'offeringId',
        populate: [
          { path: 'courseId', select: 'code title credits semesterNumber' },
          { path: 'semesterId', select: 'code label' },
          { path: 'facultyId', select: 'name' },
        ],
      })
      .lean<any[]>();

    const records = await AttendanceModel.find({ studentId: resolved.studentId })
      .sort({ date: -1, updatedAt: -1 })
      .lean<any[]>();

    const byEnrollment = new Map<string, { attended: number; held: number }>();
    for (const r of records) {
      const key = String(r.enrollmentId);
      const curr = byEnrollment.get(key) || { attended: 0, held: 0 };
      curr.held += 1;
      if (r.status === 'PRESENT') curr.attended += 1;
      byEnrollment.set(key, curr);
    }

    const courses = enrollments.map((e) => {
      const s = byEnrollment.get(String(e._id)) || { attended: 0, held: 0 };
      return {
        enrollmentId: String(e._id),
        offeringId: String(e.offeringId?._id ?? e.offeringId),
        courseCode: e.offeringId?.courseId?.code || '',
        courseTitle: e.offeringId?.courseId?.title || '',
        semesterLabel: e.offeringId?.semesterId?.label || '',
        facultyName: e.offeringId?.facultyId?.name || '',
        attended: s.attended,
        held: s.held,
        percentage: calculateAttendancePercent(s.attended, s.held),
        isDefaulter: isAttendanceDefaulter(s.attended, s.held, threshold),
      };
    });

    const totalAttended = courses.reduce((sum, c) => sum + c.attended, 0);
    const totalHeld = courses.reduce((sum, c) => sum + c.held, 0);

    const recentLogs = records.slice(0, 40).map((r) => ({
      id: String(r._id),
      offeringId: String(r.offeringId),
      date: r.date,
      status: r.status,
      method: r.method,
      remarks: r.remarks || '',
    }));

    res.json({
      studentId: resolved.studentId,
      threshold,
      overallPercentage: calculateAttendancePercent(totalAttended, totalHeld),
      totalAttended,
      totalHeld,
      courses,
      recentLogs,
    });
  } catch (err) {
    next(err);
  }
});

// GET /defaulters — enrollments below threshold with held > 0
router.get('/defaulters', requirePermission('attendance:read'), async (req, res, next) => {
  try {
    const threshold = await getAttendanceThreshold();
    const offeringId = typeof req.query.offeringId === 'string' ? req.query.offeringId : undefined;

    const filter: Record<string, unknown> = {};
    if (offeringId) filter.offeringId = offeringId;

    const records = await AttendanceModel.find(filter).lean<
      Array<{ enrollmentId: unknown; offeringId: unknown; studentId: unknown; status: string }>
    >();

    const stats = new Map<
      string,
      { offeringId: string; studentId: string; attended: number; held: number }
    >();
    for (const r of records) {
      const key = String(r.enrollmentId);
      const curr = stats.get(key) || {
        offeringId: String(r.offeringId),
        studentId: String(r.studentId),
        attended: 0,
        held: 0,
      };
      curr.held += 1;
      if (r.status === 'PRESENT') curr.attended += 1;
      stats.set(key, curr);
    }

    const defaulterEntries = Array.from(stats.entries()).filter(
      ([, v]) => v.held > 0 && isAttendanceDefaulter(v.attended, v.held, threshold)
    );

    const enrollmentIds = defaulterEntries.map(([id]) => id);
    const enrollments = await EnrollmentModel.find({ _id: { $in: enrollmentIds } })
      .populate('studentId', 'name email rollNo section')
      .populate({
        path: 'offeringId',
        populate: [
          { path: 'courseId', select: 'code title' },
          { path: 'semesterId', select: 'code label' },
        ],
      })
      .lean<any[]>();

    const enrollmentMap = new Map<string, any>(enrollments.map((e) => [String(e._id), e]));

    const defaulters = defaulterEntries
      .map(([enrollmentId, v]) => {
        const enr = enrollmentMap.get(enrollmentId);
        if (!enr) return null;
        return {
          enrollmentId,
          studentId: v.studentId,
          studentName: enr.studentId?.name || '',
          rollNo: enr.studentId?.rollNo || '',
          offeringId: v.offeringId,
          courseCode: enr.offeringId?.courseId?.code || '',
          courseTitle: enr.offeringId?.courseId?.title || '',
          semesterLabel: enr.offeringId?.semesterId?.label || '',
          attended: v.attended,
          held: v.held,
          percentage: calculateAttendancePercent(v.attended, v.held),
          threshold,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => a.percentage - b.percentage);

    res.json({ threshold, defaulters });
  } catch (err) {
    next(err);
  }
});

export default router;
