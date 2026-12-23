import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Globe, Lock } from 'lucide-react';
import { ROLE_TEMPLATES, type RoleCode } from '@cas-erp/shared';
import { ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Button, Field, inputClass } from '../components/UI';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, needsSetup, institution, login } = useAuth();
  const { t, lang, toggleLang } = useI18n();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (needsSetup) navigate('/setup', { replace: true });
    else if (user) navigate('/app', { replace: true });
  }, [needsSetup, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!roleCode) {
      setError('Please select your user role.');
      return;
    }
    setBusy(true);
    try {
      await login(email.trim(), password, roleCode);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to sign in. Please verify your credentials.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-12">
      {/* Left Heritage Editorial Column */}
      <div className="flex flex-col justify-between border-b border-hairline bg-navy px-8 py-10 text-paper lg:col-span-5 lg:border-b-0 lg:border-r lg:px-12 lg:py-14">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-xs text-paper/75 hover:text-paper">
            <ArrowLeft className="h-3.5 w-3.5" />
            {t('portal')}
          </Link>
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 border border-paper/25 px-2.5 py-1 text-xs text-paper/90 hover:bg-paper/10"
          >
            <Globe className="h-3.5 w-3.5" />
            {t('languageToggle')}
          </button>
        </div>

        <div className="my-12">
          <div className="mb-6 flex h-14 w-14 items-center justify-center border border-brass font-serif text-2xl font-semibold tracking-wider text-paper">
            {institution?.shortName || 'CAS'}
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brass">
            {institution?.university || 'Dr. A.P.J. Abdul Kalam Technical University'}
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight text-paper">
            {institution?.name || 'Centre for Advanced Studies'}
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-paper/75">
            Unified academic, admissions, attendance, examination, finance ledger, and signed
            credential governance for {institution?.city || 'Lucknow'}.
          </p>
        </div>

        <div className="border-t border-paper/15 pt-4 text-xs text-paper/60">
          Academic Session {institution?.academicYear || '—'} · Protected by role-based access control
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex items-center justify-center px-6 py-12 lg:col-span-7">
        <div className="w-full max-w-md border border-hairline bg-white p-8 sm:p-10">
          <div className="mb-6 border-b border-hairline pb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brass">
              Institutional Access
            </p>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-navy">{t('loginTitle')}</h2>
            <p className="mt-1 text-sm text-muted">{t('loginSubtitle')}</p>
          </div>

          {error && (
            <div className="mb-5">
              <Alert tone="error">{error}</Alert>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label={t('email')} htmlFor="login-email" required>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className={inputClass}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label={t('password')} htmlFor="login-password" required>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                className={inputClass}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Field label="User Role" htmlFor="login-role" required>
              <select
                id="login-role"
                className={inputClass}
                required
                value={roleCode}
                onChange={(e) => setRoleCode(e.target.value as RoleCode | '')}
              >
                <option value="">Please Select User Role</option>
                {ROLE_TEMPLATES.map((role) => (
                  <option key={role.code} value={role.code}>
                    {lang === 'hi' ? role.labelHi : role.labelEn}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="submit" disabled={busy} className="mt-2 w-full">
              <Lock className="h-4 w-4" />
              {busy ? 'Signing in...' : t('signIn')}
            </Button>
          </form>

          <p className="mt-6 text-center text-xs text-muted">
            Accounts are provisioned exclusively by institutional administrators.
          </p>
        </div>
      </div>
    </div>
  );
};
