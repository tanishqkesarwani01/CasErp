import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Printer, RefreshCw, Trash2 } from 'lucide-react';
import { DAYS_OF_WEEK } from '@cas-erp/shared';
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
} from '../components/UI';

interface SlotItem {
  _id: string;
  dayOfWeek: (typeof DAYS_OF_WEEK)[number];
  startTime: string;
  endTime: string;
  section: string;
  semesterNumber: number;
  offeringId?: {
    _id: string;
    section?: string;
    courseId?: { code?: string; title?: string };
  } | null;
  roomId?: { _id: string; code?: string; name?: string } | null;
  facultyId?: { _id: string; name?: string } | null;
  programId?: { _id: string; code?: string; name?: string } | null;
  semesterId?: { _id: string; code?: string; label?: string } | null;
}

export const TimetablePage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { t } = useI18n();
  const canWrite = hasPermission('timetable:write');

  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [offerings, setOfferings] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [semesters, setSemesters] = useState<any[]>([]);

  const [semesterFilter, setSemesterFilter] = useState('');
  const [roomFilter, setRoomFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    offeringId: '',
    roomId: '',
    dayOfWeek: 'MON' as (typeof DAYS_OF_WEEK)[number],
    startTime: '09:00',
    endTime: '10:00',
  });
  const [busy, setBusy] = useState(false);
  const [conflictError, setConflictError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (semesterFilter) qs.set('semesterId', semesterFilter);
      if (roomFilter) qs.set('roomId', roomFilter);

      const [sl, off, rm, sem] = await Promise.all([
        apiFetch<any>(`/api/timetable/slots?${qs.toString()}`),
        apiFetch<any>('/api/academic/offerings').catch(() => []),
        apiFetch<any>('/api/academic/rooms').catch(() => []),
        apiFetch<any>('/api/academic/semesters').catch(() => []),
      ]);
      setSlots(Array.isArray(sl) ? sl : sl.slots || []);
      setOfferings(Array.isArray(off) ? off : off.offerings || []);
      setRooms(Array.isArray(rm) ? rm : rm.rooms || []);
      setSemesters(Array.isArray(sem) ? sem : sem.semesters || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load timetable.');
    } finally {
      setLoading(false);
    }
  }, [semesterFilter, roomFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setConflictError('');
    try {
      await apiFetch('/api/timetable/slots', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSuccess('Timetable slot scheduled.');
      setModalOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        setConflictError(
          err.status === 409
            ? `Schedule Conflict Detected: ${err.message}`
            : err.message
        );
      } else {
        setConflictError('Failed to create timetable slot.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (slot: SlotItem) => {
    if (!window.confirm('Remove this timetable slot?')) return;
    setError('');
    try {
      await apiFetch(`/api/timetable/slots/${slot._id}`, { method: 'DELETE' });
      setSuccess('Slot removed.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to remove slot.');
    }
  };

  const sortedByDay = (day: (typeof DAYS_OF_WEEK)[number]) =>
    slots
      .filter((s) => s.dayOfWeek === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <div>
      <PageHeader
        eyebrow={t('academicOps')}
        title={t('timetable')}
        subtitle="Weekly Monday–Saturday class schedule with automatic room, faculty, and batch conflict protection."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t('refresh')}
            </Button>
            {canWrite && (
              <Button
                size="sm"
                onClick={() => {
                  setConflictError('');
                  setForm({
                    offeringId: offerings[0]?._id || '',
                    roomId: rooms[0]?._id || '',
                    dayOfWeek: 'MON',
                    startTime: '09:00',
                    endTime: '10:00',
                  });
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Slot
              </Button>
            )}
          </>
        }
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      {/* Filters */}
      <div className="mb-5 grid gap-3 border border-hairline bg-white p-4 sm:grid-cols-3 no-print">
        <select
          className={inputClass}
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value)}
        >
          <option value="">All Semesters</option>
          {semesters.map((s) => (
            <option key={s._id} value={s._id}>
              {s.code} — {s.label}
            </option>
          ))}
        </select>
        <select
          className={inputClass}
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
        >
          <option value="">All Rooms</option>
          {rooms.map((r) => (
            <option key={r._id} value={r._id}>
              {r.code} — {r.name}
            </option>
          ))}
        </select>
        <div className="flex items-center justify-end text-xs text-muted">
          {slots.length} scheduled slot(s)
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : slots.length === 0 ? (
        <EmptyState
          title="No timetable slots scheduled"
          description="Add course offerings and rooms in Academic Setup, then build your conflict-free weekly timetable here."
          action={
            canWrite ? (
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add First Slot
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DAYS_OF_WEEK.map((day) => {
            const daySlots = sortedByDay(day);
            return (
              <div key={day} className="border border-hairline bg-white">
                <div className="flex items-center justify-between border-b border-hairline bg-stone px-4 py-2.5">
                  <h2 className="font-serif text-lg font-semibold text-navy">{day}</h2>
                  <span className="text-[11px] text-muted">{daySlots.length} class(es)</span>
                </div>
                <div className="divide-y divide-hairline">
                  {daySlots.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-muted">No classes scheduled</p>
                  ) : (
                    daySlots.map((slot) => (
                      <div key={slot._id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-semibold text-brass tabular-nums">
                              {slot.startTime} – {slot.endTime}
                            </p>
                            <p className="mt-1 text-sm font-medium text-navy">
                              {slot.offeringId?.courseId?.code}{' '}
                              {slot.offeringId?.courseId?.title && `— ${slot.offeringId.courseId.title}`}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {slot.facultyId?.name || 'TBA'} · Room {slot.roomId?.code || 'TBA'}
                            </p>
                          </div>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(slot)}
                              className="p-1 text-muted hover:text-oxblood no-print"
                              title="Remove slot"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {slot.programId?.code && <Badge tone="navy">{slot.programId.code}</Badge>}
                          <Badge tone="stone">Sem {slot.semesterNumber} · Sec {slot.section}</Badge>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title="Add Timetable Slot" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {conflictError && <Alert tone="error">{conflictError}</Alert>}
          <Field label="Course Offering" htmlFor="tt-off" required>
            <select
              id="tt-off"
              className={inputClass}
              required
              value={form.offeringId}
              onChange={(e) => setForm({ ...form, offeringId: e.target.value })}
            >
              <option value="">Select offering</option>
              {offerings.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.courseId?.code} — {o.courseId?.title} (Sec {o.section})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Room" htmlFor="tt-room" required>
            <select
              id="tt-room"
              className={inputClass}
              required
              value={form.roomId}
              onChange={(e) => setForm({ ...form, roomId: e.target.value })}
            >
              <option value="">Select room</option>
              {rooms.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.code} — {r.name} (cap {r.capacity})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Day" htmlFor="tt-day" required>
              <select
                id="tt-day"
                className={inputClass}
                value={form.dayOfWeek}
                onChange={(e) =>
                  setForm({ ...form, dayOfWeek: e.target.value as (typeof DAYS_OF_WEEK)[number] })
                }
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Start" htmlFor="tt-start" required>
              <input
                id="tt-start"
                type="time"
                className={inputClass}
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              />
            </Field>
            <Field label="End" htmlFor="tt-end" required>
              <input
                id="tt-end"
                type="time"
                className={inputClass}
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Checking Conflicts...' : 'Schedule Slot'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
