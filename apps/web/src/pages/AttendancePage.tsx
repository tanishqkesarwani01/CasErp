import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CalendarCheck2,
  CheckCheck,
  Copy,
  Check,
  QrCode,
  RefreshCw,
  Send,
  AlertTriangle,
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

type StaffTab = 'sheet' | 'summary';

interface OfferingOption {
  _id: string;
  section?: string;
  courseId?: { _id?: string; code?: string; title?: string } | string;
  semesterId?: { _id?: string; code?: string; label?: string } | string;
  facultyId?: { _id?: string; name?: string } | string;
}

interface EnrollmentRow {
  _id: string;
  studentId?: { _id?: string; name?: string; rollNo?: string; email?: string } | string;
}

interface AttendanceEntryState {
  enrollmentId: string;
  studentName: string;
  rollNo: string;
  status: 'PRESENT' | 'ABSENT';
  remarks: string;
}

interface AttendanceSummaryRow {
  offeringId?: string;
  courseCode?: string;
  courseTitle?: string;
  section?: string;
  studentId?: string;
  studentName?: string;
  rollNo?: string;
  attended: number;
  held: number;
  percentage: number;
  isDefaulter?: boolean;
}

interface QrSessionState {
  token: string;
  expiresAt: string;
  dataUrl: string;
  date: string;
  offeringLabel: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getOfferingLabel(o: OfferingOption): string {
  const course = typeof o.courseId === 'object' && o.courseId ? o.courseId : null;
  const sem = typeof o.semesterId === 'object' && o.semesterId ? o.semesterId : null;
  const code = course?.code ?? 'COURSE';
  const title = course?.title ?? 'Offering';
  const section = o.section ? `Sec ${o.section}` : '';
  const semLabel = sem?.code ? ` · ${sem.code}` : '';
  return `${code} — ${title}${section ? ` (${section})` : ''}${semLabel}`;
}

export const AttendancePage: React.FC = () => {
  const { hasPermission, institution, user } = useAuth();
  const { t } = useI18n();

  const canStaffRead = hasPermission('attendance:read', 'attendance:write');
  const canWrite = hasPermission('attendance:write');
  const isSelfOnly = !canStaffRead && hasPermission('attendance:self');
  const threshold = institution?.attendanceThreshold ?? 75;

  const [tab, setTab] = useState<StaffTab>('sheet');
  const [offerings, setOfferings] = useState<OfferingOption[]>([]);
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [entries, setEntries] = useState<AttendanceEntryState[]>([]);
  const [summaryRows, setSummaryRows] = useState<AttendanceSummaryRow[]>([]);
  const [defaulters, setDefaulters] = useState<AttendanceSummaryRow[]>([]);
  const [selfSummary, setSelfSummary] = useState<AttendanceSummaryRow[]>([]);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // QR Session modal (staff)
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDuration, setQrDuration] = useState(10);
  const [qrSession, setQrSession] = useState<QrSessionState | null>(null);
  const [qrCopied, setQrCopied] = useState(false);
  const [qrGenerating, setQrGenerating] = useState(false);

