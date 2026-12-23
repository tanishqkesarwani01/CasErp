import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardEdit,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatCard,
  TableWrap,
  Td,
  Th,
  inputClass,
} from '../components/UI';

type StaffTab = 'schedules' | 'assessments';

interface OfferingOpt {
  _id: string;
  section?: string;
  courseId?: { _id?: string; code?: string; title?: string } | string;
  semesterId?: { _id?: string; code?: string; label?: string } | string;
}

interface ExamSchedule {
  _id: string;
  examType: string;
  date: string;
  startTime: string;
  endTime: string;
  maxMarks: number;
  notes?: string;
  offeringId?: OfferingOpt | string;
  roomId?: { _id?: string; code?: string; name?: string } | string;
  semesterId?: { _id?: string; code?: string; label?: string } | string;
}

interface Assessment {
  _id: string;
  title: string;
  type: string;
  maxMarks: number;
  weightage: number;
  isLocked: boolean;
  isPublished: boolean;
  offeringId?: OfferingOpt | string;
}

interface MarkEntryRow {
  enrollmentId: string;
  studentName: string;
  rollNo: string;
  marksObtained: string;
  remarks: string;
  verifiedAt?: string | null;
}

interface StudentCourseResult {
  offeringId?: string;
  courseCode?: string;
  courseTitle?: string;
  weightedTotal?: number;
  weightedPercentage?: number;
  assessments?: {
    title: string;
    type: string;
    marksObtained: number;
    maxMarks: number;
    weightage: number;
    weightedScore?: number;
  }[];
}

function offeringLabel(o?: OfferingOpt | string): string {
  if (!o || typeof o === 'string') return 'Offering';
  const c = typeof o.courseId === 'object' && o.courseId ? o.courseId : null;
  return `${c?.code || 'COURSE'} — ${c?.title || 'Subject'}${o.section ? ` (Sec ${o.section})` : ''}`;
}

