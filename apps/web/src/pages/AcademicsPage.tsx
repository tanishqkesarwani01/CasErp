import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  inputClass,
  Modal,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from '../components/UI';

type TabKey =
  | 'departments'
  | 'programs'
  | 'semesters'
  | 'courses'
  | 'rooms'
  | 'offerings'
  | 'enrollments';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'departments', label: 'Departments' },
  { key: 'programs', label: 'Programs' },
  { key: 'semesters', label: 'Semesters' },
  { key: 'courses', label: 'Courses' },
  { key: 'rooms', label: 'Rooms' },
  { key: 'offerings', label: 'Course Offerings' },
  { key: 'enrollments', label: 'Enrollments' },
];

interface AnyRecord {
  _id: string;
  [key: string]: any;
}

export const AcademicsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { t } = useI18n();
  const canWrite = hasPermission('academic:write');
  const canEnroll = hasPermission('enrollments:write');

  const [tab, setTab] = useState<TabKey>('departments');
  const [departments, setDepartments] = useState<AnyRecord[]>([]);
  const [programs, setPrograms] = useState<AnyRecord[]>([]);
  const [semesters, setSemesters] = useState<AnyRecord[]>([]);
  const [courses, setCourses] = useState<AnyRecord[]>([]);
  const [rooms, setRooms] = useState<AnyRecord[]>([]);
  const [offerings, setOfferings] = useState<AnyRecord[]>([]);
  const [enrollments, setEnrollments] = useState<AnyRecord[]>([]);
  const [faculty, setFaculty] = useState<AnyRecord[]>([]);
  const [students, setStudents] = useState<AnyRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [d, p, s, c, r, o, e, fac, stu] = await Promise.all([
        apiFetch<any>('/api/academic/departments').catch(() => []),
        apiFetch<any>('/api/academic/programs').catch(() => []),
        apiFetch<any>('/api/academic/semesters').catch(() => []),
        apiFetch<any>('/api/academic/courses').catch(() => []),
        apiFetch<any>('/api/academic/rooms').catch(() => []),
        apiFetch<any>('/api/academic/offerings').catch(() => []),
        apiFetch<any>('/api/academic/enrollments').catch(() => []),
        apiFetch<any>('/api/admin/users?roleCode=FACULTY').catch(() => []),
        apiFetch<any>('/api/admin/users?roleCode=STUDENT').catch(() => []),
      ]);
      setDepartments(Array.isArray(d) ? d : d.departments || []);
      setPrograms(Array.isArray(p) ? p : p.programs || []);
      setSemesters(Array.isArray(s) ? s : s.semesters || []);
      setCourses(Array.isArray(c) ? c : c.courses || []);
      setRooms(Array.isArray(r) ? r : r.rooms || []);
      setOfferings(Array.isArray(o) ? o : o.offerings || []);
      setEnrollments(Array.isArray(e) ? e : e.enrollments || []);
      setFaculty(Array.isArray(fac) ? fac : fac.users || []);
      setStudents(Array.isArray(stu) ? stu : stu.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load academic data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = (bulk = false) => {
    setFormError('');
    setBulkMode(bulk);
    setSelectedStudentIds([]);
    if (tab === 'departments') setForm({ code: '', name: '', description: '' });
    if (tab === 'programs')
      setForm({ code: '', name: '', departmentId: departments[0]?._id || '', degreeType: 'UG', durationSemesters: '8' });
    if (tab === 'semesters')
      setForm({ code: '', label: '', startDate: '', endDate: '', isActive: true });
    if (tab === 'courses')
      setForm({
        code: '',
        title: '',
        departmentId: departments[0]?._id || '',
        programId: programs[0]?._id || '',
        semesterNumber: '1',
        credits: '4',
        type: 'THEORY',
      });
    if (tab === 'rooms')
      setForm({ code: '', name: '', building: 'Main Block', capacity: '60', type: 'CLASSROOM' });
    if (tab === 'offerings')
      setForm({
        courseId: courses[0]?._id || '',
        semesterId: semesters[0]?._id || '',
        section: 'A',
        facultyId: faculty[0]?._id || '',
        maxSeats: '60',
      });
    if (tab === 'enrollments')
      setForm({
        offeringId: offerings[0]?._id || '',
        studentId: students[0]?._id || '',
      });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      if (tab === 'departments') {
        await apiFetch('/api/academic/departments', { method: 'POST', body: JSON.stringify(form) });
      } else if (tab === 'programs') {
        await apiFetch('/api/academic/programs', {
          method: 'POST',
          body: JSON.stringify({ ...form, durationSemesters: Number(form.durationSemesters) }),
        });
      } else if (tab === 'semesters') {
        await apiFetch('/api/academic/semesters', { method: 'POST', body: JSON.stringify(form) });
      } else if (tab === 'courses') {
        await apiFetch('/api/academic/courses', {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            semesterNumber: Number(form.semesterNumber),
            credits: Number(form.credits),
          }),
        });
      } else if (tab === 'rooms') {
        await apiFetch('/api/academic/rooms', {
          method: 'POST',
          body: JSON.stringify({ ...form, capacity: Number(form.capacity) }),
        });
      } else if (tab === 'offerings') {
        await apiFetch('/api/academic/offerings', {
          method: 'POST',
          body: JSON.stringify({ ...form, maxSeats: Number(form.maxSeats) }),
        });
      } else if (tab === 'enrollments') {
        if (bulkMode) {
          if (selectedStudentIds.length === 0) {
            setFormError('Select at least one student to enroll.');
            setBusy(false);
            return;
          }
          await apiFetch('/api/academic/enrollments/bulk', {
            method: 'POST',
            body: JSON.stringify({ offeringId: form.offeringId, studentIds: selectedStudentIds }),
          });
        } else {
          await apiFetch('/api/academic/enrollments', {
            method: 'POST',
            body: JSON.stringify({ offeringId: form.offeringId, studentId: form.studentId }),
          });
        }
      }
      setSuccess(`Saved ${tab} record.`);
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save record.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (endpoint: string, id: string, label: string) => {
    if (!window.confirm(`Delete ${label}?`)) return;
    setError('');
    try {
      await apiFetch(`/api/academic/${endpoint}/${id}`, { method: 'DELETE' });
      setSuccess(`Deleted ${label}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete record.');
    }
  };

  const allowCreate = tab === 'enrollments' ? canEnroll : canWrite;

  return (
    <div>
      <PageHeader
        eyebrow={t('academicOps')}
        title={t('academics')}
        subtitle="Master structure for departments, programs, semesters, courses, rooms, offerings, and student enrollments."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t('refresh')}
            </Button>
            {allowCreate && tab === 'enrollments' && (
              <Button variant="secondary" size="sm" onClick={() => openCreate(true)}>
                <Users className="h-3.5 w-3.5" />
                Bulk Enroll
              </Button>
            )}
            {allowCreate && (
              <Button size="sm" onClick={() => openCreate(false)}>
                <Plus className="h-3.5 w-3.5" />
                Add {TABS.find((tb) => tb.key === tab)?.label.replace(/s$/, '')}
              </Button>
            )}
          </>
        }
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap border-b border-hairline">
        {TABS.map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => {
              setTab(tb.key);
              setSuccess('');
            }}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === tb.key
                ? 'border-navy text-navy'
                : 'border-transparent text-muted hover:text-navy'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : (
        <>
          {tab === 'departments' &&
            (departments.length === 0 ? (
              <EmptyState title="No departments yet" description="Create your first academic department." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Code</Th>
                    <Th>Name</Th>
                    <Th>Description</Th>
                    <Th>{t('status')}</Th>
                    {canWrite && <Th className="text-right">{t('actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {departments.map((d) => (
                    <tr key={d._id}>
                      <Td className="font-mono text-xs text-navy">{d.code}</Td>
                      <Td className="font-medium text-navy">{d.name}</Td>
                      <Td className="text-xs text-muted">{d.description || '—'}</Td>
                      <Td><Badge tone={d.status === 'ACTIVE' ? 'forest' : 'stone'}>{d.status}</Badge></Td>
                      {canWrite && (
                        <Td className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => void handleDelete('departments', d._id, d.name)}>
                            <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                          </Button>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            ))}

          {tab === 'programs' &&
            (programs.length === 0 ? (
              <EmptyState title="No programs yet" description="Add UG, PG, Diploma, or PhD programs linked to departments." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Code</Th>
                    <Th>Program</Th>
                    <Th>Department</Th>
                    <Th>Degree</Th>
                    <Th>Duration</Th>
                    {canWrite && <Th className="text-right">{t('actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {programs.map((p) => (
                    <tr key={p._id}>
                      <Td className="font-mono text-xs text-navy">{p.code}</Td>
                      <Td className="font-medium text-navy">{p.name}</Td>
                      <Td className="text-xs text-muted">{p.departmentId?.name || '—'}</Td>
                      <Td><Badge tone="brass">{p.degreeType}</Badge></Td>
                      <Td className="text-xs">{p.durationSemesters} semesters</Td>
                      {canWrite && (
                        <Td className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => void handleDelete('programs', p._id, p.name)}>
                            <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                          </Button>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            ))}

          {tab === 'semesters' &&
            (semesters.length === 0 ? (
              <EmptyState title="No semesters configured" description="Create an academic term with start and end dates." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Code</Th>
                    <Th>Label</Th>
                    <Th>Dates</Th>
                    <Th>{t('status')}</Th>
                    {canWrite && <Th className="text-right">{t('actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {semesters.map((s) => (
                    <tr key={s._id}>
                      <Td className="font-mono text-xs text-navy">{s.code}</Td>
                      <Td className="font-medium text-navy">{s.label}</Td>
                      <Td className="text-xs text-muted">{s.startDate} → {s.endDate}</Td>
                      <Td><Badge tone={s.isActive ? 'forest' : 'stone'}>{s.isActive ? 'Active' : 'Closed'}</Badge></Td>
                      {canWrite && (
                        <Td className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => void handleDelete('semesters', s._id, s.label)}>
                            <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                          </Button>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            ))}

          {tab === 'courses' &&
            (courses.length === 0 ? (
              <EmptyState title="No courses added" description="Define theory, lab, elective, or project courses under programs." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Code</Th>
                    <Th>Title</Th>
                    <Th>Program</Th>
                    <Th>Sem</Th>
                    <Th>Credits</Th>
                    <Th>Type</Th>
                    {canWrite && <Th className="text-right">{t('actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {courses.map((c) => (
                    <tr key={c._id}>
                      <Td className="font-mono text-xs text-navy">{c.code}</Td>
                      <Td className="font-medium text-navy">{c.title}</Td>
                      <Td className="text-xs text-muted">{c.programId?.code || '—'}</Td>
                      <Td className="text-xs">{c.semesterNumber}</Td>
                      <Td className="text-xs tabular-nums">{c.credits}</Td>
                      <Td><Badge tone="navy">{c.type}</Badge></Td>
                      {canWrite && (
                        <Td className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => void handleDelete('courses', c._id, c.title)}>
                            <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                          </Button>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            ))}

          {tab === 'rooms' &&
            (rooms.length === 0 ? (
              <EmptyState title="No rooms configured" description="Add classrooms, laboratories, seminar halls, and auditoriums." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Code</Th>
                    <Th>Name</Th>
                    <Th>Building</Th>
                    <Th>Capacity</Th>
                    <Th>Type</Th>
                    {canWrite && <Th className="text-right">{t('actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((r) => (
                    <tr key={r._id}>
                      <Td className="font-mono text-xs text-navy">{r.code}</Td>
                      <Td className="font-medium text-navy">{r.name}</Td>
                      <Td className="text-xs text-muted">{r.building || '—'}</Td>
                      <Td className="text-xs tabular-nums">{r.capacity}</Td>
                      <Td><Badge tone="stone">{r.type}</Badge></Td>
                      {canWrite && (
                        <Td className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => void handleDelete('rooms', r._id, r.name)}>
                            <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                          </Button>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            ))}

          {tab === 'offerings' &&
            (offerings.length === 0 ? (
              <EmptyState title="No course offerings" description="Link a course, semester, section, and faculty member to create an offering." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Course</Th>
                    <Th>Semester</Th>
                    <Th>Section</Th>
                    <Th>Faculty</Th>
                    <Th>Max Seats</Th>
                    {canWrite && <Th className="text-right">{t('actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {offerings.map((o) => (
                    <tr key={o._id}>
                      <Td className="font-medium text-navy">
                        {o.courseId?.code} — {o.courseId?.title}
                      </Td>
                      <Td className="text-xs text-muted">{o.semesterId?.label || o.semesterId?.code || '—'}</Td>
                      <Td><Badge tone="brass">{o.section}</Badge></Td>
                      <Td className="text-xs">{o.facultyId?.name || '—'}</Td>
                      <Td className="text-xs tabular-nums">{o.maxSeats}</Td>
                      {canWrite && (
                        <Td className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => void handleDelete('offerings', o._id, o.courseId?.code || 'offering')}>
                            <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                          </Button>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            ))}

          {tab === 'enrollments' &&
            (enrollments.length === 0 ? (
              <EmptyState title="No student enrollments" description="Enroll students individually or in bulk into active course offerings." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Student</Th>
                    <Th>Roll No</Th>
                    <Th>Course Offering</Th>
                    <Th>{t('status')}</Th>
                    {canEnroll && <Th className="text-right">{t('actions')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {enrollments.map((en) => (
                    <tr key={en._id}>
                      <Td className="font-medium text-navy">{en.studentId?.name || '—'}</Td>
                      <Td className="font-mono text-xs text-muted">{en.studentId?.rollNo || '—'}</Td>
                      <Td className="text-xs">
                        {en.offeringId?.courseId?.code} — {en.offeringId?.courseId?.title} (Sec {en.offeringId?.section})
                      </Td>
                      <Td><Badge tone={en.status === 'ACTIVE' ? 'forest' : 'stone'}>{en.status}</Badge></Td>
                      {canEnroll && (
                        <Td className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => void handleDelete('enrollments', en._id, 'enrollment')}>
                            <Trash2 className="h-3.5 w-3.5 text-oxblood" />
                          </Button>
                        </Td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            ))}
        </>
      )}

      {/* Dynamic Create Modal */}
      <Modal
        open={modalOpen}
        title={
          tab === 'enrollments' && bulkMode
            ? 'Bulk Enroll Students'
            : `Add ${TABS.find((tb) => tb.key === tab)?.label.replace(/s$/, '')}`
        }
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}

          {tab === 'departments' && (
            <>
              <Field label="Department Code" required>
                <input className={inputClass} required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </Field>
              <Field label="Department Name" required>
                <input className={inputClass} required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Description">
                <textarea className={inputClass} rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Field>
            </>
          )}

          {tab === 'programs' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Program Code" required>
                  <input className={inputClass} required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </Field>
                <Field label="Degree Type" required>
                  <select className={inputClass} value={form.degreeType || 'UG'} onChange={(e) => setForm({ ...form, degreeType: e.target.value })}>
                    <option value="UG">UG</option>
                    <option value="PG">PG</option>
                    <option value="DIPLOMA">DIPLOMA</option>
                    <option value="PHD">PHD</option>
                  </select>
                </Field>
              </div>
              <Field label="Program Name" required>
                <input className={inputClass} required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Department" required>
                  <select className={inputClass} required value={form.departmentId || ''} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                    <option value="">Select</option>
                    {departments.map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
                  </select>
                </Field>
                <Field label="Duration (Semesters)" required>
                  <input type="number" min={1} max={12} className={inputClass} required value={form.durationSemesters || '8'} onChange={(e) => setForm({ ...form, durationSemesters: e.target.value })} />
                </Field>
              </div>
            </>
          )}

          {tab === 'semesters' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Semester Code" required>
                  <input className={inputClass} placeholder="2026-ODD" required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </Field>
                <Field label="Label" required>
                  <input className={inputClass} placeholder="Odd Semester 2026" required value={form.label || ''} onChange={(e) => setForm({ ...form, label: e.target.value })} />
                </Field>
                <Field label="Start Date" required>
                  <input type="date" className={inputClass} required value={form.startDate || ''} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </Field>
                <Field label="End Date" required>
                  <input type="date" className={inputClass} required value={form.endDate || ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={Boolean(form.isActive)} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="accent-navy" />
                Active term
              </label>
            </>
          )}

          {tab === 'courses' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Course Code" required>
                  <input className={inputClass} required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </Field>
                <Field label="Course Type" required>
                  <select className={inputClass} value={form.type || 'THEORY'} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                    <option value="THEORY">THEORY</option>
                    <option value="LAB">LAB</option>
                    <option value="ELECTIVE">ELECTIVE</option>
                    <option value="PROJECT">PROJECT</option>
                  </select>
                </Field>
              </div>
              <Field label="Course Title" required>
                <input className={inputClass} required value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Department" required>
                  <select className={inputClass} required value={form.departmentId || ''} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                    <option value="">Select</option>
                    {departments.map((d) => <option key={d._id} value={d._id}>{d.code}</option>)}
                  </select>
                </Field>
                <Field label="Program" required>
                  <select className={inputClass} required value={form.programId || ''} onChange={(e) => setForm({ ...form, programId: e.target.value })}>
                    <option value="">Select</option>
                    {programs.map((p) => <option key={p._id} value={p._id}>{p.code}</option>)}
                  </select>
                </Field>
                <Field label="Semester Number" required>
                  <input type="number" min={1} max={12} className={inputClass} required value={form.semesterNumber || '1'} onChange={(e) => setForm({ ...form, semesterNumber: e.target.value })} />
                </Field>
                <Field label="Credits" required>
                  <input type="number" step="0.5" min={0.5} max={20} className={inputClass} required value={form.credits || '4'} onChange={(e) => setForm({ ...form, credits: e.target.value })} />
                </Field>
              </div>
            </>
          )}

          {tab === 'rooms' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Room Code" required>
                <input className={inputClass} required value={form.code || ''} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </Field>
              <Field label="Room Name" required>
                <input className={inputClass} required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Building">
                <input className={inputClass} value={form.building || ''} onChange={(e) => setForm({ ...form, building: e.target.value })} />
              </Field>
              <Field label="Capacity" required>
                <input type="number" min={1} className={inputClass} required value={form.capacity || '60'} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
              </Field>
              <Field label="Type" required>
                <select className={inputClass} value={form.type || 'CLASSROOM'} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="CLASSROOM">CLASSROOM</option>
                  <option value="LAB">LAB</option>
                  <option value="HALL">HALL</option>
                  <option value="SEMINAR">SEMINAR</option>
                </select>
              </Field>
            </div>
          )}

          {tab === 'offerings' && (
            <div className="space-y-3">
              <Field label="Course" required>
                <select className={inputClass} required value={form.courseId || ''} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
                  <option value="">Select course</option>
                  {courses.map((c) => <option key={c._id} value={c._id}>{c.code} — {c.title}</option>)}
                </select>
              </Field>
              <Field label="Semester" required>
                <select className={inputClass} required value={form.semesterId || ''} onChange={(e) => setForm({ ...form, semesterId: e.target.value })}>
                  <option value="">Select semester</option>
                  {semesters.map((s) => <option key={s._id} value={s._id}>{s.code} — {s.label}</option>)}
                </select>
              </Field>
              <Field label="Faculty" required>
                <select className={inputClass} required value={form.facultyId || ''} onChange={(e) => setForm({ ...form, facultyId: e.target.value })}>
                  <option value="">Select faculty</option>
                  {faculty.map((f) => <option key={f._id} value={f._id}>{f.name} ({f.email})</option>)}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Section" required>
                  <input className={inputClass} required value={form.section || 'A'} onChange={(e) => setForm({ ...form, section: e.target.value })} />
                </Field>
                <Field label="Max Seats" required>
                  <input type="number" min={1} className={inputClass} required value={form.maxSeats || '60'} onChange={(e) => setForm({ ...form, maxSeats: e.target.value })} />
                </Field>
              </div>
            </div>
          )}

          {tab === 'enrollments' && (
            <div className="space-y-3">
              <Field label="Course Offering" required>
                <select className={inputClass} required value={form.offeringId || ''} onChange={(e) => setForm({ ...form, offeringId: e.target.value })}>
                  <option value="">Select offering</option>
                  {offerings.map((o) => (
                    <option key={o._id} value={o._id}>
                      {o.courseId?.code} — {o.courseId?.title} (Sec {o.section})
                    </option>
                  ))}
                </select>
              </Field>
              {bulkMode ? (
                <Field label={`Select Students (${selectedStudentIds.length} selected)`} required>
                  <div className="max-h-56 space-y-1 overflow-y-auto border border-hairline p-2">
                    {students.length === 0 ? (
                      <p className="p-2 text-xs text-muted">No students available yet.</p>
                    ) : (
                      students.map((st) => (
                        <label key={st._id} className="flex cursor-pointer items-center gap-2 px-2 py-1 text-xs hover:bg-paper">
                          <input
                            type="checkbox"
                            className="accent-navy"
                            checked={selectedStudentIds.includes(st._id)}
                            onChange={() =>
                              setSelectedStudentIds((prev) =>
                                prev.includes(st._id)
                                  ? prev.filter((id) => id !== st._id)
                                  : [...prev, st._id]
                              )
                            }
                          />
                          <span className="font-medium text-navy">{st.name}</span>
                          <span className="font-mono text-muted">{st.rollNo || st.email}</span>
                        </label>
                      ))
                    )}
                  </div>
                </Field>
              ) : (
                <Field label="Student" required>
                  <select className={inputClass} required value={form.studentId || ''} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
                    <option value="">Select student</option>
                    {students.map((st) => (
                      <option key={st._id} value={st._id}>
                        {st.name} ({st.rollNo || st.email})
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-hairline pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving...' : t('save')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
