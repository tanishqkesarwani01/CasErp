import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Button, Card, Field, inputClass, PageHeader } from '../components/UI';

export const SettingsPage: React.FC = () => {
  const { institution, refreshStatus, hasPermission } = useAuth();
  const { t } = useI18n();
  const canManage = hasPermission('settings:manage');

  const [form, setForm] = useState({
    name: '',
    shortName: '',
    university: '',
    city: '',
    academicYear: '',
    attendanceThreshold: '75',
    sessionIdleMinutes: '15',
    address: '',
    contactEmail: '',
    contactPhone: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (institution) {
      setForm({
        name: institution.name || '',
        shortName: institution.shortName || '',
        university: institution.university || '',
        city: institution.city || '',
        academicYear: institution.academicYear || '',
        attendanceThreshold: String(institution.attendanceThreshold ?? 75),
        sessionIdleMinutes: String(institution.sessionIdleMinutes ?? 15),
        address: institution.address || '',
        contactEmail: institution.contactEmail || '',
        contactPhone: institution.contactPhone || '',
      });
    }
  }, [institution]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          attendanceThreshold: Number(form.attendanceThreshold),
          sessionIdleMinutes: Number(form.sessionIdleMinutes),
        }),
      });
      await refreshStatus();
      setSuccess('Institution settings saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save institution settings.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('governance')}
        title={t('settings')}
        subtitle="Configure institutional identity, academic session, attendance compliance threshold, and session timeout."
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      <Card className="max-w-3xl p-6">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Institution Name" htmlFor="set-name" required>
              <input
                id="set-name"
                className={inputClass}
                disabled={!canManage}
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Short Name / Monogram" htmlFor="set-short" required>
              <input
                id="set-short"
                className={inputClass}
                disabled={!canManage}
                required
                value={form.shortName}
                onChange={(e) => setForm({ ...form, shortName: e.target.value })}
              />
            </Field>
            <Field label="Affiliating University" htmlFor="set-univ" required>
              <input
                id="set-univ"
                className={inputClass}
                disabled={!canManage}
                required
                value={form.university}
                onChange={(e) => setForm({ ...form, university: e.target.value })}
              />
            </Field>
            <Field label="City" htmlFor="set-city" required>
              <input
                id="set-city"
                className={inputClass}
                disabled={!canManage}
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </Field>
            <Field label="Active Academic Year" htmlFor="set-ay" required>
              <input
                id="set-ay"
                className={inputClass}
                disabled={!canManage}
                required
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Attendance Threshold (%)" htmlFor="set-att" required>
                <input
                  id="set-att"
                  type="number"
                  min={1}
                  max={100}
                  className={inputClass}
                  disabled={!canManage}
                  required
                  value={form.attendanceThreshold}
                  onChange={(e) => setForm({ ...form, attendanceThreshold: e.target.value })}
                />
              </Field>
              <Field label="Idle Timeout (min)" htmlFor="set-idle" required>
                <input
                  id="set-idle"
                  type="number"
                  min={5}
                  max={120}
                  className={inputClass}
                  disabled={!canManage}
                  required
                  value={form.sessionIdleMinutes}
                  onChange={(e) => setForm({ ...form, sessionIdleMinutes: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Contact Email" htmlFor="set-email">
              <input
                id="set-email"
                type="email"
                className={inputClass}
                disabled={!canManage}
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              />
            </Field>
            <Field label="Contact Phone" htmlFor="set-phone">
              <input
                id="set-phone"
                className={inputClass}
                disabled={!canManage}
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Campus Address" htmlFor="set-addr">
            <textarea
              id="set-addr"
              rows={2}
              className={inputClass}
              disabled={!canManage}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </Field>

          {canManage && (
            <div className="flex justify-end border-t border-hairline pt-4">
              <Button type="submit" disabled={busy}>
                <Save className="h-4 w-4" />
                {busy ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          )}
        </form>
      </Card>
    </div>
  );
};
