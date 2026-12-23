import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Ban,
  CheckCircle2,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Plus,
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
  TableWrap,
  Td,
  Th,
  inputClass,
} from '../components/UI';

type Tab = 'verify' | 'issued' | 'issue';

interface QrCredential {
  _id: string;
  credentialId: string;
  docType: 'TRANSCRIPT' | 'ADMIT_CARD' | 'FEE_RECEIPT';
  title: string;
  summary?: string;
  referenceId?: string | null;
  subjectUserId?: { _id?: string; name?: string; email?: string; rollNo?: string } | string;
  payload: Record<string, unknown>;
  signature: string;
  revokedAt?: string | null;
  createdAt?: string;
}

interface VerifyResult {
  valid: boolean;
  reason?: string;
  credential?: Partial<QrCredential>;
  payload?: Record<string, unknown>;
}

export const QrPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const canIssue = hasPermission('qr:issue');
  const [tab, setTab] = useState<Tab>('verify');

  // Verify tab
  const [verifyMode, setVerifyMode] = useState<'id' | 'payload'>('id');
  const [credentialIdInput, setCredentialIdInput] = useState('');
  const [payloadJson, setPayloadJson] = useState('');
  const [signatureInput, setSignatureInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);

  // Issued tab
  const [credentials, setCredentials] = useState<QrCredential[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // QR Preview Modal
  const [previewCred, setPreviewCred] = useState<QrCredential | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState('');

  // Issue tab
  const [issueForm, setIssueForm] = useState({
    docType: 'TRANSCRIPT' as 'TRANSCRIPT' | 'ADMIT_CARD' | 'FEE_RECEIPT',
    subjectUserId: '',
    referenceId: '',
    title: '',
    summary: '',
    metadataJson: '{}',
  });
  const [issuing, setIssuing] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadCredentials = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/qr/credentials').catch(() => ({ credentials: [] }));
      const list = Array.isArray(res) ? res : res?.credentials ?? res?.items ?? [];
      setCredentials(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load issued credentials.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    if (!canIssue) return;
    try {
      const res = await apiFetch<any>('/api/users').catch(() => ({ users: [] }));
      setUsers(Array.isArray(res) ? res : res?.users ?? res?.items ?? []);
    } catch {
      // non-fatal
    }
  }, [canIssue]);

  useEffect(() => {
    if (canIssue) {
      void loadCredentials();
      void loadUsers();
    }
  }, [canIssue, loadCredentials, loadUsers]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setVerifyResult(null);
    setVerifying(true);
    try {
      if (verifyMode === 'id') {
        const id = credentialIdInput.trim();
        if (!id) {
          setError('Enter a credential ID to verify.');
          setVerifying(false);
          return;
        }
        const res = await apiFetch<any>(`/api/qr/verify/${encodeURIComponent(id)}`);
        setVerifyResult({
          valid: Boolean(res?.valid),
          reason: res?.reason || res?.message,
          credential: res?.credential,
          payload: res?.payload || res?.credential?.payload,
        });
      } else {
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(payloadJson);
        } catch {
          setError('Payload must be valid JSON.');
          setVerifying(false);
          return;
        }
        if (!signatureInput.trim()) {
          setError('Signature is required to verify a raw credential payload.');
          setVerifying(false);
          return;
        }
        const res = await apiFetch<any>('/api/qr/verify', {
          method: 'POST',
          body: JSON.stringify({ payload: parsed, signature: signatureInput.trim() }),
        });
        setVerifyResult({
          valid: Boolean(res?.valid),
          reason: res?.reason || res?.message,
          credential: res?.credential,
          payload: res?.payload || parsed,
        });
      }
    } catch (err: any) {
      setVerifyResult({
        valid: false,
        reason: err?.message || 'Credential could not be verified or signature does not match.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const openQrPreview = async (cred: QrCredential) => {
    setPreviewCred(cred);
    const qrContent = JSON.stringify({
      credentialId: cred.credentialId,
      payload: cred.payload,
      signature: cred.signature,
    });
    const url = await QRCode.toDataURL(qrContent, {
      width: 260,
      margin: 2,
      color: { dark: '#132238', light: '#FAF8F3' },
    });
    setPreviewDataUrl(url);
  };

  const handleRevoke = async (cred: QrCredential) => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/qr/credentials/${encodeURIComponent(cred._id)}/revoke`, {
        method: 'POST',
      });
      setSuccess(`Credential ${cred.credentialId} has been revoked.`);
      await loadCredentials();
    } catch (err: any) {
      setError(err?.message || 'Failed to revoke credential.');
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    let metadata: Record<string, unknown> = {};
    if (issueForm.metadataJson.trim()) {
      try {
        metadata = JSON.parse(issueForm.metadataJson);
      } catch {
        setError('Metadata must be valid JSON.');
        return;
      }
    }
    setIssuing(true);
    try {
      const created = await apiFetch<any>('/api/qr/issue', {
        method: 'POST',
        body: JSON.stringify({
          docType: issueForm.docType,
          subjectUserId: issueForm.subjectUserId,
          referenceId: issueForm.referenceId.trim() || undefined,
          title: issueForm.title.trim(),
          summary: issueForm.summary.trim(),
          metadata,
        }),
      });
      setSuccess(
        `Signed credential ${created?.credential?.credentialId || created?.credentialId || ''} issued.`
      );
      setIssueForm({
        docType: 'TRANSCRIPT',
        subjectUserId: '',
        referenceId: '',
        title: '',
        summary: '',
        metadataJson: '{}',
      });
      await loadCredentials();
      setTab('issued');
    } catch (err: any) {
      setError(err?.message || 'Failed to issue credential.');
    } finally {
      setIssuing(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Cryptographic Trust"
        title={t('qrVerify')}
        subtitle="Verify HMAC-signed institutional transcripts, admit cards, and fee receipts against tampering or revocation."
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
      <div className="mb-6 flex flex-wrap gap-1 border-b border-hairline">
        <button
          type="button"
          onClick={() => setTab('verify')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === 'verify'
              ? 'border-navy text-navy'
              : 'border-transparent text-muted hover:text-navy'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Verify Credential
        </button>
        {canIssue && (
          <>
            <button
              type="button"
              onClick={() => setTab('issued')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'issued'
                  ? 'border-navy text-navy'
                  : 'border-transparent text-muted hover:text-navy'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              Issued Credentials
            </button>
            <button
              type="button"
              onClick={() => setTab('issue')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === 'issue'
                  ? 'border-navy text-navy'
                  : 'border-transparent text-muted hover:text-navy'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              Issue New Credential
            </button>
          </>
        )}
      </div>

      {tab === 'verify' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <h2 className="font-serif text-2xl font-semibold text-navy">Verify Authenticity</h2>
            <p className="mt-1 text-xs text-muted">
              Validate a credential either by its institutional ID or by pasting the exact signed JSON payload and signature.
            </p>

            <div className="mt-4 flex items-center gap-4 border-b border-hairline pb-3 text-xs">
              <label className="flex items-center gap-1.5 font-medium text-ink">
                <input
                  type="radio"
                  checked={verifyMode === 'id'}
                  onChange={() => setVerifyMode('id')}
                />
                By Credential ID
              </label>
              <label className="flex items-center gap-1.5 font-medium text-ink">
                <input
                  type="radio"
                  checked={verifyMode === 'payload'}
                  onChange={() => setVerifyMode('payload')}
                />
                By Signed JSON Payload
              </label>
            </div>

            <form onSubmit={handleVerify} className="mt-4 space-y-4">
              {verifyMode === 'id' ? (
                <Field label="Credential ID" htmlFor="verify-cred-id" required>
                  <input
                    id="verify-cred-id"
                    value={credentialIdInput}
                    onChange={(e) => setCredentialIdInput(e.target.value)}
                    placeholder="e.g. CAS-CRED-XXXXXX"
                    className={`${inputClass} font-mono`}
                  />
                </Field>
              ) : (
                <>
                  <Field label="Credential JSON Payload" required>
                    <textarea
                      rows={5}
                      value={payloadJson}
                      onChange={(e) => setPayloadJson(e.target.value)}
                      placeholder='{"credentialId":"...","docType":"TRANSCRIPT"}'
                      className={`${inputClass} font-mono text-xs`}
                    />
                  </Field>
                  <Field label="HMAC / Digital Signature" required>
                    <input
                      value={signatureInput}
                      onChange={(e) => setSignatureInput(e.target.value)}
                      placeholder="Paste hex signature..."
                      className={`${inputClass} font-mono text-xs`}
                    />
                  </Field>
                </>
              )}
              <Button type="submit" disabled={verifying}>
                <ShieldCheck className="h-4 w-4" />
                {verifying ? 'Verifying...' : 'Verify Credential'}
              </Button>
            </form>
          </Card>

          <div>
            {!verifyResult ? (
              <EmptyState
                title="Awaiting Verification"
                description="Submit a credential ID or signed payload on the left to inspect its cryptographic authenticity and document metadata."
              />
            ) : verifyResult.valid ? (
              <Card className="border-forest/40 bg-forest-soft p-6">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-8 w-8 text-forest" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest">
                      Cryptographic Check Passed
                    </p>
                    <h3 className="font-serif text-3xl font-semibold text-forest">VERIFIED</h3>
                  </div>
                </div>
                {verifyResult.credential && (
                  <div className="mt-4 space-y-2 border-t border-forest/20 pt-4 text-xs text-ink">
                    <p>
                      <span className="font-medium text-muted">Credential ID:</span>{' '}
                      <span className="font-mono font-semibold">
                        {verifyResult.credential.credentialId}
                      </span>
                    </p>
                    <p>
                      <span className="font-medium text-muted">Document Type:</span>{' '}
                      {verifyResult.credential.docType}
                    </p>
                    <p>
                      <span className="font-medium text-muted">Title:</span>{' '}
                      {verifyResult.credential.title}
                    </p>
                    {verifyResult.credential.summary && (
                      <p>
                        <span className="font-medium text-muted">Summary:</span>{' '}
                        {verifyResult.credential.summary}
                      </p>
                    )}
                  </div>
                )}
                {verifyResult.payload && (
                  <div className="mt-4">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                      Verified Payload
                    </p>
                    <pre className="max-h-48 overflow-auto border border-forest/20 bg-white p-3 font-mono text-[11px] text-ink">
                      {JSON.stringify(verifyResult.payload, null, 2)}
                    </pre>
                  </div>
                )}
              </Card>
            ) : (
              <Card className="border-oxblood/40 bg-oxblood-soft p-6">
                <div className="flex items-center gap-3">
                  <ShieldAlert className="h-8 w-8 text-oxblood" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                      Integrity Check Failed
                    </p>
                    <h3 className="font-serif text-3xl font-semibold text-oxblood">
                      INVALID / TAMPERED
                    </h3>
                  </div>
                </div>
                <p className="mt-3 text-sm text-oxblood">
                  {verifyResult.reason ||
                    'This credential signature is invalid, the payload was altered, or the record has been revoked.'}
                </p>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'issued' && canIssue && (
        loading ? (
          <Card className="p-8 text-center text-sm text-muted">{t('loading')}</Card>
        ) : credentials.length === 0 ? (
          <EmptyState
            title="No signed credentials issued"
            description="Issue a signed transcript, admit card, or fee receipt to generate its verifiable QR code."
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Credential ID</Th>
                <Th>Type</Th>
                <Th>Title</Th>
                <Th>Subject</Th>
                <Th>Status</Th>
                <Th className="text-right">{t('actions')}</Th>
              </tr>
            </thead>
            <tbody>
              {credentials.map((cred) => {
                const sub =
                  typeof cred.subjectUserId === 'object' && cred.subjectUserId
                    ? cred.subjectUserId
                    : null;
                const revoked = Boolean(cred.revokedAt);
                return (
                  <tr key={cred._id}>
                    <Td className="font-mono text-xs font-medium text-navy">
                      {cred.credentialId}
                    </Td>
                    <Td>
                      <Badge tone="brass">{cred.docType.replace('_', ' ')}</Badge>
                    </Td>
                    <Td className="font-medium text-ink">{cred.title}</Td>
                    <Td className="text-xs text-muted">
                      {sub ? `${sub.name}${sub.rollNo ? ` (${sub.rollNo})` : ''}` : '—'}
                    </Td>
                    <Td>
                      <Badge tone={revoked ? 'oxblood' : 'forest'}>
                        {revoked ? 'REVOKED' : 'ACTIVE'}
                      </Badge>
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void openQrPreview(cred)}
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          QR Code
                        </Button>
                        {!revoked && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void handleRevoke(cred)}
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Revoke
                          </Button>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )
      )}

      {tab === 'issue' && canIssue && (
        <Card className="max-w-2xl p-6">
          <h2 className="font-serif text-2xl font-semibold text-navy">
            Issue New Signed Credential
          </h2>
          <p className="mt-1 text-xs text-muted">
            Generate an immutable, HMAC-signed institutional record with an embedded QR code.
          </p>
          <form onSubmit={handleIssue} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Document Type" required>
                <select
                  value={issueForm.docType}
                  onChange={(e) =>
                    setIssueForm((f) => ({ ...f, docType: e.target.value as any }))
                  }
                  className={inputClass}
                >
                  <option value="TRANSCRIPT">Transcript</option>
                  <option value="ADMIT_CARD">Admit Card</option>
                  <option value="FEE_RECEIPT">Fee Receipt</option>
                </select>
              </Field>
              <Field label="Subject User" required>
                <select
                  required
                  value={issueForm.subjectUserId}
                  onChange={(e) =>
                    setIssueForm((f) => ({ ...f, subjectUserId: e.target.value }))
                  }
                  className={inputClass}
                >
                  <option value="">Select student / user...</option>
                  {users.map((u: any) => (
                    <option key={u._id} value={u._id}>
                      {u.name} {u.rollNo ? `(${u.rollNo})` : `· ${u.roleCode}`}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Document Title" required>
              <input
                required
                value={issueForm.title}
                onChange={(e) => setIssueForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Semester I Official Grade Card"
                className={inputClass}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Reference ID (Optional)">
                <input
                  value={issueForm.referenceId}
                  onChange={(e) => setIssueForm((f) => ({ ...f, referenceId: e.target.value }))}
                  placeholder="e.g. INV-2026-001"
                  className={`${inputClass} font-mono text-xs`}
                />
              </Field>
              <Field label="Summary (Optional)">
                <input
                  value={issueForm.summary}
                  onChange={(e) => setIssueForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="Short description..."
                  className={inputClass}
                />
              </Field>
            </div>

            <Field label="Additional Metadata (JSON)" hint="Optional structured fields signed into the payload.">
              <textarea
                rows={4}
                value={issueForm.metadataJson}
                onChange={(e) => setIssueForm((f) => ({ ...f, metadataJson: e.target.value }))}
                className={`${inputClass} font-mono text-xs`}
              />
            </Field>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={issuing}>
                <QrCode className="h-4 w-4" />
                {issuing ? 'Signing...' : 'Issue Signed Credential'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* QR Preview Modal */}
      <Modal
        open={Boolean(previewCred)}
        title={previewCred ? `QR — ${previewCred.credentialId}` : 'QR Credential'}
        onClose={() => setPreviewCred(null)}
      >
        {previewCred && (
          <div className="flex flex-col items-center text-center">
            <Badge tone={previewCred.revokedAt ? 'oxblood' : 'forest'}>
              {previewCred.revokedAt ? 'REVOKED' : 'SIGNED & ACTIVE'}
            </Badge>
            <h3 className="mt-2 font-serif text-xl font-semibold text-navy">
              {previewCred.title}
            </h3>
            <p className="text-xs text-muted">{previewCred.docType.replace('_', ' ')}</p>
            {previewDataUrl && (
              <div className="my-4 border border-hairline bg-paper p-3">
                <img src={previewDataUrl} alt="Credential QR" className="h-60 w-60" />
              </div>
            )}
            <div className="w-full space-y-1 text-left">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Signature
              </p>
              <p className="break-all border border-hairline bg-stone px-3 py-2 font-mono text-[11px] text-ink">
                {previewCred.signature}
              </p>
            </div>
            <div className="mt-5 flex w-full justify-end">
              <Button variant="secondary" onClick={() => setPreviewCred(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
