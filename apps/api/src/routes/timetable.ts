import { Router, type Request, type Response } from 'express';
import {
  timeRangesOverlap,
  timeToMinutes,
  timetableSlotSchema,
} from '@cas-erp/shared';
import {
  CourseOfferingModel,
  EnrollmentModel,
  TimetableSlotModel,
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
  console.error('[TimetableRoute]', err);
  res.status(500).json({ error: fallback, code: 'INTERNAL_ERROR' });
}

function populateSlotQuery(query: any) {
  return query
    .populate({
      path: 'offeringId',
      populate: [
        { path: 'courseId', select: 'code title type credits semesterNumber programId' },
        { path: 'semesterId', select: 'code label' },
      ],
    })
    .populate('roomId', 'code name building capacity type')
    .populate('facultyId', 'name email employeeId')
    .populate('programId', 'code name')
    .populate('semesterId', 'code label');
}

async function detectConflict(params: {
  semesterId: string;
  dayOfWeek: string;
  startMinutes: number;
  endMinutes: number;
  roomId: string;
  facultyId: string;
  programId: string;
  semesterNumber: number;
  section: string;
  excludeSlotId?: string;
}): Promise<{ conflictType: 'ROOM' | 'FACULTY' | 'BATCH'; conflictingSlot: any } | null> {
  const filter: Record<string, unknown> = {
    semesterId: params.semesterId,
    dayOfWeek: params.dayOfWeek,
  };
  if (params.excludeSlotId) {
    filter._id = { $ne: params.excludeSlotId };
  }

  const sameDaySlots = await populateSlotQuery(TimetableSlotModel.find(filter)).lean();

  for (const slot of sameDaySlots) {
    if (!timeRangesOverlap(params.startMinutes, params.endMinutes, slot.startMinutes, slot.endMinutes)) {
      continue;
    }

    const slotRoomId = String(slot.roomId?._id || slot.roomId);
    const slotFacultyId = String(slot.facultyId?._id || slot.facultyId);
    const slotProgramId = String(slot.programId?._id || slot.programId);

    if (slotRoomId === params.roomId) {
      return { conflictType: 'ROOM', conflictingSlot: slot };
    }
    if (slotFacultyId === params.facultyId) {
      return { conflictType: 'FACULTY', conflictingSlot: slot };
    }
    if (
      slotProgramId === params.programId &&
      Number(slot.semesterNumber) === Number(params.semesterNumber) &&
      String(slot.section).toUpperCase() === String(params.section).toUpperCase()
    ) {
      return { conflictType: 'BATCH', conflictingSlot: slot };
    }
  }

  return null;
}

// GET /slots
router.get('/slots', requirePermission('timetable:read'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.semesterId) filter.semesterId = String(req.query.semesterId);
    if (req.query.facultyId) filter.facultyId = String(req.query.facultyId);
    if (req.query.roomId) filter.roomId = String(req.query.roomId);
    if (req.query.programId) filter.programId = String(req.query.programId);
    if (req.query.section) filter.section = String(req.query.section).toUpperCase();

    const slots = await populateSlotQuery(TimetableSlotModel.find(filter))
      .sort({ dayOfWeek: 1, startMinutes: 1 })
      .lean();

    res.json({ slots });
  } catch (err) {
    handleError(res, err, 'Failed to load timetable slots');
  }
});

// GET /my
router.get('/my', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    let filter: Record<string, unknown> = {};

    if (user.roleCode === 'STUDENT') {
      const enrollments = await EnrollmentModel.find({
        studentId: user.id,
        status: 'ACTIVE',
      })
        .select('offeringId')
        .lean<Array<{ offeringId: unknown }>>();
      const offeringIds = enrollments.map((e) => e.offeringId);
      filter = { offeringId: { $in: offeringIds } };
    } else if (user.roleCode === 'FACULTY') {
      filter = { facultyId: user.id };
    } else {
      // Admin / executive / other roles see all slots (optional semester filter)
      if (req.query.semesterId) filter.semesterId = String(req.query.semesterId);
    }

    const slots = await populateSlotQuery(TimetableSlotModel.find(filter))
      .sort({ dayOfWeek: 1, startMinutes: 1 })
      .lean();

    res.json({ slots });
  } catch (err) {
    handleError(res, err, 'Failed to load personal timetable');
  }
});

