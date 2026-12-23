import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  FileCheck2,
  Globe,
  GraduationCap,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Badge, Button, Card, EmptyState, Field, inputClass, Modal } from '../components/UI';

interface OverviewData {
  institution: {
    name: string;
    shortName: string;
    university: string;
    city: string;
    academicYear: string;
    contactEmail?: string;
    contactPhone?: string;
    address?: string;
  } | null;
  counts: {
    departments: number;
    programs: number;
    courses: number;
    students: number;
    faculty: number;
    circulars: number;
  };
}

interface ProgramItem {
  _id: string;
  code: string;
  name: string;
  degreeType: string;
  durationSemesters: number;
  departmentId?: { name?: string; code?: string } | null;
}

interface CircularItem {
  _id: string;
  titleEn: string;
  titleHi?: string;
  bodyEn: string;
  bodyHi?: string;
  category: string;
  isPinned?: boolean;
  publishedAt?: string;
  createdAt?: string;
}

interface TrackResult {
  trackingCode: string;
  applicantName: string;
  status: string;
  program?: { name?: string; code?: string } | null;
  remarks?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface VerifyResult {
  valid: boolean;
  status?: string;
  credentialId?: string;
  docType?: string;
  title?: string;
  summary?: string;
  subjectName?: string;
  issuedAt?: string;
  revokedAt?: string | null;
  reason?: string;
}

type PortalModal = 'apply' | 'track' | 'verify' | null;

const statusTone = (status: string): 'forest' | 'oxblood' | 'amber' | 'navy' | 'brass' | 'stone' => {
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

export const PublicPortalPage: React.FC = () => {
  const { user, needsSetup, institution } = useAuth();
  const { lang, toggleLang, t } = useI18n();

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [circulars, setCirculars] = useState<CircularItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [modal, setModal] = useState<PortalModal>(null);

  // Admission Apply state
  const [applyForm, setApplyForm] = useState({
    applicantName: '',
    email: '',
    phone: '',
    dob: '',
    guardianName: '',
    programId: '',
    qualification: '',
    percentage: '',
    address: '',
  });
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applySuccess, setApplySuccess] = useState<{ trackingCode: string; applicantName: string } | null>(null);

  // Track Application state
  const [trackCode, setTrackCode] = useState('');
  const [trackEmail, setTrackEmail] = useState('');
  const [trackBusy, setTrackBusy] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackResult, setTrackResult] = useState<TrackResult | null>(null);

