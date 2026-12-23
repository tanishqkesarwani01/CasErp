import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileUp, RefreshCw, UserPlus } from 'lucide-react';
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

type AppStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'APPROVED' | 'REJECTED' | 'CONVERTED';

interface ApplicationItem {
  _id: string;
  trackingCode: string;
  applicantName: string;
  email: string;
  phone: string;
  dob: string;
  guardianName: string;
  programId?: { _id: string; code?: string; name?: string } | string | null;
  qualification: string;
  percentage: number;
  address: string;
  status: AppStatus;
  remarks?: string;
  documents?: Array<{ title?: string; fileName?: string; verified?: boolean }>;
  createdAt?: string;
}

interface FeePlanOption {
  _id: string;
  code: string;
  name: string;
  totalAmount: number;
}

const statusTone = (status: AppStatus): 'forest' | 'oxblood' | 'amber' | 'navy' | 'brass' | 'stone' => {
  switch (status) {
    case 'APPROVED':
    case 'CONVERTED':
    case 'VERIFIED':
      return 'forest';
    case 'REJECTED':
      return 'oxblood';
    case 'UNDER_REVIEW':
      return 'amber';
    case 'SUBMITTED':
      return 'navy';
    default:
      return 'stone';
  }
};

export const AdmissionsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { t } = useI18n();
  const canWrite = hasPermission('admissions:write');
  const canConvert = hasPermission('admissions:convert');

  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [feePlans, setFeePlans] = useState<FeePlanOption[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Review Modal
  const [reviewing, setReviewing] = useState<ApplicationItem | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<'UNDER_REVIEW' | 'VERIFIED' | 'APPROVED' | 'REJECTED'>('UNDER_REVIEW');
  const [remarks, setRemarks] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');

  // Convert Modal
  const [converting, setConverting] = useState<ApplicationItem | null>(null);
  const [convertForm, setConvertForm] = useState({
    rollNo: '',
    semesterNumber: '1',
    section: 'A',
    initialPassword: '',
    feePlanId: '',
    dueDate: '',
  });
  const [convertBusy, setConvertBusy] = useState(false);
  const [convertError, setConvertError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [appsRes, plansRes] = await Promise.all([
        apiFetch<{ applications: ApplicationItem[] } | ApplicationItem[]>(`/api/admissions/applications${qs}`),
        apiFetch<{ feePlans: FeePlanOption[] } | FeePlanOption[]>('/api/fees/plans').catch(() => []),
      ]);
      setItems(Array.isArray(appsRes) ? appsRes : appsRes.applications || []);
      setFeePlans(Array.isArray(plansRes) ? plansRes : plansRes.feePlans || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admission applications.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openReview = (app: ApplicationItem) => {
    setReviewing(app);
    setDecisionStatus(
      app.status === 'VERIFIED'
        ? 'APPROVED'
        : app.status === 'UNDER_REVIEW'
          ? 'VERIFIED'
          : 'UNDER_REVIEW'
    );
    setRemarks(app.remarks || '');
    setDocTitle('');
    setDocFile(null);
    setReviewError('');
  };

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewing) return;
    setReviewBusy(true);
    setReviewError('');
    try {
      await apiFetch(`/api/admissions/applications/${reviewing._id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status: decisionStatus, remarks }),
      });
      setSuccess(`Updated ${reviewing.trackingCode} to ${decisionStatus}.`);
      setReviewing(null);
      await load();
    } catch (err) {
      setReviewError(err instanceof ApiError ? err.message : 'Failed to update decision.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleDocUpload = async () => {
    if (!reviewing || !docFile) return;
    setReviewBusy(true);
    setReviewError('');
    try {
      const fd = new FormData();
      fd.append('file', docFile);
      if (docTitle.trim()) fd.append('title', docTitle.trim());
      await apiFetch(`/api/admissions/applications/${reviewing._id}/documents`, {
        method: 'POST',
        body: fd,
      });
      setSuccess(`Document uploaded for ${reviewing.trackingCode}.`);
      setDocTitle('');
      setDocFile(null);
      await load();
      setReviewing(null);
    } catch (err) {
      setReviewError(err instanceof ApiError ? err.message : 'Document upload failed.');
    } finally {
      setReviewBusy(false);
    }
  };

  const openConvert = (app: ApplicationItem) => {
    setConverting(app);
    setConvertForm({
      rollNo: '',
      semesterNumber: '1',
      section: 'A',
      initialPassword: '',
      feePlanId: '',
      dueDate: '',
    });
    setConvertError('');
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!converting) return;
    setConvertBusy(true);
    setConvertError('');
    try {
      const payload: Record<string, unknown> = {
        rollNo: convertForm.rollNo.trim(),
        semesterNumber: Number(convertForm.semesterNumber),
        section: convertForm.section.trim() || 'A',
        initialPassword: convertForm.initialPassword,
      };
      if (convertForm.feePlanId) payload.feePlanId = convertForm.feePlanId;
      if (convertForm.dueDate) payload.dueDate = convertForm.dueDate;

      await apiFetch(`/api/admissions/applications/${converting._id}/convert`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSuccess(`Converted ${converting.applicantName} to student (${convertForm.rollNo}).`);
      setConverting(null);
      await load();
    } catch (err) {
      setConvertError(err instanceof ApiError ? err.message : 'Failed to convert applicant.');
    } finally {
      setConvertBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('administration')}
        title={t('admissions')}
        subtitle="Review applicant submissions, verify supporting documents, and convert approved applicants into enrolled students."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t('refresh')}
          </Button>
        }
      />

      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert tone="success">{success}</Alert></div>}

      <div className="mb-4 flex items-center justify-between border border-hairline bg-white p-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-muted">Filter by Status:</span>
          <select
            className={`${inputClass} w-48`}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Applications</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="UNDER_REVIEW">UNDER_REVIEW</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="CONVERTED">CONVERTED</option>
          </select>
        </div>
        <span className="text-xs text-muted">{items.length} record(s)</span>
      </div>

      {loading ? (
        <p className="text-sm text-muted">{t('loading')}</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="No admission applications"
          description="Applications submitted from the Public Portal will appear here for verification and enrollment."
        />
      ) : (
        <TableWrap>
          <thead>
            <tr>
              <Th>Tracking Code</Th>
              <Th>Applicant</Th>
              <Th>Program</Th>
              <Th>Qualification</Th>
              <Th>{t('status')}</Th>
              <Th className="text-right">{t('actions')}</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((app) => {
              const prog = typeof app.programId === 'object' && app.programId ? app.programId : null;
              return (
                <tr key={app._id} className="hover:bg-paper/60">
                  <Td className="font-mono text-xs text-navy">{app.trackingCode}</Td>
                  <Td>
                    <p className="font-medium text-navy">{app.applicantName}</p>
                    <p className="text-xs text-muted">{app.email}</p>
                  </Td>
                  <Td className="text-xs">{prog ? `${prog.code} — ${prog.name}` : '—'}</Td>
                  <Td className="text-xs">
                    {app.qualification} <span className="text-muted">({app.percentage}%)</span>
                  </Td>
                  <Td>
                    <Badge tone={statusTone(app.status)}>{app.status}</Badge>
                  </Td>
                  <Td className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {canWrite && app.status !== 'CONVERTED' && (
                        <Button variant="secondary" size="sm" onClick={() => openReview(app)}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Review
                        </Button>
                      )}
                      {canConvert && app.status === 'APPROVED' && (
                        <Button size="sm" onClick={() => openConvert(app)}>
                          <UserPlus className="h-3.5 w-3.5" />
                          Convert
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}

      {/* Review Modal */}
      <Modal
        open={!!reviewing}
        title={reviewing ? `Review ${reviewing.trackingCode}` : 'Review Application'}
        onClose={() => setReviewing(null)}
        wide
      >
        {reviewing && (
          <div className="space-y-5">
            {reviewError && <Alert tone="error">{reviewError}</Alert>}
            <dl className="grid grid-cols-2 gap-3 border border-hairline bg-paper p-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-muted">Applicant</dt>
                <dd className="font-medium text-navy">{reviewing.applicantName}</dd>
              </div>
              <div>
                <dt className="text-muted">Guardian</dt>
                <dd className="text-ink">{reviewing.guardianName}</dd>
              </div>
              <div>
                <dt className="text-muted">Phone</dt>
                <dd className="text-ink">{reviewing.phone}</dd>
              </div>
              <div>
                <dt className="text-muted">Date of Birth</dt>
                <dd className="text-ink">{reviewing.dob}</dd>
              </div>
              <div>
                <dt className="text-muted">Qualification</dt>
                <dd className="text-ink">
                  {reviewing.qualification} ({reviewing.percentage}%)
                </dd>
              </div>
              <div>
                <dt className="text-muted">Current Status</dt>
                <dd>
                  <Badge tone={statusTone(reviewing.status)}>{reviewing.status}</Badge>
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <dt className="text-muted">Address</dt>
                <dd className="text-ink">{reviewing.address}</dd>
              </div>
            </dl>

            {/* Decision Form */}
            <form onSubmit={handleDecision} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Decision Status" htmlFor="rev-status" required>
                  <select
                    id="rev-status"
                    className={inputClass}
                    value={decisionStatus}
                    onChange={(e) =>
                      setDecisionStatus(
                        e.target.value as 'UNDER_REVIEW' | 'VERIFIED' | 'APPROVED' | 'REJECTED'
                      )
                    }
                  >
                    <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                    <option value="VERIFIED">VERIFIED</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>
                </Field>
                <Field label="Officer Remarks" htmlFor="rev-remarks">
                  <input
                    id="rev-remarks"
                    className={inputClass}
                    placeholder="Verification notes or reason..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </Field>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="submit" disabled={reviewBusy}>
                  {reviewBusy ? 'Saving...' : 'Save Decision'}
                </Button>
              </div>
            </form>

            {/* Document Upload */}
            <div className="border-t border-hairline pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-brass">
                Supporting Documents ({reviewing.documents?.length || 0})
              </p>
              {reviewing.documents && reviewing.documents.length > 0 && (
                <ul className="mb-3 space-y-1 text-xs">
                  {reviewing.documents.map((d, idx) => (
                    <li key={idx} className="flex items-center justify-between border border-hairline px-3 py-1.5">
                      <span>{d.title || d.fileName}</span>
                      <Badge tone={d.verified ? 'forest' : 'stone'}>
                        {d.verified ? 'Verified' : 'Uploaded'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  className={inputClass}
                  placeholder="Document title (e.g. Marksheet)"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                />
                <input
                  type="file"
                  className="text-xs text-muted file:mr-2 file:border file:border-hairline file:bg-stone file:px-2 file:py-1.5 file:text-xs file:text-navy"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!docFile || reviewBusy}
                  onClick={() => void handleDocUpload()}
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Upload Document
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Convert to Student Modal */}
      <Modal
        open={!!converting}
        title={converting ? `Convert ${converting.applicantName} to Student` : 'Convert to Student'}
        onClose={() => setConverting(null)}
      >
        <form onSubmit={handleConvert} className="space-y-4">
          {convertError && <Alert tone="error">{convertError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Roll Number" htmlFor="conv-roll" required>
              <input
                id="conv-roll"
                className={inputClass}
                required
                value={convertForm.rollNo}
                onChange={(e) => setConvertForm({ ...convertForm, rollNo: e.target.value })}
              />
            </Field>
            <Field label="Section" htmlFor="conv-sec" required>
              <input
                id="conv-sec"
                className={inputClass}
                required
                value={convertForm.section}
                onChange={(e) => setConvertForm({ ...convertForm, section: e.target.value })}
              />
            </Field>
            <Field label="Semester Number" htmlFor="conv-sem" required>
              <input
                id="conv-sem"
                type="number"
                min={1}
                max={12}
                className={inputClass}
                required
                value={convertForm.semesterNumber}
                onChange={(e) =>
                  setConvertForm({ ...convertForm, semesterNumber: e.target.value })
                }
              />
            </Field>
            <Field label="Initial Password" htmlFor="conv-pw" required hint="Min 8 characters">
              <input
                id="conv-pw"
                type="password"
                minLength={8}
                className={inputClass}
                required
                value={convertForm.initialPassword}
                onChange={(e) =>
                  setConvertForm({ ...convertForm, initialPassword: e.target.value })
                }
              />
            </Field>
          </div>
          <div className="border-t border-hairline pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-brass">
              Optional Opening Fee Invoice
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Fee Plan" htmlFor="conv-fee">
                <select
                  id="conv-fee"
                  className={inputClass}
                  value={convertForm.feePlanId}
                  onChange={(e) => setConvertForm({ ...convertForm, feePlanId: e.target.value })}
                >
                  <option value="">None (skip invoice)</option>
                  {feePlans.map((fp) => (
                    <option key={fp._id} value={fp._id}>
                      {fp.code} — ₹{fp.totalAmount.toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Due Date" htmlFor="conv-due">
                <input
                  id="conv-due"
                  type="date"
                  className={inputClass}
                  value={convertForm.dueDate}
                  onChange={(e) => setConvertForm({ ...convertForm, dueDate: e.target.value })}
                />
              </Field>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setConverting(null)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={convertBusy}>
              {convertBusy ? 'Converting...' : 'Create Student Account'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
