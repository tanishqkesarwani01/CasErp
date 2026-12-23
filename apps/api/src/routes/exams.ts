import { Router, type Request } from 'express';
import {
  assessmentSchema,
  calculateWeightedTotal,
  examScheduleSchema,
  marksEntrySchema,
  timeRangesOverlap,
  timeToMinutes,
} from '@cas-erp/shared';
import {
  AssessmentModel,
  CourseOfferingModel,
  EnrollmentModel,
  ExamScheduleModel,
  MarkRecordModel,
  UserModel,
} from '../models/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();
router.use(authenticate);

function canManageAllOfferings(roleCode: string): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'COLLEGE_ADMIN', 'DEAN_HOD', 'EXAM_CONTROLLER'].includes(
    roleCode
  );
}

async function resolveStudentIdForSelf(
  req: Request,
  requestedStudentId?: string
): Promise<{ studentId: string } | { error: string; status: number }> {
  const user = req.user!;
  if (user.roleCode === 'STUDENT') return { studentId: user.id };
  if (user.roleCode === 'PARENT') {
    const query: Record<string, unknown> = { parentIds: user.id, roleCode: 'STUDENT' };
    if (requestedStudentId) query._id = requestedStudentId;
    const ward = await UserModel.findOne(query).select('_id').lean<{ _id: unknown }>();
    if (!ward) return { error: 'No linked student ward found', status: 403 };
    return { studentId: String(ward._id) };
  }
  return { studentId: requestedStudentId || user.id };
}

// --- EXAM SCHEDULES ---
router.get('/schedules', requirePermission('exams:read'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.semesterId === 'string' && req.query.semesterId) {
      filter.semesterId = req.query.semesterId;
    }
    const schedules = await ExamScheduleModel.find(filter)
      .populate('semesterId', 'code label')
      .populate({
        path: 'offeringId',
        populate: { path: 'courseId', select: 'code title' },
      })
      .populate('roomId', 'code name building capacity')
      .sort({ date: 1, startMinutes: 1 })
      .lean();
    res.json({ schedules });
  } catch (err) {
    next(err);
  }
});

router.post('/schedules', requirePermission('exams:write'), async (req, res, next) => {
  try {
    const data = parseBody(examScheduleSchema, req.body, res);
    if (!data) return;

    const startMinutes = timeToMinutes(data.startTime);
    const endMinutes = timeToMinutes(data.endTime);
    if (endMinutes <= startMinutes) {
      res.status(400).json({ error: 'End time must be after start time' });
      return;
    }

    const existingSameDay = await ExamScheduleModel.find({
      date: data.date,
      roomId: data.roomId,
    }).lean<Array<{ startMinutes: number; endMinutes: number; startTime: string; endTime: string }>>();

    const conflict = existingSameDay.find((s) =>
      timeRangesOverlap(startMinutes, endMinutes, s.startMinutes, s.endMinutes)
    );
    if (conflict) {
      res.status(409).json({
        error: `Room time conflict on ${data.date} with existing exam (${conflict.startTime}–${conflict.endTime})`,
        code: 'EXAM_ROOM_CONFLICT',
      });
      return;
    }

    const schedule = await ExamScheduleModel.create({
      ...data,
      startMinutes,
      endMinutes,
    });

    await logAudit({
      req,
      action: 'EXAM_SCHEDULE_CREATED',
      entityType: 'ExamSchedule',
      entityId: String(schedule._id),
      summary: `Scheduled ${data.examType} exam on ${data.date} (${data.startTime}-${data.endTime})`,
    });

    res.status(201).json({ schedule });
  } catch (err) {
    next(err);
  }
});

