import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Globe, Landmark, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiError } from '../api';
import { useAuth, type AuthUser } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Button, Card, Field, inputClass } from '../components/UI';

export const SetupWizardPage: React.FC = () => {
  const navigate = useNavigate();
  const { completeSetup } = useAuth();
  const { t, toggleLang } = useI18n();

  const [form, setForm] = useState({
    institutionName: 'Centre for Advanced Studies',
    shortName: 'CAS',
    university: 'Dr. A.P.J. Abdul Kalam Technical University',
    city: 'Lucknow',
    academicYear: '2026-27',
    attendanceThreshold: '75',
    sessionIdleMinutes: '15',
    adminName: '',
    adminEmail: '',
    adminPhone: '',
    adminPassword: '',
    confirmPassword: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.adminPassword !== form.confirmPassword) {
      setError('Administrator passwords do not match.');
      return;
    }
    if (form.adminPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/api/auth/setup', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          institutionName: form.institutionName,
          shortName: form.shortName,
          university: form.university,
          city: form.city,
          academicYear: form.academicYear,
          attendanceThreshold: Number(form.attendanceThreshold),
          sessionIdleMinutes: Number(form.sessionIdleMinutes),
          adminName: form.adminName,
          adminEmail: form.adminEmail,
          adminPhone: form.adminPhone,
          adminPassword: form.adminPassword,
        }),
      });
      await completeSetup(res.accessToken, res.user);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Setup failed. Please review your entries.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between border-b border-hairline pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center border border-brass bg-navy font-serif text-base font-semibold text-paper">
              CAS
            </div>
            <div>
              <p className="font-serif text-xl font-semibold text-navy">{t('setupTitle')}</p>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted">
                Centre for Advanced Studies · AKTU, Lucknow
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 border border-hairline bg-white px-3 py-1.5 text-xs text-navy hover:bg-stone"
            >
              <Globe className="h-3.5 w-3.5" />
              {t('languageToggle')}
            </button>
            <Link to="/" className="text-xs text-muted hover:text-navy">
              ← Public Portal
            </Link>
          </div>
        </div>

        <Card className="p-8">
          <p className="mb-6 text-sm leading-relaxed text-muted">{t('setupSubtitle')}</p>
          {error && (
            <div className="mb-6">
              <Alert tone="error">{error}</Alert>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-8">
            <section>
              <div className="mb-4 flex items-center gap-2 border-b border-hairline pb-2">
                <Landmark className="h-4 w-4 text-brass" />
                <h2 className="font-serif text-xl font-semibold text-navy">Institution Profile</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Institution Name" htmlFor="setup-inst-name" required>
                  <input
                    id="setup-inst-name"
                    className={inputClass}
                    required
                    value={form.institutionName}
                    onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                  />
                </Field>
                <Field label="Short Name / Monogram" htmlFor="setup-short-name" required>
                  <input
                    id="setup-short-name"
                    className={inputClass}
                    required
                    value={form.shortName}
                    onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                  />
                </Field>
                <Field label="Affiliating University" htmlFor="setup-univ" required>
                  <input
                    id="setup-univ"
                    className={inputClass}
                    required
                    value={form.university}
                    onChange={(e) => setForm({ ...form, university: e.target.value })}
                  />
                </Field>
                <Field label="City" htmlFor="setup-city" required>
                  <input
                    id="setup-city"
                    className={inputClass}
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                  />
                </Field>
                <Field label="Academic Year" htmlFor="setup-ay" required>
                  <input
                    id="setup-ay"
                    className={inputClass}
                    required
                    value={form.academicYear}
                    onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Attendance Threshold (%)" htmlFor="setup-att" required>
                    <input
                      id="setup-att"
                      type="number"
                      min={1}
                      max={100}
                      className={inputClass}
                      required
                      value={form.attendanceThreshold}
                      onChange={(e) => setForm({ ...form, attendanceThreshold: e.target.value })}
                    />
                  </Field>
                  <Field label="Idle Timeout (min)" htmlFor="setup-idle" required>
                    <input
                      id="setup-idle"
                      type="number"
                      min={5}
                      max={120}
                      className={inputClass}
                      required
                      value={form.sessionIdleMinutes}
                      onChange={(e) => setForm({ ...form, sessionIdleMinutes: e.target.value })}
                    />
                  </Field>
                </div>
              </div>
            </section>

            <section>
              <div className="mb-4 flex items-center gap-2 border-b border-hairline pb-2">
                <ShieldCheck className="h-4 w-4 text-brass" />
                <h2 className="font-serif text-xl font-semibold text-navy">
                  First Super Admin Account
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('fullName')} htmlFor="setup-admin-name" required>
                  <input
                    id="setup-admin-name"
                    className={inputClass}
                    required
                    value={form.adminName}
                    onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                  />
                </Field>
                <Field label={t('email')} htmlFor="setup-admin-email" required>
                  <input
                    id="setup-admin-email"
                    type="email"
                    className={inputClass}
                    required
                    value={form.adminEmail}
                    onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                  />
                </Field>
                <Field label={t('phone')} htmlFor="setup-admin-phone">
                  <input
                    id="setup-admin-phone"
                    className={inputClass}
                    value={form.adminPhone}
                    onChange={(e) => setForm({ ...form, adminPhone: e.target.value })}
                  />
                </Field>
                <div className="hidden sm:block" />
                <Field label={t('password')} htmlFor="setup-admin-pw" required hint="Minimum 8 characters">
                  <input
                    id="setup-admin-pw"
                    type="password"
                    minLength={8}
                    className={inputClass}
                    required
                    value={form.adminPassword}
                    onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                  />
                </Field>
                <Field label="Confirm Password" htmlFor="setup-admin-pw2" required>
                  <input
                    id="setup-admin-pw2"
                    type="password"
                    minLength={8}
                    className={inputClass}
                    required
                    value={form.confirmPassword}
                    onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  />
                </Field>
              </div>
            </section>

            <div className="flex items-center justify-end gap-3 border-t border-hairline pt-5">
              <Button type="submit" disabled={busy}>
                {busy ? 'Initializing CAS ERP...' : 'Initialize Institution & Enter ERP'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
};