  // Verify QR state
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [ov, pr, ci] = await Promise.all([
        apiFetch<OverviewData>('/api/public/overview', { skipAuth: true }),
        apiFetch<{ programs: ProgramItem[] } | ProgramItem[]>('/api/public/programs', { skipAuth: true }),
        apiFetch<{ circulars: CircularItem[] } | CircularItem[]>('/api/public/circulars', { skipAuth: true }),
      ]);
      setOverview(ov);
      setPrograms(Array.isArray(pr) ? pr : pr.programs || []);
      setCirculars(Array.isArray(ci) ? ci : ci.circulars || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load portal information.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyError('');
    setApplySuccess(null);
    setApplyBusy(true);
    try {
      const res = await apiFetch<{ application?: { trackingCode: string; applicantName: string }; trackingCode?: string }>(
        '/api/public/admissions/apply',
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            ...applyForm,
            percentage: Number(applyForm.percentage),
          }),
        }
      );
      const code = res.application?.trackingCode || res.trackingCode || '';
      setApplySuccess({ trackingCode: code, applicantName: applyForm.applicantName });
      setApplyForm({
        applicantName: '',
        email: '',
        phone: '',
        dob: '',
        guardianName: '',
        programId: '',
        qualification: '',
        percentage: '',
        address: '',
      });
    } catch (err) {
      setApplyError(err instanceof ApiError ? err.message : 'Failed to submit application.');
    } finally {
      setApplyBusy(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    setTrackBusy(true);
    try {
      const qs = new URLSearchParams({
        trackingCode: trackCode.trim(),
        email: trackEmail.trim(),
      });
      const res = await apiFetch<{ application?: TrackResult } & TrackResult>(
        `/api/public/admissions/track?${qs.toString()}`,
        { skipAuth: true }
      );
      setTrackResult(res.application || res);
    } catch (err) {
      setTrackError(err instanceof ApiError ? err.message : 'No matching application found.');
    } finally {
      setTrackBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError('');
    setVerifyResult(null);
    setVerifyBusy(true);
    try {
      const raw = verifyInput.trim();
      let body: Record<string, unknown> = { credentialId: raw };
      if (raw.startsWith('{')) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = { qrData: raw };
        }
      }
      const res = await apiFetch<VerifyResult>('/api/public/qr/verify', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify(body),
      });
      setVerifyResult(res);
    } catch (err) {
      setVerifyError(err instanceof ApiError ? err.message : 'Verification failed.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const inst = overview?.institution || institution;
  const counts = overview?.counts || {
    departments: 0,
    programs: 0,
    courses: 0,
    students: 0,
    faculty: 0,
    circulars: 0,
  };

  return (
    <div className="min-h-screen bg-paper text-ink">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Institutional Header */}
      <header className="border-b border-hairline bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center border border-brass bg-navy font-serif text-lg font-semibold tracking-wider text-paper">
              {inst?.shortName || 'CAS'}
            </div>
            <div>
              <p className="font-serif text-xl font-semibold leading-tight text-navy">
                {inst?.name || t('brandTitle')}
              </p>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted">
                {inst?.university || 'Dr. A.P.J. Abdul Kalam Technical University'} · {inst?.city || 'Lucknow'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 border border-hairline bg-paper px-3 py-1.5 text-xs font-medium text-navy hover:bg-stone"
            >
              <Globe className="h-3.5 w-3.5" />
              {t('languageToggle')}
            </button>

            {needsSetup ? (
              <Link
                to="/setup"
                className="inline-flex items-center gap-1.5 border border-navy bg-navy px-4 py-1.5 text-xs font-medium text-paper hover:bg-navy-hover"
              >
                Initial Setup
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : user ? (
              <Link
                to="/app"
                className="inline-flex items-center gap-1.5 border border-navy bg-navy px-4 py-1.5 text-xs font-medium text-paper hover:bg-navy-hover"
              >
                Go to Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 border border-navy bg-navy px-4 py-1.5 text-xs font-medium text-paper hover:bg-navy-hover"
              >
                {t('signIn')}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Hero Band */}
        <section className="border-b border-hairline bg-navy text-paper">
          <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
            <div className="max-w-3xl">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-brass">
                {inst?.academicYear ? `Academic Session ${inst.academicYear}` : 'Official Academic Portal'}
              </p>
              <h1 className="font-serif text-4xl font-semibold leading-tight tracking-tight text-paper md:text-5xl">
                {inst?.name || 'Centre for Advanced Studies'}
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-paper/80">
                {lang === 'hi'
                  ? 'डॉ. ए.पी.जे. अब्दुल कलाम प्राविधिक विश्वविद्यालय, लखनऊ का आधिकारिक शैक्षणिक एवं प्रशासनिक पोर्टल — प्रवेश आवेदन, परिपत्र एवं दस्तावेज़ सत्यापन।'
                  : 'Official academic and administrative gateway for Dr. A.P.J. Abdul Kalam Technical University, Lucknow. Explore academic programmes, read published circulars, submit admission applications, and verify signed credentials.'}
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setApplyError('');
                    setApplySuccess(null);
                    setModal('apply');
                  }}
                  className="inline-flex items-center gap-2 border border-brass bg-brass px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-brass/90"
                >
                  <GraduationCap className="h-4 w-4" />
                  {t('applyAdmission')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrackError('');
                    setTrackResult(null);
                    setModal('track');
                  }}
                  className="inline-flex items-center gap-2 border border-paper/30 bg-transparent px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-paper/10"
                >
                  <Search className="h-4 w-4" />
                  {t('trackApplication')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyError('');
                    setVerifyResult(null);
                    setModal('verify');
                  }}
                  className="inline-flex items-center gap-2 border border-paper/30 bg-transparent px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-paper/10"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {t('verifyDocument')}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Live Institutional Counts */}
        <section className="border-b border-hairline bg-white">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-y divide-hairline sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
            {[
              { label: 'Departments', value: counts.departments, icon: Building2 },
              { label: 'Programs', value: counts.programs, icon: GraduationCap },
              { label: 'Courses', value: counts.courses, icon: BookOpen },
              { label: 'Students', value: counts.students, icon: Users },
              { label: 'Faculty', value: counts.faculty, icon: Users },
              { label: 'Circulars', value: counts.circulars, icon: FileCheck2 },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="px-5 py-6 text-center">
                  <Icon className="mx-auto mb-2 h-4 w-4 text-brass" />
                  <p className="font-serif text-3xl font-semibold text-navy tabular-nums">
                    {loading ? '—' : item.value}
                  </p>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.1em] text-muted">{item.label}</p>
                </div>
              );
            })}
          </div>
        </section>

        <div className="mx-auto max-w-6xl space-y-12 px-6 py-12">
          {loadError && <Alert tone="error">{loadError}</Alert>}

          {/* Academic Programs Directory */}
          <section>
            <div className="mb-5 flex items-end justify-between border-b border-hairline pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brass">
                  Academics
                </p>
                <h2 className="font-serif text-3xl font-semibold text-navy">
                  {lang === 'hi' ? 'शैक्षणिक कार्यक्रम' : 'Academic Programs'}
                </h2>
              </div>
              <span className="text-xs text-muted">{programs.length} active</span>
            </div>

            {loading ? (
              <p className="text-sm text-muted">{t('loading')}</p>
            ) : programs.length === 0 ? (
              <EmptyState
                title="No academic programs published yet"
                description="Once the institution administrator configures departments and programs, they will appear here automatically."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {programs.map((prog) => (
                  <Card key={prog._id} className="flex flex-col justify-between p-5">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <Badge tone="navy">{prog.code}</Badge>
                        <Badge tone="brass">{prog.degreeType}</Badge>
                      </div>
                      <h3 className="font-serif text-xl font-semibold text-navy">{prog.name}</h3>
                      {prog.departmentId?.name && (
                        <p className="mt-1 text-xs text-muted">{prog.departmentId.name}</p>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3 text-xs text-muted">
                      <span>{prog.durationSemesters} semesters</span>
                      <button
                        type="button"
                        onClick={() => {
                          setApplyForm((prev) => ({ ...prev, programId: prog._id }));
                          setApplyError('');
                          setApplySuccess(null);
                          setModal('apply');
                        }}
                        className="font-medium text-navy hover:text-brass"
                      >
                        Apply →
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Published Circulars */}
          <section>
            <div className="mb-5 flex items-end justify-between border-b border-hairline pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brass">
                  Notices &amp; Orders
                </p>
                <h2 className="font-serif text-3xl font-semibold text-navy">
                  {lang === 'hi' ? 'प्रकाशित परिपत्र' : 'Published Circulars'}
                </h2>
              </div>
              <span className="text-xs text-muted">{circulars.length} published</span>
            </div>

            {loading ? (
              <p className="text-sm text-muted">{t('loading')}</p>
            ) : circulars.length === 0 ? (
              <EmptyState
                title="No circulars published"
                description="Official notices, examination announcements, and admission orders will be listed here once published."
              />
            ) : (
              <div className="divide-y divide-hairline border border-hairline bg-white">
                {circulars.map((c) => {
                  const title = lang === 'hi' && c.titleHi ? c.titleHi : c.titleEn;
                  const body = lang === 'hi' && c.bodyHi ? c.bodyHi : c.bodyEn;
                  const dateStr = c.publishedAt || c.createdAt;
                  return (
                    <article key={c._id} className="p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={c.category === 'EXAM' ? 'oxblood' : c.category === 'ADMISSION' ? 'brass' : 'navy'}>
                          {c.category}
                        </Badge>
                        {c.isPinned && <Badge tone="forest">Pinned</Badge>}
                        {dateStr && (
                          <span className="text-xs text-muted">
                            {new Date(dateStr).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 font-serif text-2xl font-semibold text-navy">{title}</h3>
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink/85">
                        {body}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-10 border-t border-hairline bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-navy">
              {inst?.name || 'Centre for Advanced Studies'}, {inst?.city || 'Lucknow'}
            </p>
            <p>{inst?.address || inst?.university || 'Dr. A.P.J. Abdul Kalam Technical University'}</p>
          </div>
          <div className="flex flex-col sm:items-end">
            {inst?.contactEmail && <span>{inst.contactEmail}</span>}
            {inst?.contactPhone && <span>{inst.contactPhone}</span>}
          </div>
        </div>
      </footer>

      {/* Modal: Apply for Admission */}
      <Modal
        open={modal === 'apply'}
        title={t('applyAdmission')}
        onClose={() => setModal(null)}
        wide
      >
        {applySuccess ? (
          <div className="space-y-4">
            <Alert tone="success">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-medium">Application submitted successfully.</p>
                  <p className="mt-1">
                    Thank you, {applySuccess.applicantName}. Please retain your tracking code:
                  </p>
                  <p className="mt-2 inline-block border border-forest/30 bg-white px-3 py-1 font-mono text-base font-semibold tracking-wider text-navy">
                    {applySuccess.trackingCode}
                  </p>
                </div>
              </div>
            </Alert>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setTrackCode(applySuccess.trackingCode);
                  setModal('track');
                }}
              >
                Track Application
              </Button>
              <Button onClick={() => setModal(null)}>Close</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleApply} className="space-y-4">
            {applyError && <Alert tone="error">{applyError}</Alert>}
            {programs.length === 0 && (
              <Alert tone="info">
                No academic programs are currently open for admission. Please check back once administration publishes programs.
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Applicant Full Name" htmlFor="app-name" required>
                <input
                  id="app-name"
                  className={inputClass}
                  required
                  value={applyForm.applicantName}
                  onChange={(e) => setApplyForm({ ...applyForm, applicantName: e.target.value })}
                />
              </Field>
              <Field label="Email Address" htmlFor="app-email" required>
                <input
                  id="app-email"
                  type="email"
                  className={inputClass}
                  required
                  value={applyForm.email}
                  onChange={(e) => setApplyForm({ ...applyForm, email: e.target.value })}
                />
              </Field>
              <Field label="Phone Number" htmlFor="app-phone" required>
                <input
                  id="app-phone"
                  className={inputClass}
                  required
                  value={applyForm.phone}
                  onChange={(e) => setApplyForm({ ...applyForm, phone: e.target.value })}
                />
              </Field>
              <Field label="Date of Birth" htmlFor="app-dob" required>
                <input
                  id="app-dob"
                  type="date"
                  className={inputClass}
                  required
                  value={applyForm.dob}
                  onChange={(e) => setApplyForm({ ...applyForm, dob: e.target.value })}
                />
              </Field>
              <Field label="Parent / Guardian Name" htmlFor="app-guardian" required>
                <input
                  id="app-guardian"
                  className={inputClass}
                  required
                  value={applyForm.guardianName}
                  onChange={(e) => setApplyForm({ ...applyForm, guardianName: e.target.value })}
                />
              </Field>
              <Field label="Program Applied For" htmlFor="app-program" required>
                <select
                  id="app-program"
                  className={inputClass}
                  required
                  value={applyForm.programId}
                  onChange={(e) => setApplyForm({ ...applyForm, programId: e.target.value })}
                >
                  <option value="">Select a program</option>
                  {programs.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Highest Qualification" htmlFor="app-qual" required>
                <input
                  id="app-qual"
                  className={inputClass}
                  placeholder="e.g., B.Tech (CSE) / 10+2 PCM"
                  required
                  value={applyForm.qualification}
                  onChange={(e) => setApplyForm({ ...applyForm, qualification: e.target.value })}
                />
              </Field>
              <Field label="Percentage / Score (%)" htmlFor="app-pct" required>
                <input
                  id="app-pct"
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  className={inputClass}
                  required
                  value={applyForm.percentage}
                  onChange={(e) => setApplyForm({ ...applyForm, percentage: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Correspondence Address" htmlFor="app-addr" required>
              <textarea
                id="app-addr"
                rows={3}
                className={inputClass}
                required
                value={applyForm.address}
                onChange={(e) => setApplyForm({ ...applyForm, address: e.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModal(null)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={applyBusy || programs.length === 0}>
                {applyBusy ? 'Submitting...' : 'Submit Application'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Track Application */}
      <Modal
        open={modal === 'track'}
        title={t('trackApplication')}
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleTrack} className="space-y-4">
          {trackError && <Alert tone="error">{trackError}</Alert>}
          <Field label="Tracking Code" htmlFor="track-code" required>
            <input
              id="track-code"
              className={inputClass}
              placeholder="e.g., CAS-ADM-2026-0001"
              required
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
            />
          </Field>
          <Field label="Registered Email" htmlFor="track-email" required>
            <input
              id="track-email"
              type="email"
              className={inputClass}
              required
              value={trackEmail}
              onChange={(e) => setTrackEmail(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={trackBusy}>
              {trackBusy ? 'Checking...' : 'Check Status'}
            </Button>
          </div>
        </form>

        {trackResult && (
          <div className="mt-5 space-y-2 border-t border-hairline pt-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-muted">{trackResult.trackingCode}</span>
              <Badge tone={statusTone(trackResult.status)}>{trackResult.status}</Badge>
            </div>
            <p className="font-serif text-xl font-semibold text-navy">{trackResult.applicantName}</p>
            {trackResult.program?.name && (
              <p className="text-muted">
                Program: <span className="text-ink">{trackResult.program.name}</span>
              </p>
            )}
            {trackResult.remarks && (
              <div className="border border-hairline bg-paper p-3 text-xs text-ink">
                <span className="font-semibold text-navy">Remarks: </span>
                {trackResult.remarks}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Verify Document QR */}
      <Modal
        open={modal === 'verify'}
        title={t('verifyDocument')}
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleVerify} className="space-y-4">
          {verifyError && <Alert tone="error">{verifyError}</Alert>}
          <Field
            label="Credential ID or Signed QR Payload"
            htmlFor="verify-input"
            hint="Enter the credential ID printed on the document or paste the scanned JSON payload."
            required
          >
            <textarea
              id="verify-input"
              rows={3}
              className={inputClass}
              placeholder="CAS-CRED-... or { ... }"
              required
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModal(null)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={verifyBusy}>
              {verifyBusy ? 'Verifying...' : 'Verify Authenticity'}
            </Button>
          </div>
        </form>

        {verifyResult && (
          <div className="mt-5 space-y-3 border-t border-hairline pt-4">
            <Alert tone={verifyResult.valid ? 'success' : 'error'}>
              <span className="font-semibold">
                {verifyResult.valid ? t('verified') : t('tampered')}
              </span>
              {verifyResult.reason && <span className="ml-2 text-xs">{verifyResult.reason}</span>}
            </Alert>
            {verifyResult.credentialId && (
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <dt className="text-muted">Credential ID</dt>
                <dd className="font-mono text-navy">{verifyResult.credentialId}</dd>
                {verifyResult.docType && (
                  <>
                    <dt className="text-muted">Document Type</dt>
                    <dd className="text-ink">{verifyResult.docType}</dd>
                  </>
                )}
                {verifyResult.title && (
                  <>
                    <dt className="text-muted">Title</dt>
                    <dd className="text-ink">{verifyResult.title}</dd>
                  </>
                )}
                {verifyResult.subjectName && (
                  <>
                    <dt className="text-muted">Issued To</dt>
                    <dd className="text-ink">{verifyResult.subjectName}</dd>
                  </>
                )}
              </dl>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