router.delete('/schedules/:id', requirePermission('exams:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const deleted = await ExamScheduleModel.findByIdAndDelete(id);
    if (!deleted) {
      res.status(404).json({ error: 'Exam schedule not found' });
      return;
    }
    await logAudit({
      req,
      action: 'EXAM_SCHEDULE_DELETED',
      entityType: 'ExamSchedule',
      entityId: id,
      summary: `Deleted exam schedule on ${deleted.date}`,
    });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// --- ASSESSMENTS ---
router.get(
  '/assessments',
  requirePermission('exams:read', 'marks:write', 'exams:write'),
  async (req, res, next) => {
    try {
      const filter: Record<string, unknown> = {};
      if (typeof req.query.offeringId === 'string' && req.query.offeringId) {
        filter.offeringId = req.query.offeringId;
      } else if (req.user!.roleCode === 'FACULTY') {
        const myOfferings = await CourseOfferingModel.find({ facultyId: req.user!.id })
          .select('_id')
          .lean<Array<{ _id: unknown }>>();
        filter.offeringId = { $in: myOfferings.map((o) => o._id) };
      }

      const assessments = await AssessmentModel.find(filter)
        .populate({
          path: 'offeringId',
          populate: [
            { path: 'courseId', select: 'code title' },
            { path: 'semesterId', select: 'code label' },
            { path: 'facultyId', select: 'name' },
          ],
        })
        .sort({ createdAt: -1 })
        .lean();

      res.json({ assessments });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/assessments',
  requirePermission('marks:write', 'exams:write'),
  async (req, res, next) => {
    try {
      const data = parseBody(assessmentSchema, req.body, res);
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
        !canManageAllOfferings(req.user!.roleCode) &&
        String(offering.facultyId) !== req.user!.id
      ) {
        res.status(403).json({
          error: 'Only assigned faculty or exam controller can create assessments for this offering',
          code: 'NOT_ASSIGNED_FACULTY',
        });
        return;
      }

      const assessment = await AssessmentModel.create({
        ...data,
        createdBy: req.user!.id,
      });

      await logAudit({
        req,
        action: 'ASSESSMENT_CREATED',
        entityType: 'Assessment',
        entityId: String(assessment._id),
        summary: `Created assessment "${assessment.title}" (max ${assessment.maxMarks}, weight ${assessment.weightage}%)`,
      });

      res.status(201).json({ assessment });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/assessments/:id',
  requirePermission('marks:write', 'exams:write'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const assessment = await AssessmentModel.findById(id).lean<any>();
      if (!assessment) {
        res.status(404).json({ error: 'Assessment not found' });
        return;
      }
      if (assessment.isLocked) {
        res.status(409).json({ error: 'Cannot delete a locked/published assessment' });
        return;
      }

      const offering = await CourseOfferingModel.findById(assessment.offeringId).lean<{
        facultyId: unknown;
      }>();
      if (
        offering &&
        !canManageAllOfferings(req.user!.roleCode) &&
        String(offering.facultyId) !== req.user!.id
      ) {
        res.status(403).json({ error: 'Not assigned to this offering' });
        return;
      }

      await MarkRecordModel.deleteMany({ assessmentId: id });
      await AssessmentModel.findByIdAndDelete(id);

      await logAudit({
        req,
        action: 'ASSESSMENT_DELETED',
        entityType: 'Assessment',
        entityId: id,
        summary: `Deleted assessment "${assessment.title}"`,
      });

      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

// --- MARKS ---
router.get(
  '/marks',
  requirePermission('exams:read', 'marks:write', 'exams:write', 'marks:verify'),
  async (req, res, next) => {
    try {
      const assessmentId = typeof req.query.assessmentId === 'string' ? req.query.assessmentId : '';
      if (!assessmentId) {
        res.status(400).json({ error: 'assessmentId query parameter is required' });
        return;
      }

      const assessment = await AssessmentModel.findById(assessmentId)
        .populate({
          path: 'offeringId',
          populate: [
            { path: 'courseId', select: 'code title' },
            { path: 'semesterId', select: 'code label' },
            { path: 'facultyId', select: 'name' },
          ],
        })
        .lean<any>();

      if (!assessment) {
        res.status(404).json({ error: 'Assessment not found' });
        return;
      }

      const offeringFacultyId = String(
        assessment.offeringId?.facultyId?._id ?? assessment.offeringId?.facultyId
      );
      if (
        !canManageAllOfferings(req.user!.roleCode) &&
        offeringFacultyId !== req.user!.id
      ) {
        res.status(403).json({ error: 'Not assigned to this offering' });
        return;
      }

      const enrollments = await EnrollmentModel.find({
        offeringId: assessment.offeringId._id ?? assessment.offeringId,
        status: 'ACTIVE',
      })
        .populate('studentId', 'name email rollNo section')
        .lean<any[]>();

      const marks = await MarkRecordModel.find({ assessmentId }).lean<any[]>();
      const marksByEnrollment = new Map<string, any>(marks.map((m) => [String(m.enrollmentId), m]));

      const students = enrollments
        .filter((e) => e.studentId)
        .map((e) => {
          const rec = marksByEnrollment.get(String(e._id));
          return {
            enrollmentId: String(e._id),
            studentId: String(e.studentId._id),
            name: e.studentId.name,
            rollNo: e.studentId.rollNo || '',
            email: e.studentId.email,
            marksObtained: rec ? rec.marksObtained : null,
            remarks: rec?.remarks || '',
            verifiedAt: rec?.verifiedAt || null,
            verifiedBy: rec?.verifiedBy || null,
          };
        })
        .sort((a, b) => (a.rollNo || a.name).localeCompare(b.rollNo || b.name));

      res.json({ assessment, students });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/marks',
  requirePermission('marks:write', 'exams:write'),
  async (req, res, next) => {
    try {
      const data = parseBody(marksEntrySchema, req.body, res);
      if (!data) return;

      const assessment = await AssessmentModel.findById(data.assessmentId).lean<{
        _id: unknown;
        offeringId: unknown;
        title: string;
        maxMarks: number;
        isLocked: boolean;
      }>();
      if (!assessment) {
        res.status(404).json({ error: 'Assessment not found' });
        return;
      }

      // BR-12: Locked assessment cannot be edited
      if (assessment.isLocked) {
        res.status(409).json({
          error: 'Assessment marks are locked after publishing. Reopen before editing.',
          code: 'ASSESSMENT_LOCKED',
        });
        return;
      }

      const offering = await CourseOfferingModel.findById(assessment.offeringId).lean<{
        facultyId: unknown;
      }>();
      if (
        offering &&
        !canManageAllOfferings(req.user!.roleCode) &&
        String(offering.facultyId) !== req.user!.id
      ) {
        res.status(403).json({ error: 'Not assigned to this offering' });
        return;
      }

      // BR-05: Marks must be in [0, maxMarks]
      for (const entry of data.entries) {
        if (entry.marksObtained < 0 || entry.marksObtained > assessment.maxMarks) {
          res.status(400).json({
            error: `Marks obtained (${entry.marksObtained}) must be between 0 and ${assessment.maxMarks}`,
            code: 'MARKS_OUT_OF_RANGE',
          });
          return;
        }
      }

      const enrollments = await EnrollmentModel.find({
        _id: { $in: data.entries.map((e) => e.enrollmentId) },
        offeringId: assessment.offeringId,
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
        if (!studentId) continue;
        ops.push({
          updateOne: {
            filter: { assessmentId: data.assessmentId, enrollmentId: entry.enrollmentId },
            update: {
              $set: {
                assessmentId: data.assessmentId,
                offeringId: assessment.offeringId,
                enrollmentId: entry.enrollmentId,
                studentId,
                marksObtained: entry.marksObtained,
                remarks: entry.remarks || '',
                enteredBy: req.user!.id,
              },
            },
            upsert: true,
          },
        });
      }

      if (ops.length === 0) {
        res.status(400).json({ error: 'No valid active enrollments matched for this assessment' });
        return;
      }

      await MarkRecordModel.bulkWrite(ops);

      await logAudit({
        req,
        action: 'MARKS_SAVED',
        entityType: 'Assessment',
        entityId: data.assessmentId,
        summary: `Saved marks for ${ops.length} students in "${assessment.title}"`,
      });

      res.json({ savedCount: ops.length });
    } catch (err) {
      next(err);
    }
  }
);

// POST /assessments/:id/verify
router.post('/assessments/:id/verify', requirePermission('marks:verify'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const assessment = await AssessmentModel.findById(id).lean<{ _id: unknown; title: string }>();
    if (!assessment) {
      res.status(404).json({ error: 'Assessment not found' });
      return;
    }

    const now = new Date();
    const result = await MarkRecordModel.updateMany(
      { assessmentId: id },
      { $set: { verifiedBy: req.user!.id, verifiedAt: now } }
    );

    await logAudit({
      req,
      action: 'MARKS_VERIFIED',
      entityType: 'Assessment',
      entityId: id,
      summary: `Verified ${result.modifiedCount} mark records for "${assessment.title}"`,
    });

    res.json({ verifiedCount: result.modifiedCount, verifiedAt: now.toISOString() });
  } catch (err) {
    next(err);
  }
});

// POST /assessments/:id/publish — lock & publish
router.post(
  '/assessments/:id/publish',
  requirePermission('results:publish'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const assessment = await AssessmentModel.findByIdAndUpdate(
        id,
        { $set: { isLocked: true, isPublished: true } },
        { new: true }
      );
      if (!assessment) {
        res.status(404).json({ error: 'Assessment not found' });
        return;
      }

      await logAudit({
        req,
        action: 'RESULTS_PUBLISHED',
        entityType: 'Assessment',
        entityId: id,
        summary: `Published and locked assessment "${assessment.title}"`,
      });

      res.json({ assessment });
    } catch (err) {
      next(err);
    }
  }
);

// POST /assessments/:id/reopen — unlock for correction
router.post(
  '/assessments/:id/reopen',
  requirePermission('results:publish'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const assessment = await AssessmentModel.findByIdAndUpdate(
        id,
        { $set: { isLocked: false } },
        { new: true }
      );
      if (!assessment) {
        res.status(404).json({ error: 'Assessment not found' });
        return;
      }

      await logAudit({
        req,
        action: 'RESULTS_REOPENED',
        entityType: 'Assessment',
        entityId: id,
        summary: `Reopened assessment "${assessment.title}" for marks update`,
      });

      res.json({ assessment });
    } catch (err) {
      next(err);
    }
  }
);

// GET /results/my — ONLY published assessments for student or linked ward
router.get('/results/my', requirePermission('results:self'), async (req, res, next) => {
  try {
    const requested = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
    const resolved = await resolveStudentIdForSelf(req, requested);
    if ('error' in resolved) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }

    const enrollments = await EnrollmentModel.find({
      studentId: resolved.studentId,
      status: 'ACTIVE',
    })
      .populate({
        path: 'offeringId',
        populate: [
          { path: 'courseId', select: 'code title credits semesterNumber' },
          { path: 'semesterId', select: 'code label' },
        ],
      })
      .lean<any[]>();

    const offeringIds = enrollments.map((e) => e.offeringId?._id ?? e.offeringId);

    const publishedAssessments = await AssessmentModel.find({
      offeringId: { $in: offeringIds },
      isPublished: true,
    }).lean<any[]>();

    const assessmentMap = new Map<string, any>(
      publishedAssessments.map((a) => [String(a._id), a])
    );

    const marks = await MarkRecordModel.find({
      studentId: resolved.studentId,
      assessmentId: { $in: publishedAssessments.map((a) => a._id) },
    }).lean<any[]>();

    const marksByOffering = new Map<string, any[]>();
    for (const m of marks) {
      const a = assessmentMap.get(String(m.assessmentId));
      if (!a) continue;
      const key = String(m.offeringId);
      const list = marksByOffering.get(key) || [];
      list.push({
        assessmentId: String(a._id),
        title: a.title,
        type: a.type,
        maxMarks: a.maxMarks,
        weightage: a.weightage,
        marksObtained: m.marksObtained,
        remarks: m.remarks || '',
        verified: Boolean(m.verifiedAt),
      });
      marksByOffering.set(key, list);
    }

    const results = enrollments.map((e) => {
      const oid = String(e.offeringId?._id ?? e.offeringId);
      const items = marksByOffering.get(oid) || [];
      const weighted = calculateWeightedTotal(
        items.map((i) => ({
          marksObtained: i.marksObtained,
          maxMarks: i.maxMarks,
          weightage: i.weightage,
        }))
      );
      return {
        offeringId: oid,
        courseCode: e.offeringId?.courseId?.code || '',
        courseTitle: e.offeringId?.courseId?.title || '',
        credits: e.offeringId?.courseId?.credits || 0,
        semesterLabel: e.offeringId?.semesterId?.label || '',
        assessments: items,
        weightedPercentage: weighted.totalPercentage,
        totalWeight: weighted.totalWeight,
      };
    });

    res.json({ studentId: resolved.studentId, results });
  } catch (err) {
    next(err);
  }
});

export default router;