// POST /slots
router.post('/slots', requirePermission('timetable:write'), async (req: Request, res: Response) => {
  const data = parseBody(timetableSlotSchema, req.body, res);
  if (!data) return;

  try {
    const startMinutes = timeToMinutes(data.startTime);
    const endMinutes = timeToMinutes(data.endTime);

    if (endMinutes <= startMinutes) {
      res.status(400).json({
        error: 'End time must be after start time',
        code: 'INVALID_TIME_RANGE',
      });
      return;
    }

    const offering = await CourseOfferingModel.findById(data.offeringId)
      .populate('courseId', 'programId semesterNumber')
      .lean<any>();

    if (!offering || !offering.courseId) {
      res.status(404).json({ error: 'Course offering not found', code: 'OFFERING_NOT_FOUND' });
      return;
    }

    const semesterId = String(offering.semesterId);
    const facultyId = String(offering.facultyId);
    const programId = String(offering.courseId.programId);
    const semesterNumber = Number(offering.courseId.semesterNumber);
    const section = String(offering.section).toUpperCase();

    const conflict = await detectConflict({
      semesterId,
      dayOfWeek: data.dayOfWeek,
      startMinutes,
      endMinutes,
      roomId: data.roomId,
      facultyId,
      programId,
      semesterNumber,
      section,
    });

    if (conflict) {
      res.status(409).json({
        error: `Timetable conflict detected (${conflict.conflictType}) on ${data.dayOfWeek} ${data.startTime}-${data.endTime}`,
        code: 'TIMETABLE_CONFLICT',
        conflictType: conflict.conflictType,
        conflictingSlot: conflict.conflictingSlot,
      });
      return;
    }

    const created = await TimetableSlotModel.create({
      semesterId,
      offeringId: data.offeringId,
      roomId: data.roomId,
      facultyId,
      programId,
      semesterNumber,
      section,
      dayOfWeek: data.dayOfWeek,
      startTime: data.startTime,
      endTime: data.endTime,
      startMinutes,
      endMinutes,
    });

    const slot = await populateSlotQuery(TimetableSlotModel.findById(created._id)).lean();

    await logAudit({
      req,
      action: 'TIMETABLE_SLOT_CREATED',
      entityType: 'TimetableSlot',
      entityId: String(created._id),
      summary: `Scheduled ${data.dayOfWeek} ${data.startTime}-${data.endTime} for offering ${data.offeringId}`,
    });

    res.status(201).json({ slot });
  } catch (err) {
    handleError(res, err, 'Failed to create timetable slot');
  }
});

// PUT /slots/:id
router.put('/slots/:id', requirePermission('timetable:write'), async (req: Request, res: Response) => {
  const data = parseBody(timetableSlotSchema.partial(), req.body, res);
  if (!data) return;

  try {
    const id = String(req.params.id);
    const existing = await TimetableSlotModel.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'Timetable slot not found', code: 'NOT_FOUND' });
      return;
    }

    const offeringId = data.offeringId ?? String(existing.offeringId);
    const roomId = data.roomId ?? String(existing.roomId);
    const dayOfWeek = data.dayOfWeek ?? existing.dayOfWeek;
    const startTime = data.startTime ?? existing.startTime;
    const endTime = data.endTime ?? existing.endTime;

    const startMinutes = timeToMinutes(startTime);
    const endMinutes = timeToMinutes(endTime);
    if (endMinutes <= startMinutes) {
      res.status(400).json({
        error: 'End time must be after start time',
        code: 'INVALID_TIME_RANGE',
      });
      return;
    }

    const offering = await CourseOfferingModel.findById(offeringId)
      .populate('courseId', 'programId semesterNumber')
      .lean<any>();
    if (!offering || !offering.courseId) {
      res.status(404).json({ error: 'Course offering not found', code: 'OFFERING_NOT_FOUND' });
      return;
    }

    const semesterId = String(offering.semesterId);
    const facultyId = String(offering.facultyId);
    const programId = String(offering.courseId.programId);
    const semesterNumber = Number(offering.courseId.semesterNumber);
    const section = String(offering.section).toUpperCase();

    const conflict = await detectConflict({
      semesterId,
      dayOfWeek,
      startMinutes,
      endMinutes,
      roomId,
      facultyId,
      programId,
      semesterNumber,
      section,
      excludeSlotId: id,
    });

    if (conflict) {
      res.status(409).json({
        error: `Timetable conflict detected (${conflict.conflictType}) on ${dayOfWeek} ${startTime}-${endTime}`,
        code: 'TIMETABLE_CONFLICT',
        conflictType: conflict.conflictType,
        conflictingSlot: conflict.conflictingSlot,
      });
      return;
    }

    existing.semesterId = semesterId as any;
    existing.offeringId = offeringId as any;
    existing.roomId = roomId as any;
    existing.facultyId = facultyId as any;
    existing.programId = programId as any;
    existing.semesterNumber = semesterNumber;
    existing.section = section;
    existing.dayOfWeek = dayOfWeek;
    existing.startTime = startTime;
    existing.endTime = endTime;
    existing.startMinutes = startMinutes;
    existing.endMinutes = endMinutes;
    await existing.save();

    const slot = await populateSlotQuery(TimetableSlotModel.findById(existing._id)).lean();

    await logAudit({
      req,
      action: 'TIMETABLE_SLOT_UPDATED',
      entityType: 'TimetableSlot',
      entityId: id,
      summary: `Updated timetable slot ${id} to ${dayOfWeek} ${startTime}-${endTime}`,
    });

    res.json({ slot });
  } catch (err) {
    handleError(res, err, 'Failed to update timetable slot');
  }
});

// DELETE /slots/:id
router.delete('/slots/:id', requirePermission('timetable:write'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const deleted = await TimetableSlotModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      res.status(404).json({ error: 'Timetable slot not found', code: 'NOT_FOUND' });
      return;
    }

    await logAudit({
      req,
      action: 'TIMETABLE_SLOT_DELETED',
      entityType: 'TimetableSlot',
      entityId: id,
      summary: `Deleted timetable slot ${id}`,
    });

    res.json({ ok: true, id });
  } catch (err) {
    handleError(res, err, 'Failed to delete timetable slot');
  }
});

export default router;
