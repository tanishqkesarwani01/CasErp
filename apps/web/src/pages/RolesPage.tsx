import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import { PERMISSIONS, ROLE_TEMPLATES, type Permission, type RoleCode } from '@cas-erp/shared';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Badge, Button, PageHeader } from '../components/UI';

interface RoleRecord {
  code: RoleCode;
  labelEn: string;
  labelHi: string;
  description: string;
  permissions: Permission[];
}

export const RolesPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { lang, t } = useI18n();
  const canManage = hasPermission('roles:manage');

  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [selectedCode, setSelectedCode] = useState<RoleCode>('DIRECTOR');
  const [draftPerms, setDraftPerms] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ roles: RoleRecord[] } | RoleRecord[]>('/api/admin/roles');
      const list = Array.isArray(res) ? res : res.roles || [];
      const finalList =
        list.length > 0
          ? list
          : ROLE_TEMPLATES.map((rt) => ({
              code: rt.code,
              labelEn: rt.labelEn,
              labelHi: rt.labelHi,
              description: rt.description,
              permissions: [...rt.permissions],
            }));
      setRoles(finalList);
      const active = finalList.find((r) => r.code === selectedCode) || finalList[0];
      if (active) {
        setSelectedCode(active.code);
        setDraftPerms([...active.permissions]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roles matrix.');
    } finally {
      setLoading(false);
    }
  }, [selectedCode]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectRole = (role: RoleRecord) => {
    setSelectedCode(role.code);
    setDraftPerms([...role.permissions]);
    setSuccess('');
    setError('');
  };

  const togglePerm = (perm: Permission) => {
    if (!canManage || selectedCode === 'SUPER_ADMIN') return;
    setDraftPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSave = async () => {
    if (!canManage || selectedCode === 'SUPER_ADMIN') return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/admin/roles/${selectedCode}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions: draftPerms }),
      });
      setRoles((prev) =>
        prev.map((r) => (r.code === selectedCode ? { ...r, permissions: [...draftPerms] } : r))
      );
      setSuccess(`Permissions saved for ${selectedCode}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update role permissions.');
    } finally {
      setSaving(false);
    }
  };

  const activeRole = roles.find((r) => r.code === selectedCode);

  // Group permissions by prefix
  const groups = PERMISSIONS.reduce<Record<string, Permission[]>>((acc, perm) => {
    const [prefix] = perm.split(':');
    const key = prefix.toUpperCase();
    if (!acc[key]) acc[key] = [];
    acc[key].push(perm);
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        eyebrow={t('governance')}
        title={t('rolesMatrix')}
        subtitle="12-role institutional RBAC permission matrix. Super Admin retains full governance access."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t('refresh')}
          </Button>
        }
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Role selector list */}
          <div className="border border-hairline bg-white lg:col-span-4">
            <div className="border-b border-hairline bg-stone px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Institutional Roles ({roles.length})
            </div>
            <div className="divide-y divide-hairline">
              {roles.map((r) => {
                const active = r.code === selectedCode;
                return (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => selectRole(r)}
                    className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors ${
                      active ? 'bg-navy text-paper' : 'hover:bg-paper'
                    }`}
                  >
                    <div>
                      <p className={`text-sm font-medium ${active ? 'text-paper' : 'text-navy'}`}>
                        {lang === 'hi' ? r.labelHi : r.labelEn}
                      </p>
                      <p className={`font-mono text-[10px] ${active ? 'text-paper/70' : 'text-muted'}`}>
                        {r.code}
                      </p>
                    </div>
                    <Badge tone={active ? 'brass' : 'stone'}>{r.permissions.length}</Badge>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Permissions editor */}
          <div className="border border-hairline bg-white p-6 lg:col-span-8">
            {activeRole && (
              <>
                <div className="mb-5 flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-mono text-[11px] text-brass">{activeRole.code}</p>
                    <h2 className="font-serif text-2xl font-semibold text-navy">
                      {lang === 'hi' ? activeRole.labelHi : activeRole.labelEn}
                    </h2>
                    <p className="mt-1 text-xs text-muted">{activeRole.description}</p>
                  </div>
                  {canManage && activeRole.code !== 'SUPER_ADMIN' && (
                    <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
                      <Save className="h-3.5 w-3.5" />
                      {saving ? 'Saving...' : 'Save Permissions'}
                    </Button>
                  )}
                </div>

                {activeRole.code === 'SUPER_ADMIN' && (
                  <div className="mb-4">
                    <Alert tone="info">
                      Super Admin permissions are immutable to prevent institutional lockout.
                    </Alert>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {Object.entries(groups).map(([group, perms]) => (
                    <div key={group} className="border border-hairline p-3.5">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-brass">
                        {group}
                      </p>
                      <div className="space-y-1.5">
                        {perms.map((perm) => {
                          const checked =
                            activeRole.code === 'SUPER_ADMIN' || draftPerms.includes(perm);
                          return (
                            <label
                              key={perm}
                              className={`flex items-center gap-2 text-xs ${
                                canManage && activeRole.code !== 'SUPER_ADMIN'
                                  ? 'cursor-pointer'
                                  : 'cursor-default opacity-80'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canManage || activeRole.code === 'SUPER_ADMIN'}
                                onChange={() => togglePerm(perm)}
                                className="accent-navy"
                              />
                              <span className="font-mono text-ink">{perm}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
