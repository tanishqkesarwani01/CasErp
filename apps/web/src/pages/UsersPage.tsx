import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, RefreshCw, Search, UserCheck, UserX } from 'lucide-react';
import { ROLE_CODES, ROLE_MAP, type RoleCode } from '@cas-erp/shared';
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

interface UserItem {
  _id: string;
  name: string;
  email: string;
  roleCode: RoleCode;
  status: 'ACTIVE' | 'INACTIVE';
  phone?: string;
  rollNo?: string | null;
  programId?: string | { _id: string; code?: string; name?: string } | null;
  semesterNumber?: number | null;
  section?: string;
  employeeId?: string | null;
  departmentId?: string | { _id: string; code?: string; name?: string } | null;
  designation?: string;
}

interface RefOption {
  _id: string;
  code: string;
  name: string;
}

const emptyForm = {
  name: '',
  email: '',
  password: '',
  roleCode: 'FACULTY' as RoleCode,
  status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  phone: '',
  rollNo: '',
  programId: '',
  semesterNumber: '',
  section: '',
  employeeId: '',
  departmentId: '',
  designation: '',
};

export const UsersPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { t } = useI18n();
  const canWrite = hasPermission('users:write');

  const [users, setUsers] = useState<UserItem[]>([]);
  const [programs, setPrograms] = useState<RefOption[]>([]);
  const [departments, setDepartments] = useState<RefOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (roleFilter) qs.set('roleCode', roleFilter);
      if (statusFilter) qs.set('status', statusFilter);

      const [uRes, pRes, dRes] = await Promise.all([
        apiFetch<{ users: UserItem[] } | UserItem[]>(`/api/admin/users?${qs.toString()}`),
        apiFetch<{ programs: RefOption[] } | RefOption[]>('/api/academic/programs').catch(() => []),
        apiFetch<{ departments: RefOption[] } | RefOption[]>('/api/academic/departments').catch(() => []),
      ]);
      setUsers(Array.isArray(uRes) ? uRes : uRes.users || []);
      setPrograms(Array.isArray(pRes) ? pRes : pRes.programs || []);
      setDepartments(Array.isArray(dRes) ? dRes : dRes.departments || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (u: UserItem) => {
    setEditing(u);
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      roleCode: u.roleCode,
      status: u.status,
      phone: u.phone || '',
      rollNo: u.rollNo || '',
      programId: typeof u.programId === 'object' && u.programId ? u.programId._id : u.programId || '',
      semesterNumber: u.semesterNumber != null ? String(u.semesterNumber) : '',
      section: u.section || '',
      employeeId: u.employeeId || '',
      departmentId:
        typeof u.departmentId === 'object' && u.departmentId ? u.departmentId._id : u.departmentId || '',
      designation: u.designation || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        email: form.email.trim(),
        roleCode: form.roleCode,
        status: form.status,
        phone: form.phone.trim(),
      };
      if (form.password) payload.password = form.password;
      if (form.roleCode === 'STUDENT') {
        if (form.rollNo.trim()) payload.rollNo = form.rollNo.trim();
        if (form.programId) payload.programId = form.programId;
        if (form.semesterNumber) payload.semesterNumber = Number(form.semesterNumber);
        if (form.section.trim()) payload.section = form.section.trim();
      } else if (form.roleCode === 'FACULTY' || form.roleCode === 'DEAN_HOD') {
        if (form.employeeId.trim()) payload.employeeId = form.employeeId.trim();
        if (form.departmentId) payload.departmentId = form.departmentId;
        if (form.designation.trim()) payload.designation = form.designation.trim();
      }

      if (editing) {
        await apiFetch(`/api/admin/users/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccess(`Updated account for ${form.name}.`);
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccess(`Created account for ${form.name}.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save user.');
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (u: UserItem) => {
    setError('');
    setSuccess('');
    const nextStatus = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await apiFetch(`/api/admin/users/${u._id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      setSuccess(`${u.name} is now ${nextStatus.toLowerCase()}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update user status.');
    }
  };

  const isStudent = form.roleCode === 'STUDENT';
  const isFacultyLike = form.roleCode === 'FACULTY' || form.roleCode === 'DEAN_HOD';

  return (
    <div>
      <PageHeader
        eyebrow={t('administration')}
        title={t('users')}
        subtitle="Directory of institutional students, faculty, officers, and administrators."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t('refresh')}
            </Button>
            {canWrite && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Add User
              </Button>
            )}
          </>
        }
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      {/* Filter Bar */}
      <div className="mb-4 grid gap-3 border border-hairline bg-white p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input
            className={`${inputClass} pl-9`}
            placeholder="Search by name, email, roll no, or employee ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className={inputClass}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="">All Roles</option>
          {ROLE_CODES.map((code) => (
            <option key={code} value={code}>
              {ROLE_MAP[code].labelEn}
            </option>
          ))}
        </select>
        <select
          className={inputClass}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : users.length === 0 ? (
        <EmptyState
          title="No user accounts found"
          description="Create faculty, staff, or student accounts to grant access to CAS ERP."
          action={
            canWrite ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Add First User
              </Button>
            ) : undefined
          }
        />
      ) : (
        <TableWrap>
          <thead>
            <tr>
              <Th>Name &amp; Email</Th>
              <Th>Role</Th>
              <Th>Identifier</Th>
              <Th>{t('status')}</Th>
              {canWrite && <Th className="text-right">{t('actions')}</Th>}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id} className="hover:bg-paper/60">
                <Td>
                  <p className="font-medium text-navy">{u.name}</p>
                  <p className="text-xs text-muted">{u.email}</p>
                </Td>
                <Td>
                  <Badge tone="navy">{ROLE_MAP[u.roleCode]?.labelEn || u.roleCode}</Badge>
                </Td>
                <Td className="text-xs text-muted">
                  {u.rollNo ? (
                    <span className="font-mono text-ink">Roll: {u.rollNo}</span>
                  ) : u.employeeId ? (
                    <span className="font-mono text-ink">Emp: {u.employeeId}</span>
                  ) : (
                    '—'
                  )}
                </Td>
                <Td>
                  <Badge tone={u.status === 'ACTIVE' ? 'forest' : 'oxblood'}>{u.status}</Badge>
                </Td>
                {canWrite && (
                  <Td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(u)} title="Edit user">
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void toggleStatus(u)}
                        title={u.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                      >
                        {u.status === 'ACTIVE' ? (
                          <UserX className="h-3.5 w-3.5 text-oxblood" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5 text-forest" />
                        )}
                      </Button>
                    </div>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit User Account' : 'Create User Account'}
        onClose={() => setModalOpen(false)}
        wide
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fullName')} htmlFor="u-name" required>
              <input
                id="u-name"
                className={inputClass}
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={t('email')} htmlFor="u-email" required>
              <input
                id="u-email"
                type="email"
                className={inputClass}
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Role" htmlFor="u-role" required>
              <select
                id="u-role"
                className={inputClass}
                value={form.roleCode}
                onChange={(e) => setForm({ ...form, roleCode: e.target.value as RoleCode })}
              >
                {ROLE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {ROLE_MAP[code].labelEn}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('status')} htmlFor="u-status" required>
              <select
                id="u-status"
                className={inputClass}
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as 'ACTIVE' | 'INACTIVE' })
                }
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </Field>
            <Field label={t('phone')} htmlFor="u-phone">
              <input
                id="u-phone"
                className={inputClass}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field
              label={editing ? 'New Password (optional)' : 'Initial Password'}
              htmlFor="u-pw"
              required={!editing}
              hint="Minimum 8 characters"
            >
              <input
                id="u-pw"
                type="password"
                minLength={editing ? undefined : 8}
                className={inputClass}
                required={!editing}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </Field>
          </div>

          {isStudent && (
            <div className="border-t border-hairline pt-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-brass">
                Student Details
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Roll Number" htmlFor="u-roll">
                  <input
                    id="u-roll"
                    className={inputClass}
                    value={form.rollNo}
                    onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
                  />
                </Field>
                <Field label="Program" htmlFor="u-prog">
                  <select
                    id="u-prog"
                    className={inputClass}
                    value={form.programId}
                    onChange={(e) => setForm({ ...form, programId: e.target.value })}
                  >
                    <option value="">Select program</option>
                    {programs.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Semester Number" htmlFor="u-sem">
                  <input
                    id="u-sem"
                    type="number"
                    min={1}
                    max={12}
                    className={inputClass}
                    value={form.semesterNumber}
                    onChange={(e) => setForm({ ...form, semesterNumber: e.target.value })}
                  />
                </Field>
                <Field label="Section" htmlFor="u-sec">
                  <input
                    id="u-sec"
                    className={inputClass}
                    placeholder="A"
                    value={form.section}
                    onChange={(e) => setForm({ ...form, section: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          )}

          {isFacultyLike && (
            <div className="border-t border-hairline pt-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-brass">
                Faculty Details
              </p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Employee ID" htmlFor="u-emp">
                  <input
                    id="u-emp"
                    className={inputClass}
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  />
                </Field>
                <Field label="Department" htmlFor="u-dept">
                  <select
                    id="u-dept"
                    className={inputClass}
                    value={form.departmentId}
                    onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  >
                    <option value="">Select department</option>
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Designation" htmlFor="u-desig">
                  <input
                    id="u-desig"
                    className={inputClass}
                    placeholder="Assistant Professor"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  />
                </Field>
              </div>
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