export const ExamsPage: React.FC = () => {
  const { hasPermission, user } = useAuth();
  const { t } = useI18n();

  const canStaffRead = hasPermission('exams:read', 'exams:write', 'marks:write', 'marks:verify', 'results:publish');
  const canScheduleWrite = hasPermission('exams:write');
  const canMarksWrite = hasPermission('marks:write');
  const canVerify = hasPermission('marks:verify');
  const canPublish = hasPermission('results:publish');
  const isSelfOnly = !canStaffRead && hasPermission('results:self');

  const [tab, setTab] = useState<StaffTab>('schedules');
  const [schedules, setSchedules] = useState<ExamSchedule[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [offerings, setOfferings] = useState<OfferingOpt[]>([]);
  const [semesters, setSemesters] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [filterOfferingId, setFilterOfferingId] = useState('');

  // Marks sheet modal
  const [activeAssessment, setActiveAssessment] = useState<Assessment | null>(null);
  const [markRows, setMarkRows] = useState<MarkEntryRow[]>([]);
  const [marksSaving, setMarksSaving] = useState(false);

  // Student results
  const [studentResults, setStudentResults] = useState<StudentCourseResult[]>([]);

  // Modals
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    semesterId: '',
    offeringId: '',
    examType: 'END_SEM',
    date: new Date().toISOString().slice(0, 10),
    startTime: '09:30',
    endTime: '12:30',
    roomId: '',
    maxMarks: 100,
    notes: '',
  });

  const [assessmentOpen, setAssessmentOpen] = useState(false);
  const [assessmentForm, setAssessmentForm] = useState({
    offeringId: '',
    title: '',
    type: 'MID_SEM',
    maxMarks: 30,
    weightage: 20,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadStaffData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = filterOfferingId ? `?offeringId=${encodeURIComponent(filterOfferingId)}` : '';
      const [schRes, assRes, offRes, semRes, rmRes] = await Promise.all([
        apiFetch<any>(`/api/exams/schedules${q}`).catch(() => ({ schedules: [] })),
        apiFetch<any>(`/api/exams/assessments${q}`).catch(() => ({ assessments: [] })),
        apiFetch<any>('/api/academic/offerings').catch(() => ({ offerings: [] })),
        apiFetch<any>('/api/academic/semesters').catch(() => ({ semesters: [] })),
        apiFetch<any>('/api/academic/rooms').catch(() => ({ rooms: [] })),
      ]);
      setSchedules(Array.isArray(schRes) ? schRes : schRes?.schedules ?? schRes?.items ?? []);
      setAssessments(Array.isArray(assRes) ? assRes : assRes?.assessments ?? assRes?.items ?? []);
      setOfferings(Array.isArray(offRes) ? offRes : offRes?.offerings ?? offRes?.items ?? []);
      setSemesters(Array.isArray(semRes) ? semRes : semRes?.semesters ?? semRes?.items ?? []);
      setRooms(Array.isArray(rmRes) ? rmRes : rmRes?.rooms ?? rmRes?.items ?? []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load examination data.');
    } finally {
      setLoading(false);
    }
  }, [filterOfferingId]);

  const loadSelfResults = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<any>('/api/exams/my-results');
      const list: StudentCourseResult[] = Array.isArray(res)
        ? res
        : res?.results ?? res?.courses ?? res?.items ?? [];
      setStudentResults(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load published results.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSelfOnly) void loadSelfResults();
    else void loadStaffData();
  }, [isSelfOnly, loadSelfResults, loadStaffData]);

  const openMarksSheet = async (assessment: Assessment) => {
    setError('');
    setSuccess('');
    setActiveAssessment(assessment);
    const offId =
      typeof assessment.offeringId === 'object' ? assessment.offeringId?._id : assessment.offeringId;
    if (!offId) return;
    try {
      const [enrRes, mrkRes] = await Promise.all([
        apiFetch<any>(`/api/academic/enrollments?offeringId=${encodeURIComponent(offId)}`),
        apiFetch<any>(`/api/exams/assessments/${encodeURIComponent(assessment._id)}/marks`).catch(
          () => ({ marks: [] })
        ),
      ]);
      const enrList: any[] = Array.isArray(enrRes) ? enrRes : enrRes?.enrollments ?? enrRes?.items ?? [];
      const mrkList: any[] = Array.isArray(mrkRes) ? mrkRes : mrkRes?.marks ?? mrkRes?.items ?? [];
      const mrkMap = new Map<string, any>();
      for (const m of mrkList) {
        const eid = typeof m.enrollmentId === 'object' ? m.enrollmentId?._id : m.enrollmentId;
        if (eid) mrkMap.set(String(eid), m);
      }
      setMarkRows(
        enrList.map((e) => {
          const st = typeof e.studentId === 'object' && e.studentId ? e.studentId : null;
          const prev = mrkMap.get(String(e._id));
          return {
            enrollmentId: e._id,
            studentName: st?.name || 'Student',
            rollNo: st?.rollNo || '—',
            marksObtained: prev !== undefined ? String(prev.marksObtained) : '',
            remarks: prev?.remarks || '',
            verifiedAt: prev?.verifiedAt || null,
          };
        })
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to load student marks.');
    }
  };

  const handleSaveMarks = async () => {
    if (!activeAssessment) return;
    setError('');
    setSuccess('');
    const max = activeAssessment.maxMarks;
    const entries: { enrollmentId: string; marksObtained: number; remarks: string }[] = [];

    for (const row of markRows) {
      if (row.marksObtained.trim() === '') continue;
      const val = Number(row.marksObtained);
      if (Number.isNaN(val) || val < 0 || val > max) {
        setError(
          `Invalid marks for ${row.studentName}: must be between 0 and ${max}.`
        );
        return;
      }
      entries.push({
        enrollmentId: row.enrollmentId,
        marksObtained: val,
        remarks: row.remarks,
      });
    }

    if (entries.length === 0) {
      setError('Enter marks for at least one student before saving.');
      return;
    }

    setMarksSaving(true);
    try {
      await apiFetch('/api/exams/marks', {
        method: 'POST',
        body: JSON.stringify({ assessmentId: activeAssessment._id, entries }),
      });
      setSuccess(`Marks saved for ${entries.length} student${entries.length === 1 ? '' : 's'}.`);
      await openMarksSheet(activeAssessment);
    } catch (err: any) {
      setError(err?.message || 'Failed to save marks.');
    } finally {
      setMarksSaving(false);
    }
  };

  const handleAssessmentAction = async (
    assessment: Assessment,
    action: 'verify' | 'publish' | 'reopen'
  ) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/exams/assessments/${encodeURIComponent(assessment._id)}/${action}`, {
        method: 'POST',
      });
      setSuccess(
        action === 'verify'
          ? 'Assessment marks verified.'
          : action === 'publish'
          ? 'Assessment results published and locked.'
          : 'Assessment reopened for editing.'
      );
      await loadStaffData();
    } catch (err: any) {
      setError(err?.message || `Failed to ${action} assessment.`);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/exams/schedules', {
        method: 'POST',
        body: JSON.stringify({
          ...scheduleForm,
          maxMarks: Number(scheduleForm.maxMarks),
        }),
      });
      setScheduleOpen(false);
      setSuccess('Exam schedule created.');
      await loadStaffData();
    } catch (err: any) {
      setError(err?.message || 'Failed to create exam schedule.');
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/exams/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setSuccess('Exam schedule removed.');
      await loadStaffData();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete schedule.');
    }
  };

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/exams/assessments', {
        method: 'POST',
        body: JSON.stringify({
          ...assessmentForm,
          maxMarks: Number(assessmentForm.maxMarks),
          weightage: Number(assessmentForm.weightage),
        }),
      });
      setAssessmentOpen(false);
      setAssessmentForm({ offeringId: '', title: '', type: 'MID_SEM', maxMarks: 30, weightage: 20 });
      setSuccess('Assessment created.');
      await loadStaffData();
    } catch (err: any) {
      setError(err?.message || 'Failed to create assessment.');
    }
  };

  // Student / Parent View
  if (isSelfOnly) {
    return (
      <div>
        <PageHeader
          eyebrow={user?.roleCode === 'PARENT' ? 'Guardian Academics' : 'Student Academics'}
          title={t('exams')}
          subtitle="Published assessment scores and weighted academic summaries."
        />

        {error && (
          <div className="mb-4">
            <Alert tone="error">{error}</Alert>
          </div>
        )}

        {loading ? (
          <Card className="p-8 text-center text-sm text-muted">{t('loading')}</Card>
        ) : studentResults.length === 0 ? (
          <EmptyState
            title="No published results yet"
            description="Assessment scores will appear here once verified, locked, and published by the Controller of Examinations."
          />
        ) : (
          <div className="space-y-5">
            {studentResults.map((course, idx) => (
              <Card key={course.offeringId || idx} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-stone px-5 py-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-brass">
                      {course.courseCode || 'COURSE'}
                    </p>
                    <h3 className="font-serif text-xl font-semibold text-navy">
                      {course.courseTitle || 'Subject'}
                    </h3>
                  </div>
                  {typeof course.weightedPercentage === 'number' && (
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-muted">
                        Weighted Standing
                      </p>
                      <p className="font-serif text-2xl font-semibold text-navy tabular-nums">
                        {course.weightedPercentage.toFixed(1)}%
                      </p>
                    </div>
                  )}
                </div>
                {course.assessments && course.assessments.length > 0 ? (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-hairline text-left text-[11px] uppercase tracking-wider text-muted">
                        <th className="px-5 py-2.5">Assessment</th>
                        <th className="px-5 py-2.5">Type</th>
                        <th className="px-5 py-2.5 text-right">Marks</th>
                        <th className="px-5 py-2.5 text-right">Weightage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {course.assessments.map((a, i) => (
                        <tr key={i} className="border-b border-hairline last:border-b-0">
                          <td className="px-5 py-2.5 font-medium text-ink">{a.title}</td>
                          <td className="px-5 py-2.5">
                            <Badge tone="navy">{a.type.replace('_', ' ')}</Badge>
                          </td>
                          <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-navy">
                            {a.marksObtained} / {a.maxMarks}
                          </td>
                          <td className="px-5 py-2.5 text-right tabular-nums text-muted">
                            {a.weightage}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="px-5 py-4 text-xs text-muted">No individual assessment lines available.</p>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Staff View
  return (
    <div>
      <PageHeader
        eyebrow="Controller of Examinations"
        title={t('exams')}
        subtitle="Schedule institutional examinations, record weighted assessment marks, verify submissions, and publish locked results."
        actions={
          <>
            {tab === 'schedules' && canScheduleWrite && (
              <Button onClick={() => setScheduleOpen(true)}>
                <Plus className="h-4 w-4" />
                New Exam Schedule
              </Button>
            )}
            {tab === 'assessments' && (canMarksWrite || canScheduleWrite) && (
              <Button onClick={() => setAssessmentOpen(true)}>
                <Plus className="h-4 w-4" />
                New Assessment
              </Button>
            )}
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {success && (
        <div className="mb-4">
          <Alert tone="success">{success}</Alert>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Scheduled Exams" value={schedules.length} />
        <StatCard label="Assessments" value={assessments.length} />
        <StatCard
          label="Published & Locked"
          value={assessments.filter((a) => a.isPublished).length}
        />
      </div>

      {/* Tabs & Filter */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-hairline">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('schedules')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === 'schedules'
                ? 'border-navy text-navy'
                : 'border-transparent text-muted hover:text-navy'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Exam Schedules
          </button>
          <button
            type="button"
            onClick={() => setTab('assessments')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === 'assessments'
                ? 'border-navy text-navy'
                : 'border-transparent text-muted hover:text-navy'
            }`}
          >
            <ClipboardEdit className="h-3.5 w-3.5" />
            Assessments & Marks
          </button>
        </div>

        <select
          value={filterOfferingId}
          onChange={(e) => setFilterOfferingId(e.target.value)}
          className="mb-2 border border-hairline bg-white px-3 py-1.5 text-xs text-ink focus:border-navy focus:outline-none"
        >
          <option value="">All Course Offerings</option>
          {offerings.map((o) => (
            <option key={o._id} value={o._id}>
              {offeringLabel(o)}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted">{t('loading')}</Card>
      ) : tab === 'schedules' ? (
        schedules.length === 0 ? (
          <EmptyState
            title="No exam schedules yet"
            description="Create date-sheet entries with room allocations, timing, and maximum marks."
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Date & Time</Th>
                <Th>Course Offering</Th>
                <Th>Exam Type</Th>
                <Th>Room</Th>
                <Th className="text-right">Max Marks</Th>
                {canScheduleWrite && <Th className="text-right">{t('actions')}</Th>}
              </tr>
            </thead>
            <tbody>
              {schedules.map((sch) => {
                const rm = typeof sch.roomId === 'object' && sch.roomId ? sch.roomId : null;
                return (
                  <tr key={sch._id}>
                    <Td>
                      <p className="font-medium text-navy tabular-nums">{sch.date}</p>
                      <p className="text-xs text-muted tabular-nums">
                        {sch.startTime} – {sch.endTime}
                      </p>
                    </Td>
                    <Td className="font-medium text-ink">{offeringLabel(sch.offeringId)}</Td>
                    <Td>
                      <Badge tone="brass">{sch.examType.replace('_', ' ')}</Badge>
                    </Td>
                    <Td className="text-xs text-muted">
                      {rm ? `${rm.code} · ${rm.name}` : '—'}
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">{sch.maxMarks}</Td>
                    {canScheduleWrite && (
                      <Td className="text-right">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void handleDeleteSchedule(sch._id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {t('delete')}
                        </Button>
                      </Td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )
      ) : assessments.length === 0 ? (
        <EmptyState
          title="No assessments created"
          description="Add weighted assessments (Assignments, Quizzes, Mid-Sem, End-Sem) to begin entering marks."
        />
      ) : (
        <TableWrap>
          <thead>
            <tr>
              <Th>Assessment</Th>
              <Th>Course Offering</Th>
              <Th>Type</Th>
              <Th className="text-right">Max Marks</Th>
              <Th className="text-right">Weightage</Th>
              <Th>State</Th>
              <Th className="text-right">{t('actions')}</Th>
            </tr>
          </thead>
          <tbody>
            {assessments.map((ass) => (
              <tr key={ass._id}>
                <Td className="font-medium text-navy">{ass.title}</Td>
                <Td className="text-xs text-muted">{offeringLabel(ass.offeringId)}</Td>
                <Td>
                  <Badge tone="navy">{ass.type.replace('_', ' ')}</Badge>
                </Td>
                <Td className="text-right tabular-nums">{ass.maxMarks}</Td>
                <Td className="text-right tabular-nums">{ass.weightage}%</Td>
                <Td>
                  {ass.isPublished ? (
                    <Badge tone="forest">Published & Locked</Badge>
                  ) : ass.isLocked ? (
                    <Badge tone="amber">Locked</Badge>
                  ) : (
                    <Badge tone="stone">Draft / Open</Badge>
                  )}
                </Td>
                <Td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => void openMarksSheet(ass)}>
                      <ClipboardEdit className="h-3.5 w-3.5" />
                      {canMarksWrite && !ass.isLocked ? 'Enter Marks' : 'View Marks'}
                    </Button>
                    {canVerify && !ass.isPublished && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleAssessmentAction(ass, 'verify')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verify
                      </Button>
                    )}
                    {canPublish && !ass.isPublished && (
                      <Button
                        size="sm"
                        onClick={() => void handleAssessmentAction(ass, 'publish')}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Publish
                      </Button>
                    )}
                    {canPublish && ass.isPublished && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => void handleAssessmentAction(ass, 'reopen')}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Reopen
                      </Button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      {/* Create Exam Schedule Modal */}
      <Modal
        open={scheduleOpen}
        title="Schedule Examination"
        onClose={() => setScheduleOpen(false)}
        wide
      >
        <form onSubmit={handleCreateSchedule} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Semester" required>
              <select
                required
                value={scheduleForm.semesterId}
                onChange={(e) => setScheduleForm((f) => ({ ...f, semesterId: e.target.value }))}
                className={inputClass}
              >
                <option value="">Select semester...</option>
                {semesters.map((s: any) => (
                  <option key={s._id} value={s._id}>
                    {s.code} — {s.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Course Offering" required>
              <select
                required
                value={scheduleForm.offeringId}
                onChange={(e) => setScheduleForm((f) => ({ ...f, offeringId: e.target.value }))}
                className={inputClass}
              >
                <option value="">Select offering...</option>
                {offerings.map((o) => (
                  <option key={o._id} value={o._id}>
                    {offeringLabel(o)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Exam Type" required>
              <select
                value={scheduleForm.examType}
                onChange={(e) => setScheduleForm((f) => ({ ...f, examType: e.target.value }))}
                className={inputClass}
              >
                <option value="MID_SEM">Mid-Semester</option>
                <option value="END_SEM">End-Semester</option>
                <option value="PRACTICAL">Practical</option>
                <option value="INTERNAL">Internal</option>
                <option value="QUIZ">Quiz</option>
              </select>
            </Field>
            <Field label="Room / Hall" required>
              <select
                required
                value={scheduleForm.roomId}
                onChange={(e) => setScheduleForm((f) => ({ ...f, roomId: e.target.value }))}
                className={inputClass}
              >
                <option value="">Select room...</option>
                {rooms.map((r: any) => (
                  <option key={r._id} value={r._id}>
                    {r.code} — {r.name} (Cap: {r.capacity})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date" required>
              <input
                type="date"
                required
                value={scheduleForm.date}
                onChange={(e) => setScheduleForm((f) => ({ ...f, date: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Max Marks" required>
              <input
                type="number"
                min={1}
                required
                value={scheduleForm.maxMarks}
                onChange={(e) =>
                  setScheduleForm((f) => ({ ...f, maxMarks: Number(e.target.value) }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field label="Start Time" required>
              <input
                type="time"
                required
                value={scheduleForm.startTime}
                onChange={(e) => setScheduleForm((f) => ({ ...f, startTime: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="End Time" required>
              <input
                type="time"
                required
                value={scheduleForm.endTime}
                onChange={(e) => setScheduleForm((f) => ({ ...f, endTime: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Notes (Optional)">
            <input
              value={scheduleForm.notes}
              onChange={(e) => setScheduleForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Reporting instructions..."
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setScheduleOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit">Save Schedule</Button>
          </div>
        </form>
      </Modal>

      {/* Create Assessment Modal */}
      <Modal
        open={assessmentOpen}
        title="Create Assessment"
        onClose={() => setAssessmentOpen(false)}
      >
        <form onSubmit={handleCreateAssessment} className="space-y-4">
          <Field label="Course Offering" required>
            <select
              required
              value={assessmentForm.offeringId}
              onChange={(e) => setAssessmentForm((f) => ({ ...f, offeringId: e.target.value }))}
              className={inputClass}
            >
              <option value="">Select offering...</option>
              {offerings.map((o) => (
                <option key={o._id} value={o._id}>
                  {offeringLabel(o)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assessment Title" required>
            <input
              required
              value={assessmentForm.title}
              onChange={(e) => setAssessmentForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Mid-Semester Examination I"
              className={inputClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Type" required>
              <select
                value={assessmentForm.type}
                onChange={(e) => setAssessmentForm((f) => ({ ...f, type: e.target.value }))}
                className={inputClass}
              >
                <option value="ASSIGNMENT">Assignment</option>
                <option value="QUIZ">Quiz</option>
                <option value="MID_SEM">Mid-Sem</option>
                <option value="END_SEM">End-Sem</option>
                <option value="PRACTICAL">Practical</option>
                <option value="OTHER">Other</option>
              </select>
            </Field>
            <Field label="Max Marks" required>
              <input
                type="number"
                min={0.5}
                step="0.5"
                required
                value={assessmentForm.maxMarks}
                onChange={(e) =>
                  setAssessmentForm((f) => ({ ...f, maxMarks: Number(e.target.value) }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field label="Weightage (%)" required>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={assessmentForm.weightage}
                onChange={(e) =>
                  setAssessmentForm((f) => ({ ...f, weightage: Number(e.target.value) }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAssessmentOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit">Create Assessment</Button>
          </div>
        </form>
      </Modal>

      {/* Marks Entry Modal */}
      <Modal
        open={Boolean(activeAssessment)}
        title={activeAssessment ? `Marks — ${activeAssessment.title}` : 'Marks'}
        onClose={() => setActiveAssessment(null)}
        wide
      >
        {activeAssessment && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-stone px-4 py-2.5 text-xs">
              <span>
                Max Marks:{' '}
                <strong className="text-navy tabular-nums">{activeAssessment.maxMarks}</strong> ·
                Weightage:{' '}
                <strong className="text-navy tabular-nums">{activeAssessment.weightage}%</strong>
              </span>
              <Badge tone={activeAssessment.isPublished ? 'forest' : activeAssessment.isLocked ? 'amber' : 'stone'}>
                {activeAssessment.isPublished ? 'Published & Locked' : activeAssessment.isLocked ? 'Locked' : 'Open'}
              </Badge>
            </div>

            {markRows.length === 0 ? (
              <EmptyState
                title="No enrolled students"
                description="Enroll students in this offering before recording assessment marks."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Roll No.</Th>
                    <Th>Student Name</Th>
                    <Th>Marks (0–{activeAssessment.maxMarks})</Th>
                    <Th>Remarks</Th>
                  </tr>
                </thead>
                <tbody>
                  {markRows.map((row, idx) => (
                    <tr key={row.enrollmentId}>
                      <Td className="font-mono text-xs text-muted">{row.rollNo}</Td>
                      <Td className="font-medium text-navy">{row.studentName}</Td>
                      <Td>
                        <input
                          type="number"
                          min={0}
                          max={activeAssessment.maxMarks}
                          step="0.5"
                          disabled={!canMarksWrite || activeAssessment.isLocked}
                          value={row.marksObtained}
                          onChange={(e) => {
                            const next = [...markRows];
                            next[idx] = { ...next[idx], marksObtained: e.target.value };
                            setMarkRows(next);
                          }}
                          className="w-28 border border-hairline bg-white px-2.5 py-1 text-xs tabular-nums focus:border-navy focus:outline-none disabled:bg-stone"
                        />
                      </Td>
                      <Td>
                        <input
                          type="text"
                          disabled={!canMarksWrite || activeAssessment.isLocked}
                          value={row.remarks}
                          onChange={(e) => {
                            const next = [...markRows];
                            next[idx] = { ...next[idx], remarks: e.target.value };
                            setMarkRows(next);
                          }}
                          placeholder="Optional..."
                          className="w-full border border-hairline bg-white px-2.5 py-1 text-xs focus:border-navy focus:outline-none disabled:bg-stone"
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setActiveAssessment(null)}>
                Close
              </Button>
              {canMarksWrite && !activeAssessment.isLocked && markRows.length > 0 && (
                <Button onClick={() => void handleSaveMarks()} disabled={marksSaving}>
                  {marksSaving ? 'Saving...' : 'Save Marks'}
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
