import { Router } from 'express';
import {
  calculateAttendancePercent,
  calculateWeightedTotal,
  isAttendanceDefaulter,
  roundMoney,
} from '@cas-erp/shared';
import {
  AssessmentModel,
  AttendanceModel,
  CourseOfferingModel,
  EnrollmentModel,
  InstitutionSettingsModel,
  LedgerEntryModel,
  MarkRecordModel,
  SemesterModel,
  UserModel,
} from '../models/index.js';
import { authenticate, getAttendanceThreshold, requirePermission } from '../middleware/auth.js';
import { sendCsv, sendPdfTable } from '../utils/exports.js';

const router = Router();
router.use(authenticate);
router.use(requirePermission('reports:read'));

async function getInstitutionName(): Promise<string> {
  const settings = await InstitutionSettingsModel.findOne({ key: 'PRIMARY' }).lean<{
    name?: string;
    university?: string;
    city?: string;
  }>();
  if (!settings) return 'Centre for Advanced Studies (CAS), AKTU, Lucknow';
  return `${settings.name}, ${settings.city}`;
}

function getFormat(val: unknown): 'json' | 'csv' | 'pdf' {
  if (val === 'csv') return 'csv';
  if (val === 'pdf') return 'pdf';
  return 'json';
}

// GET /course — course-wise enrollment, attendance %, avg weighted marks
router.get('/course', async (req, res, next) => {
  try {
    const format = getFormat(req.query.format);
    const offerings = await CourseOfferingModel.find({ status: 'ACTIVE' })
      .populate('courseId', 'code title credits')
      .populate('semesterId', 'code label')
      .populate('facultyId', 'name')
      .lean<any[]>();

    const [enrollments, attendance, assessments, marks] = await Promise.all([
      EnrollmentModel.find({ status: 'ACTIVE' }).lean<any[]>(),
      AttendanceModel.find().lean<any[]>(),
      AssessmentModel.find().lean<any[]>(),
      MarkRecordModel.find().lean<any[]>(),
    ]);

    const enrollCountByOffering = new Map<string, number>();
    for (const e of enrollments) {
      const oid = String(e.offeringId);
      enrollCountByOffering.set(oid, (enrollCountByOffering.get(oid) || 0) + 1);
    }

    const attByOffering = new Map<string, { attended: number; held: number }>();
    for (const a of attendance) {
      const oid = String(a.offeringId);
      const curr = attByOffering.get(oid) || { attended: 0, held: 0 };
      curr.held += 1;
      if (a.status === 'PRESENT') curr.attended += 1;
      attByOffering.set(oid, curr);
    }

    const assessMap = new Map<string, any>(assessments.map((a) => [String(a._id), a]));
    const marksByOfferingStudent = new Map<string, Map<string, any[]>>();
    for (const m of marks) {
      const a = assessMap.get(String(m.assessmentId));
      if (!a) continue;
      const oid = String(m.offeringId);
      const sid = String(m.studentId);
      if (!marksByOfferingStudent.has(oid)) marksByOfferingStudent.set(oid, new Map());
      const smap = marksByOfferingStudent.get(oid)!;
      const list = smap.get(sid) || [];
      list.push({
        marksObtained: m.marksObtained,
        maxMarks: a.maxMarks,
        weightage: a.weightage,
      });
      smap.set(sid, list);
    }

    const rows = offerings.map((o) => {
      const oid = String(o._id);
      const enrolled = enrollCountByOffering.get(oid) || 0;
      const att = attByOffering.get(oid) || { attended: 0, held: 0 };
      const attendancePercent = calculateAttendancePercent(att.attended, att.held);

      const smap = marksByOfferingStudent.get(oid);
      let avgWeightedMarks = 0;
      if (smap && smap.size > 0) {
        const totals = Array.from(smap.values()).map(
          (items) => calculateWeightedTotal(items).totalPercentage
        );
        avgWeightedMarks =
          Math.round((totals.reduce((sum, v) => sum + v, 0) / totals.length) * 100) / 100;
      }

      return {
        offeringId: oid,
        courseCode: o.courseId?.code || '',
        courseTitle: o.courseId?.title || '',
        semester: o.semesterId?.label || '',
        section: o.section,
        faculty: o.facultyId?.name || '',
        enrolled,
        attendancePercent,
        avgWeightedMarks,
      };
    });

    if (format === 'csv') {
      sendCsv(
        res,
        'cas-erp-course-report.csv',
        ['Course Code', 'Title', 'Semester', 'Section', 'Faculty', 'Enrolled', 'Attendance %', 'Avg Marks %'],
        rows.map((r) => [
          r.courseCode,
          r.courseTitle,
          r.semester,
          r.section,
          r.faculty,
          r.enrolled,
          r.attendancePercent,
          r.avgWeightedMarks,
        ])
      );
      return;
    }

    if (format === 'pdf') {
      sendPdfTable(res, {
        filename: 'cas-erp-course-report.pdf',
        title: 'Course-wise Enrollment, Attendance & Performance Report',
        institutionName: await getInstitutionName(),
        headers: ['Code', 'Title', 'Semester', 'Sec', 'Faculty', 'Enrolled', 'Att %', 'Avg Marks %'],
        rows: rows.map((r) => [
          r.courseCode,
          r.courseTitle,
          r.semester,
          r.section,
          r.faculty,
          r.enrolled,
          `${r.attendancePercent}%`,
          `${r.avgWeightedMarks}%`,
        ]),
      });
      return;
    }

    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

// GET /semester — semester-wise offerings, enrollments, attendance %
router.get('/semester', async (req, res, next) => {
  try {
    const format = getFormat(req.query.format);
    const [semesters, offerings, enrollments, attendance] = await Promise.all([
      SemesterModel.find().sort({ startDate: -1 }).lean<any[]>(),
      CourseOfferingModel.find().lean<any[]>(),
      EnrollmentModel.find({ status: 'ACTIVE' }).lean<any[]>(),
      AttendanceModel.find().lean<any[]>(),
    ]);

    const offeringToSem = new Map<string, string>(
      offerings.map((o) => [String(o._id), String(o.semesterId)])
    );

    const rows = semesters.map((sem) => {
      const sid = String(sem._id);
      const semOfferings = offerings.filter((o) => String(o.semesterId) === sid);
      const semOfferingIds = new Set(semOfferings.map((o) => String(o._id)));
      const semEnrollments = enrollments.filter((e) => semOfferingIds.has(String(e.offeringId)));
      const semAtt = attendance.filter((a) => offeringToSem.get(String(a.offeringId)) === sid);
      const attended = semAtt.filter((a) => a.status === 'PRESENT').length;
      const held = semAtt.length;
      return {
        semesterId: sid,
        code: sem.code,
        label: sem.label,
        offerings: semOfferings.length,
        enrollments: semEnrollments.length,
        attendanceSessions: held,
        attendancePercent: calculateAttendancePercent(attended, held),
        isActive: sem.isActive,
      };
    });

    if (format === 'csv') {
      sendCsv(
        res,
        'cas-erp-semester-report.csv',
        ['Code', 'Label', 'Offerings', 'Enrollments', 'Attendance Records', 'Attendance %', 'Active'],
        rows.map((r) => [
          r.code,
          r.label,
          r.offerings,
          r.enrollments,
          r.attendanceSessions,
          r.attendancePercent,
          r.isActive ? 'YES' : 'NO',
        ])
      );
      return;
    }

    if (format === 'pdf') {
      sendPdfTable(res, {
        filename: 'cas-erp-semester-report.pdf',
        title: 'Semester-wise Academic Operations Summary',
        institutionName: await getInstitutionName(),
        headers: ['Code', 'Semester', 'Offerings', 'Enrollments', 'Att Records', 'Att %', 'Active'],
        rows: rows.map((r) => [
          r.code,
          r.label,
          r.offerings,
          r.enrollments,
          r.attendanceSessions,
          `${r.attendancePercent}%`,
          r.isActive ? 'Active' : 'Closed',
        ]),
      });
      return;
    }

    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

// GET /student?studentId=... — student-wise academic summary
router.get('/student', async (req, res, next) => {
  try {
    const format = getFormat(req.query.format);
    let studentId = typeof req.query.studentId === 'string' ? req.query.studentId : '';
    if (req.user!.roleCode === 'STUDENT') {
      studentId = req.user!.id;
    }
    if (!studentId) {
      res.status(400).json({ error: 'studentId query parameter is required' });
      return;
    }

    const student = await UserModel.findById(studentId)
      .select('name email rollNo section semesterNumber programId')
      .populate('programId', 'code name')
      .lean<any>();
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const threshold = await getAttendanceThreshold();
    const enrollments = await EnrollmentModel.find({ studentId, status: 'ACTIVE' })
      .populate({
        path: 'offeringId',
        populate: [
          { path: 'courseId', select: 'code title credits' },
          { path: 'semesterId', select: 'code label' },
        ],
      })
      .lean<any[]>();

    const [attendance, assessments, marks] = await Promise.all([
      AttendanceModel.find({ studentId }).lean<any[]>(),
      AssessmentModel.find({
        offeringId: { $in: enrollments.map((e) => e.offeringId?._id ?? e.offeringId) },
        isPublished: true,
      }).lean<any[]>(),
      MarkRecordModel.find({ studentId }).lean<any[]>(),
    ]);

    const assessMap = new Map<string, any>(assessments.map((a) => [String(a._id), a]));

    const rows = enrollments.map((e) => {
      const eid = String(e._id);
      const oid = String(e.offeringId?._id ?? e.offeringId);
      const att = attendance.filter((a) => String(a.enrollmentId) === eid);
      const attended = att.filter((a) => a.status === 'PRESENT').length;
      const held = att.length;
      const courseMarks = marks
        .filter((m) => String(m.offeringId) === oid && assessMap.has(String(m.assessmentId)))
        .map((m) => {
          const a = assessMap.get(String(m.assessmentId));
          return {
            marksObtained: m.marksObtained,
            maxMarks: a.maxMarks,
            weightage: a.weightage,
          };
        });
      const weighted = calculateWeightedTotal(courseMarks);

      return {
        courseCode: e.offeringId?.courseId?.code || '',
        courseTitle: e.offeringId?.courseId?.title || '',
        semester: e.offeringId?.semesterId?.label || '',
        attended,
        held,
        attendancePercent: calculateAttendancePercent(attended, held),
        isDefaulter: isAttendanceDefaulter(attended, held, threshold),
        weightedMarksPercent: weighted.totalPercentage,
      };
    });

    if (format === 'csv') {
      sendCsv(
        res,
        `cas-erp-student-${student.rollNo || studentId}.csv`,
        ['Course Code', 'Title', 'Semester', 'Attended', 'Held', 'Attendance %', 'Status', 'Published Marks %'],
        rows.map((r) => [
          r.courseCode,
          r.courseTitle,
          r.semester,
          r.attended,
          r.held,
          r.attendancePercent,
          r.isDefaulter ? 'DEFAULTER' : 'OK',
          r.weightedMarksPercent,
        ])
      );
      return;
    }

    if (format === 'pdf') {
      sendPdfTable(res, {
        filename: `cas-erp-student-${student.rollNo || studentId}.pdf`,
        title: `Student Academic Report — ${student.name}`,
        subtitle: `Roll No: ${student.rollNo || 'N/A'} | Email: ${student.email} | Attendance Threshold: ${threshold}%`,
        institutionName: await getInstitutionName(),
        headers: ['Code', 'Title', 'Semester', 'Attended', 'Held', 'Att %', 'Status', 'Marks %'],
        rows: rows.map((r) => [
          r.courseCode,
          r.courseTitle,
          r.semester,
          r.attended,
          r.held,
          `${r.attendancePercent}%`,
          r.isDefaulter ? 'Defaulter' : 'OK',
          `${r.weightedMarksPercent}%`,
        ]),
      });
      return;
    }

    res.json({ student, threshold, rows });
  } catch (err) {
    next(err);
  }
});

// GET /defaulters — attendance below threshold
router.get('/defaulters', async (req, res, next) => {
  try {
    const format = getFormat(req.query.format);
    const threshold = await getAttendanceThreshold();
    const records = await AttendanceModel.find().lean<any[]>();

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

    const flagged = Array.from(stats.entries()).filter(
      ([, v]) => v.held > 0 && isAttendanceDefaulter(v.attended, v.held, threshold)
    );

    const enrollments = await EnrollmentModel.find({
      _id: { $in: flagged.map(([id]) => id) },
    })
      .populate('studentId', 'name rollNo email')
      .populate({
        path: 'offeringId',
        populate: [
          { path: 'courseId', select: 'code title' },
          { path: 'semesterId', select: 'label' },
        ],
      })
      .lean<any[]>();

    const eMap = new Map<string, any>(enrollments.map((e) => [String(e._id), e]));

    const rows = flagged
      .map(([eid, v]) => {
        const e = eMap.get(eid);
        if (!e) return null;
        return {
          rollNo: e.studentId?.rollNo || '',
          studentName: e.studentId?.name || '',
          email: e.studentId?.email || '',
          courseCode: e.offeringId?.courseId?.code || '',
          courseTitle: e.offeringId?.courseId?.title || '',
          semester: e.offeringId?.semesterId?.label || '',
          attended: v.attended,
          held: v.held,
          attendancePercent: calculateAttendancePercent(v.attended, v.held),
          threshold,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => a.attendancePercent - b.attendancePercent);

    if (format === 'csv') {
      sendCsv(
        res,
        'cas-erp-defaulters-report.csv',
        ['Roll No', 'Student Name', 'Course Code', 'Course Title', 'Semester', 'Attended', 'Held', 'Attendance %', 'Threshold %'],
        rows.map((r: any) => [
          r.rollNo,
          r.studentName,
          r.courseCode,
          r.courseTitle,
          r.semester,
          r.attended,
          r.held,
          r.attendancePercent,
          r.threshold,
        ])
      );
      return;
    }

    if (format === 'pdf') {
      sendPdfTable(res, {
        filename: 'cas-erp-defaulters-report.pdf',
        title: `Attendance Defaulters Report (Below ${threshold}%)`,
        institutionName: await getInstitutionName(),
        headers: ['Roll No', 'Student', 'Course', 'Semester', 'Attended', 'Held', 'Att %'],
        rows: rows.map((r: any) => [
          r.rollNo,
          r.studentName,
          `${r.courseCode} ${r.courseTitle}`,
          r.semester,
          r.attended,
          r.held,
          `${r.attendancePercent}%`,
        ]),
      });
      return;
    }

    res.json({ threshold, rows });
  } catch (err) {
    next(err);
  }
});

// GET /ledger — financial ledger summary & debit/credit balance
router.get('/ledger', async (req, res, next) => {
  try {
    const format = getFormat(req.query.format);
    const entries = await LedgerEntryModel.find()
      .sort({ date: -1, createdAt: -1 })
      .lean<any[]>();

    const totalDebit = roundMoney(entries.reduce((sum, e) => sum + (e.totalDebit || 0), 0));
    const totalCredit = roundMoney(entries.reduce((sum, e) => sum + (e.totalCredit || 0), 0));
    const balanced = Math.abs(totalDebit - totalCredit) < 0.005;

    const rows = entries.map((e) => ({
      entryNumber: e.entryNumber,
      date: e.date,
      description: e.description,
      referenceType: e.referenceType,
      totalDebit: roundMoney(e.totalDebit || 0),
      totalCredit: roundMoney(e.totalCredit || 0),
    }));

    if (format === 'csv') {
      sendCsv(
        res,
        'cas-erp-ledger-report.csv',
        ['Entry No', 'Date', 'Description', 'Reference Type', 'Debit (INR)', 'Credit (INR)'],
        rows.map((r) => [
          r.entryNumber,
          r.date,
          r.description,
          r.referenceType,
          r.totalDebit,
          r.totalCredit,
        ])
      );
      return;
    }

    if (format === 'pdf') {
      sendPdfTable(res, {
        filename: 'cas-erp-ledger-report.pdf',
        title: 'Double-Entry Financial Ledger Report',
        subtitle: `Total Debit: INR ${totalDebit} | Total Credit: INR ${totalCredit} | Balanced: ${balanced ? 'YES' : 'NO'}`,
        institutionName: await getInstitutionName(),
        headers: ['Entry No', 'Date', 'Description', 'Type', 'Debit (INR)', 'Credit (INR)'],
        rows: rows.map((r) => [
          r.entryNumber,
          r.date,
          r.description,
          r.referenceType,
          r.totalDebit,
          r.totalCredit,
        ]),
      });
      return;
    }

    res.json({ totalDebit, totalCredit, balanced, rows });
  } catch (err) {
    next(err);
  }
});

export default router;
