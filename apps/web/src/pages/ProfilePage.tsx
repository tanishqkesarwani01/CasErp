import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { ROLE_MAP } from '@cas-erp/shared';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Badge, Button, Card, Field, inputClass, PageHeader } from '../components/UI';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  const { lang, t } = useI18n();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setSuccess('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to change password.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;
  const roleMeta = ROLE_MAP[user.roleCode];

  return (
    <div>
      <PageHeader
        eyebrow={t('overview')}
        title={t('profile')}
        subtitle="Account identity, assigned role permissions, and password security."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 border-b border-hairline pb-2 font-serif text-2xl font-semibold text-navy">
            Account Summary
          </h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-[11px] uppercase tracking-[0.08em] text-muted">{t('fullName')}</dt>
              <dd className="font-medium text-navy">{user.name}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.08em] text-muted">{t('email')}</dt>
              <dd className="text-ink">{user.email}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.08em] text-muted">Role</dt>
              <dd className="mt-1">
                <Badge tone="navy">
                  {lang === 'hi' ? roleMeta?.labelHi : roleMeta?.labelEn || user.roleCode}
                </Badge>
              </dd>
            </div>
            {user.phone && (
              <div>
                <dt className="text-[11px] uppercase tracking-[0.08em] text-muted">{t('phone')}</dt>
                <dd className="text-ink">{user.phone}</dd>
              </div>
            )}
            {user.rollNo && (
              <div>
                <dt className="text-[11px] uppercase tracking-[0.08em] text-muted">Roll Number</dt>
                <dd className="font-mono text-navy">{user.rollNo}</dd>
              </div>
            )}
            {user.employeeId && (
              <div>
                <dt className="text-[11px] uppercase tracking-[0.08em] text-muted">Employee ID</dt>
                <dd className="font-mono text-navy">{user.employeeId}</dd>
              </div>
            )}
          </dl>
        </Card>

        <Card className="p-6">
          <h2 className="mb-4 border-b border-hairline pb-2 font-serif text-2xl font-semibold text-navy">
            Change Password
          </h2>
          {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
          {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

          <form onSubmit={handleChangePassword} className="space-y-4">
            <Field label="Current Password" htmlFor="cp-cur" required>
              <input
                id="cp-cur"
                type="password"
                className={inputClass}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </Field>
            <Field label="New Password" htmlFor="cp-new" required hint="Minimum 8 characters">
              <input
                id="cp-new"
                type="password"
                minLength={8}
                className={inputClass}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </Field>
            <Field label="Confirm New Password" htmlFor="cp-conf" required>
              <input
                id="cp-conf"
                type="password"
                minLength={8}
                className={inputClass}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={busy}>
              <KeyRound className="h-4 w-4" />
              {busy ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