  // Student QR Check-in
  const [checkInToken, setCheckInToken] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);

  const loadOfferings = useCallback(async () => {
    try {
      const data = await apiFetch<any>('/api/academic/offerings');
      const list: OfferingOption[] = Array.isArray(data)
        ? data
        : data?.offerings ?? data?.items ?? [];
      setOfferings(list);
      if (list.length > 0 && !selectedOfferingId) {
        setSelectedOfferingId(list[0]._id);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load course offerings.');
    }
  }, [selectedOfferingId]);

  const loadSheet = useCallback(async (offeringId: string, date: string) => {
    if (!offeringId) {
      setEntries([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [enrRes, attRes] = await Promise.all([
        apiFetch<any>(`/api/academic/enrollments?offeringId=${encodeURIComponent(offeringId)}`),
        apiFetch<any>(
          `/api/attendance?offeringId=${encodeURIComponent(offeringId)}&date=${encodeURIComponent(date)}`
        ).catch(() => ({ records: [] })),
      ]);

      const enrollList: EnrollmentRow[] = Array.isArray(enrRes)
        ? enrRes
        : enrRes?.enrollments ?? enrRes?.items ?? [];
      const existingList: any[] = Array.isArray(attRes)
        ? attRes
        : attRes?.records ?? attRes?.attendance ?? attRes?.items ?? [];

      const existingMap = new Map<string, { status: 'PRESENT' | 'ABSENT'; remarks: string }>();
      for (const rec of existingList) {
        const eid = typeof rec.enrollmentId === 'object' ? rec.enrollmentId?._id : rec.enrollmentId;
        if (eid) {
          existingMap.set(String(eid), {
            status: rec.status === 'ABSENT' ? 'ABSENT' : 'PRESENT',
            remarks: rec.remarks || '',
          });
        }
      }

      const rows: AttendanceEntryState[] = enrollList.map((enr) => {
        const st = typeof enr.studentId === 'object' && enr.studentId ? enr.studentId : null;
        const prev = existingMap.get(String(enr._id));
        return {
          enrollmentId: enr._id,
          studentName: st?.name || 'Student',
          rollNo: st?.rollNo || '—',
          status: prev?.status ?? 'PRESENT',
          remarks: prev?.remarks ?? '',
        };
      });
      setEntries(rows);
    } catch (err: any) {
      setError(err?.message || 'Failed to load attendance sheet.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSummaryAndDefaulters = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = selectedOfferingId ? `?offeringId=${encodeURIComponent(selectedOfferingId)}` : '';
      const [sumRes, defRes] = await Promise.all([
        apiFetch<any>(`/api/attendance/summary${q}`).catch(() => ({ summary: [] })),
        apiFetch<any>(`/api/attendance/defaulters${q}`).catch(() => ({ defaulters: [] })),
      ]);
      const sumList: AttendanceSummaryRow[] = Array.isArray(sumRes)
        ? sumRes
        : sumRes?.summary ?? sumRes?.items ?? [];
      const defList: AttendanceSummaryRow[] = Array.isArray(defRes)
        ? defRes
        : defRes?.defaulters ?? defRes?.items ?? [];
      setSummaryRows(sumList);
      setDefaulters(defList);
    } catch (err: any) {
      setError(err?.message || 'Failed to load attendance summary.');
    } finally {
      setLoading(false);
    }
  }, [selectedOfferingId]);

  const loadSelfSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<any>('/api/attendance/summary');
      const list: AttendanceSummaryRow[] = Array.isArray(res)
        ? res
        : res?.summary ?? res?.items ?? [];
      setSelfSummary(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load attendance summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canStaffRead) {
      void loadOfferings();
    } else if (isSelfOnly) {
      void loadSelfSummary();
    }
  }, [canStaffRead, isSelfOnly, loadOfferings, loadSelfSummary]);

  useEffect(() => {
    if (!canStaffRead) return;
    if (tab === 'sheet' && selectedOfferingId) {
      void loadSheet(selectedOfferingId, selectedDate);
    } else if (tab === 'summary') {
      void loadSummaryAndDefaulters();
    }
  }, [canStaffRead, tab, selectedOfferingId, selectedDate, loadSheet, loadSummaryAndDefaulters]);

  const sheetStats = useMemo(() => {
    const present = entries.filter((e) => e.status === 'PRESENT').length;
    const absent = entries.length - present;
    const pct = entries.length ? ((present / entries.length) * 100).toFixed(1) : '0.0';
    return { total: entries.length, present, absent, pct };
  }, [entries]);

  const setStatus = (enrollmentId: string, status: 'PRESENT' | 'ABSENT') => {
    setEntries((prev) =>
      prev.map((row) => (row.enrollmentId === enrollmentId ? { ...row, status } : row))
    );
  };

  const setRemarks = (enrollmentId: string, remarks: string) => {
    setEntries((prev) =>
      prev.map((row) => (row.enrollmentId === enrollmentId ? { ...row, remarks } : row))
    );
  };

  const markAll = (status: 'PRESENT' | 'ABSENT') => {
    setEntries((prev) => prev.map((row) => ({ ...row, status })));
  };

  const handleSubmitSheet = async () => {
    if (!selectedOfferingId || entries.length === 0) return;
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/attendance/submit', {
        method: 'POST',
        body: JSON.stringify({
          offeringId: selectedOfferingId,
          date: selectedDate,
          entries: entries.map((e) => ({
            enrollmentId: e.enrollmentId,
            status: e.status,
            remarks: e.remarks,
          })),
        }),
      });
      setSuccess(
        `Attendance saved for ${entries.length} student${entries.length === 1 ? '' : 's'} on ${selectedDate}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to submit attendance.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateQr = async () => {
    if (!selectedOfferingId) return;
    setQrGenerating(true);
    setError('');
    try {
      const res = await apiFetch<any>('/api/attendance/qr-session', {
        method: 'POST',
        body: JSON.stringify({
          offeringId: selectedOfferingId,
          date: selectedDate,
          durationMinutes: Number(qrDuration) || 10,
        }),
      });
      const token = res?.token || res?.sessionToken || '';
      const expiresAt = res?.expiresAt || '';
      const dataUrl = await QRCode.toDataURL(token, {
        width: 240,
        margin: 2,
        color: { dark: '#132238', light: '#FAF8F3' },
      });
      const off = offerings.find((o) => o._id === selectedOfferingId);
      setQrSession({
        token,
        expiresAt,
        dataUrl,
        date: selectedDate,
        offeringLabel: off ? getOfferingLabel(off) : selectedOfferingId,
      });
      setQrCopied(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate QR attendance session.');
    } finally {
      setQrGenerating(false);
    }
  };

  const copyToken = async () => {
    if (!qrSession?.token) return;
    try {
      await navigator.clipboard.writeText(qrSession.token);
      setQrCopied(true);
      setTimeout(() => setQrCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleQrCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInToken.trim()) {
      setError('Please enter the session token provided by your instructor.');
      return;
    }
    setCheckingIn(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/attendance/qr-checkin', {
        method: 'POST',
        body: JSON.stringify({ token: checkInToken.trim() }),
      });
      setSuccess('Attendance marked successfully via QR check-in.');
      setCheckInToken('');
      await loadSelfSummary();
    } catch (err: any) {
      setError(err?.message || 'Invalid or expired QR attendance token.');
    } finally {
      setCheckingIn(false);
    }
  };

  // Student / Parent View
  if (isSelfOnly) {
    const totalHeld = selfSummary.reduce((acc, r) => acc + (r.held || 0), 0);
    const totalAttended = selfSummary.reduce((acc, r) => acc + (r.attended || 0), 0);
    const overallPct = totalHeld > 0 ? ((totalAttended / totalHeld) * 100).toFixed(1) : '0.0';
    const defaulterCount = selfSummary.filter(
      (r) => r.held > 0 && (r.percentage ?? (r.attended / r.held) * 100) < threshold
    ).length;

    return (
      <div>
        <PageHeader
          eyebrow={user?.roleCode === 'PARENT' ? 'Guardian Portal' : 'Student Portal'}
          title={t('attendance')}
          subtitle={`Course-wise attendance standing against the institutional threshold of ${threshold}%.`}
          actions={
            <Button variant="secondary" size="sm" onClick={() => void loadSelfSummary()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t('refresh')}
            </Button>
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
          <StatCard label="Overall Attendance" value={`${overallPct}%`} hint={`Threshold: ${threshold}%`} />
          <StatCard
            label="Classes Attended"
            value={`${totalAttended} / ${totalHeld}`}
            hint="Cumulative across courses"
          />
          <StatCard
            label="Shortage Alerts"
            value={defaulterCount}
            hint={defaulterCount > 0 ? 'Below minimum requirement' : 'All courses in good standing'}
          />
        </div>

        {user?.roleCode === 'STUDENT' && (
          <Card className="mb-6 p-5">
            <div className="mb-3 flex items-center gap-2">
              <QrCode className="h-4 w-4 text-brass" />
              <h2 className="font-serif text-xl font-semibold text-navy">QR Attendance Check-In</h2>
            </div>
            <p className="mb-4 text-xs text-muted">
              Enter the live session token displayed by your faculty member to record your presence for today’s lecture.
            </p>
            <form onSubmit={handleQrCheckIn} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Field label="Session Token" htmlFor="qr-checkin-token" required>
                  <input
                    id="qr-checkin-token"
                    type="text"
                    value={checkInToken}
                    onChange={(e) => setCheckInToken(e.target.value)}
                    placeholder="Paste live attendance token..."
                    className={`${inputClass} font-mono`}
                  />
                </Field>
              </div>
              <Button type="submit" disabled={checkingIn}>
                <Send className="h-4 w-4" />
                {checkingIn ? 'Submitting...' : 'Mark Present'}
              </Button>
            </form>
          </Card>
        )}

        {loading ? (
          <Card className="p-8 text-center text-sm text-muted">{t('loading')}</Card>
        ) : selfSummary.length === 0 ? (
          <EmptyState
            title="No attendance records yet"
            description="Once faculty record attendance for your enrolled courses, your course-wise standing will appear here."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {selfSummary.map((row, idx) => {
              const pct =
                typeof row.percentage === 'number'
                  ? row.percentage
                  : row.held > 0
                  ? (row.attended / row.held) * 100
                  : 0;
              const isDef = row.isDefaulter ?? (row.held > 0 && pct < threshold);
              return (
                <Card key={row.offeringId || idx} className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-brass">
                        {row.courseCode || 'COURSE'}
                        {row.section ? ` · Sec ${row.section}` : ''}
                      </p>
                      <h3 className="mt-0.5 font-serif text-lg font-semibold text-navy">
                        {row.courseTitle || 'Enrolled Course'}
                      </h3>
                    </div>
                    {isDef ? (
                      <Badge tone="oxblood">
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        {t('defaulter')}
                      </Badge>
                    ) : (
                      <Badge tone="forest">Good Standing</Badge>
                    )}
                  </div>

                  <div className="mt-4 flex items-end justify-between border-t border-hairline pt-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-muted">Attended / Held</p>
                      <p className="text-sm font-semibold text-ink tabular-nums">
                        {row.attended} / {row.held}
                      </p>
                    </div>
                    <p
                      className={`font-serif text-3xl font-semibold tabular-nums ${
                        isDef ? 'text-oxblood' : 'text-navy'
                      }`}
                    >
                      {pct.toFixed(1)}%
                    </p>
                  </div>
                  <div className="mt-3 h-1.5 w-full bg-stone">
                    <div
                      className={`h-full transition-all ${isDef ? 'bg-oxblood' : 'bg-forest'}`}
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Staff View
  return (
    <div>
      <PageHeader
        eyebrow="Academic Operations"
        title={t('attendance')}
        subtitle={`Record daily attendance sheets, issue live QR sessions, and monitor defaulters below ${threshold}%.`}
        actions={
          canWrite && (
            <Button
              variant="secondary"
              disabled={!selectedOfferingId}
              onClick={() => {
                setQrSession(null);
                setQrModalOpen(true);
              }}
            >
              <QrCode className="h-4 w-4" />
              Generate QR Session
            </Button>
          )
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

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-hairline">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('sheet')}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === 'sheet'
                ? 'border-navy text-navy'
                : 'border-transparent text-muted hover:text-navy'
            }`}
          >
            Daily Attendance Sheet
          </button>
          <button
            type="button"
            onClick={() => setTab('summary')}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === 'summary'
                ? 'border-navy text-navy'
                : 'border-transparent text-muted hover:text-navy'
            }`}
          >
            Summary & Defaulters
          </button>
        </div>
      </div>

      {/* Offering & Date Controls */}
      <Card className="mb-6 p-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <Field label="Course Offering" htmlFor="att-offering">
              <select
                id="att-offering"
                value={selectedOfferingId}
                onChange={(e) => setSelectedOfferingId(e.target.value)}
                className={inputClass}
              >
                <option value="">Select an offering...</option>
                {offerings.map((o) => (
                  <option key={o._id} value={o._id}>
                    {getOfferingLabel(o)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {tab === 'sheet' && (
            <Field label="Session Date" htmlFor="att-date">
              <input
                id="att-date"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className={inputClass}
              />
            </Field>
          )}
        </div>
      </Card>

      {tab === 'sheet' ? (
        !selectedOfferingId ? (
          <EmptyState
            title="Select a course offering"
            description="Choose an active course offering above to load its enrolled roster and record attendance."
          />
        ) : loading ? (
          <Card className="p-8 text-center text-sm text-muted">{t('loading')}</Card>
        ) : entries.length === 0 ? (
          <EmptyState
            title="No enrolled students"
            description="Enroll students into this course offering before marking attendance."
          />
        ) : (
          <>
            <div className="mb-4 grid gap-4 sm:grid-cols-4">
              <StatCard label="Enrolled Roster" value={sheetStats.total} />
              <StatCard label="Present" value={sheetStats.present} />
              <StatCard label="Absent" value={sheetStats.absent} />
              <StatCard label="Session Rate" value={`${sheetStats.pct}%`} />
            </div>

            {canWrite && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => markAll('PRESENT')}>
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark All Present
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => markAll('ABSENT')}>
                    Mark All Absent
                  </Button>
                </div>
                <Button onClick={() => void handleSubmitSheet()} disabled={submitting}>
                  <CalendarCheck2 className="h-4 w-4" />
                  {submitting ? 'Saving...' : 'Submit Attendance'}
                </Button>
              </div>
            )}

            <TableWrap>
              <thead>
                <tr>
                  <Th>Roll No.</Th>
                  <Th>Student Name</Th>
                  <Th>Status</Th>
                  <Th>Remarks</Th>
                </tr>
              </thead>
              <tbody>
                {entries.map((row) => (
                  <tr key={row.enrollmentId} className="hover:bg-paper/60">
                    <Td className="font-mono text-xs text-muted">{row.rollNo}</Td>
                    <Td className="font-medium text-navy">{row.studentName}</Td>
                    <Td>
                      {canWrite ? (
                        <div className="inline-flex border border-hairline">
                          <button
                            type="button"
                            onClick={() => setStatus(row.enrollmentId, 'PRESENT')}
                            className={`px-3 py-1 text-xs font-medium transition-colors ${
                              row.status === 'PRESENT'
                                ? 'bg-forest text-white'
                                : 'bg-white text-muted hover:bg-stone'
                            }`}
                          >
                            {t('present')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatus(row.enrollmentId, 'ABSENT')}
                            className={`border-l border-hairline px-3 py-1 text-xs font-medium transition-colors ${
                              row.status === 'ABSENT'
                                ? 'bg-oxblood text-white'
                                : 'bg-white text-muted hover:bg-stone'
                            }`}
                          >
                            {t('absent')}
                          </button>
                        </div>
                      ) : (
                        <Badge tone={row.status === 'PRESENT' ? 'forest' : 'oxblood'}>
                          {row.status}
                        </Badge>
                      )}
                    </Td>
                    <Td>
                      {canWrite ? (
                        <input
                          type="text"
                          value={row.remarks}
                          onChange={(e) => setRemarks(row.enrollmentId, e.target.value)}
                          placeholder="Optional note..."
                          className="w-full max-w-xs border border-hairline bg-white px-2.5 py-1 text-xs focus:border-navy focus:outline-none"
                        />
                      ) : (
                        <span className="text-xs text-muted">{row.remarks || '—'}</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </>
        )
      ) : (
        <div className="space-y-6">
          {/* Defaulters Section */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-semibold text-navy">
                  Attendance Defaulters (&lt; {threshold}%)
                </h2>
                <p className="text-xs text-muted">
                  Students currently falling below the mandatory attendance threshold.
                </p>
              </div>
              <Badge tone={defaulters.length > 0 ? 'oxblood' : 'forest'}>
                {defaulters.length} flagged
              </Badge>
            </div>
            {loading ? (
              <Card className="p-6 text-center text-sm text-muted">{t('loading')}</Card>
            ) : defaulters.length === 0 ? (
              <EmptyState
                title="No defaulters found"
                description="All students meet the current attendance threshold for the selected scope."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Roll No.</Th>
                    <Th>Student</Th>
                    <Th>Course</Th>
                    <Th className="text-right">Attended / Held</Th>
                    <Th className="text-right">Percentage</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {defaulters.map((d, i) => {
                    const pct =
                      typeof d.percentage === 'number'
                        ? d.percentage
                        : d.held > 0
                        ? (d.attended / d.held) * 100
                        : 0;
                    return (
                      <tr key={`${d.studentId || i}-${d.offeringId || i}`}>
                        <Td className="font-mono text-xs text-muted">{d.rollNo || '—'}</Td>
                        <Td className="font-medium text-navy">{d.studentName || 'Student'}</Td>
                        <Td>
                          <span className="text-xs font-medium text-brass">
                            {d.courseCode || 'COURSE'}
                          </span>
                          {d.courseTitle ? (
                            <span className="ml-1.5 text-xs text-muted">{d.courseTitle}</span>
                          ) : null}
                        </Td>
                        <Td className="text-right tabular-nums">
                          {d.attended} / {d.held}
                        </Td>
                        <Td className="text-right font-semibold text-oxblood tabular-nums">
                          {pct.toFixed(1)}%
                        </Td>
                        <Td>
                          <Badge tone="oxblood">{t('defaulter')}</Badge>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            )}
          </div>

          {/* Summary Section */}
          <div>
            <h2 className="mb-3 font-serif text-xl font-semibold text-navy">
              Attendance Summary
            </h2>
            {loading ? (
              <Card className="p-6 text-center text-sm text-muted">{t('loading')}</Card>
            ) : summaryRows.length === 0 ? (
              <EmptyState
                title="No attendance summary available"
                description="Submit at least one attendance sheet to generate aggregate reports."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Course</Th>
                    <Th>Student</Th>
                    <Th className="text-right">Attended</Th>
                    <Th className="text-right">Held</Th>
                    <Th className="text-right">Percentage</Th>
                    <Th>Standing</Th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map((row, idx) => {
                    const pct =
                      typeof row.percentage === 'number'
                        ? row.percentage
                        : row.held > 0
                        ? (row.attended / row.held) * 100
                        : 0;
                    const isDef = row.isDefaulter ?? (row.held > 0 && pct < threshold);
                    return (
                      <tr key={idx}>
                        <Td>
                          <p className="text-xs font-semibold text-navy">
                            {row.courseCode || 'COURSE'}
                          </p>
                          <p className="text-xs text-muted">{row.courseTitle || ''}</p>
                        </Td>
                        <Td>
                          <p className="font-medium text-ink">{row.studentName || 'All Students'}</p>
                          {row.rollNo && (
                            <p className="font-mono text-[11px] text-muted">{row.rollNo}</p>
                          )}
                        </Td>
                        <Td className="text-right tabular-nums">{row.attended}</Td>
                        <Td className="text-right tabular-nums">{row.held}</Td>
                        <Td className="text-right font-semibold tabular-nums">{pct.toFixed(1)}%</Td>
                        <Td>
                          <Badge tone={isDef ? 'oxblood' : 'forest'}>
                            {isDef ? t('defaulter') : 'Good Standing'}
                          </Badge>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            )}
          </div>
        </div>
      )}

      {/* QR Session Modal */}
      <Modal
        open={qrModalOpen}
        title="Generate QR Attendance Session"
        onClose={() => setQrModalOpen(false)}
      >
        <div className="space-y-4">
          {!qrSession ? (
            <>
              <p className="text-sm text-muted">
                Issue a time-limited QR code for the selected offering on{' '}
                <strong className="text-navy">{selectedDate}</strong>. Enrolled students may scan or enter the token to check in.
              </p>
              <Field label="Session Validity (Minutes)" htmlFor="qr-duration">
                <input
                  id="qr-duration"
                  type="number"
                  min={1}
                  max={120}
                  value={qrDuration}
                  onChange={(e) => setQrDuration(Number(e.target.value))}
                  className={inputClass}
                />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setQrModalOpen(false)}>
                  {t('cancel')}
                </Button>
                <Button onClick={() => void handleGenerateQr()} disabled={qrGenerating}>
                  <QrCode className="h-4 w-4" />
                  {qrGenerating ? 'Generating...' : 'Create Live Session'}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brass">
                Live Attendance Token
              </p>
              <p className="mt-1 text-sm font-medium text-navy">{qrSession.offeringLabel}</p>
              <div className="my-4 border border-hairline bg-paper p-3">
                <img
                  src={qrSession.dataUrl}
                  alt="Attendance QR Code"
                  className="h-56 w-56 object-contain"
                />
              </div>
              <div className="w-full space-y-2 text-left">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                  Copyable Token
                </p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={qrSession.token}
                    className={`${inputClass} font-mono text-xs`}
                  />
                  <Button variant="secondary" size="sm" onClick={() => void copyToken()}>
                    {qrCopied ? <Check className="h-4 w-4 text-forest" /> : <Copy className="h-4 w-4" />}
                    {qrCopied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                {qrSession.expiresAt && (
                  <p className="text-xs text-muted">
                    Expires at:{' '}
                    <span className="font-medium text-navy tabular-nums">
                      {new Date(qrSession.expiresAt).toLocaleString()}
                    </span>
                  </p>
                )}
              </div>
              <div className="mt-5 flex w-full justify-end">
                <Button variant="secondary" onClick={() => setQrModalOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
