import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  IndianRupee,
  Megaphone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ROLE_MAP, type Permission } from '@cas-erp/shared';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Badge, Card, EmptyState, PageHeader, StatCard } from '../components/UI';

interface DashboardResponse {
  metrics?: {
    users?: number;
    students?: number;
    faculty?: number;
    departments?: number;
    programs?: number;
    courses?: number;
    offerings?: number;
    pendingAdmissions?: number;
    publishedCirculars?: number;
    unpaidInvoices?: number;
    myOfferings?: number;
    myEnrollments?: number;
  };
  counts?: {
    users?: number;
    students?: number;
    faculty?: number;
    departments?: number;
    programs?: number;
    courses?: number;
    offerings?: number;
    admissionsPending?: number;
    circulars?: number;
    unpaidInvoices?: number;
    outstandingFees?: number;
    attendanceSessions?: number;
  };
  recentCirculars?: Array<{
    _id: string;
    titleEn: string;
    titleHi?: string;
    category: string;
    isPinned?: boolean;
    publishedAt?: string;
    createdAt?: string;
  }>;
  self?: {
    attendancePercent?: number;
    enrolledCourses?: number;
    feeDue?: number;
    publishedResults?: number;
  };
}

interface QuickLink {
  label: string;
  to: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  perms: Permission[];
}

const QUICK_LINKS: QuickLink[] = [
  {
    label: 'Users & Roles',
    to: '/app/users',
    description: 'Manage accounts and directory',
    icon: Users,
    perms: ['users:read'],
  },
  {
    label: 'Admissions',
    to: '/app/admissions',
    description: 'Review and convert applicants',
    icon: GraduationCap,
    perms: ['admissions:read'],
  },
  {
    label: 'Academic Setup',
    to: '/app/academics',
    description: 'Departments, programs & courses',
    icon: BookOpen,
    perms: ['academic:read'],
  },
  {
    label: 'Timetable',
    to: '/app/timetable',
    description: 'Weekly schedule & conflict guard',
    icon: CalendarDays,
    perms: ['timetable:read'],
  },
  {
    label: 'Attendance',
    to: '/app/attendance',
    description: 'Mark or review class attendance',
    icon: ClipboardCheck,
    perms: ['attendance:read', 'attendance:self'],
  },
  {
    label: 'Fees & Ledger',
    to: '/app/fees',
    description: 'Invoices, receipts & journal',
    icon: IndianRupee,
    perms: ['fees:read', 'fees:self'],
  },
  {
    label: 'Examinations',
    to: '/app/exams',
    description: 'Schedules, marks & results',
    icon: FileText,
    perms: ['exams:read', 'results:self'],
  },
  {
    label: 'Circulars',
    to: '/app/circulars',
    description: 'Bilingual institutional notices',
    icon: Megaphone,
    perms: ['circulars:read'],
  },
  {
    label: 'RBAC Matrix',
    to: '/app/roles',
    description: 'Configure role permissions',
    icon: ShieldCheck,
    perms: ['roles:manage'],
  },
];

export const DashboardPage: React.FC = () => {
  const { user, institution, hasPermission } = useAuth();
  const { lang, t } = useI18n();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<DashboardResponse>('/api/admin/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const roleMeta = user ? ROLE_MAP[user.roleCode] : null;
  const m = data?.metrics;
  const counts = {
    users: m?.users ?? data?.counts?.users ?? 0,
    students: m?.students ?? data?.counts?.students ?? 0,
    faculty: m?.faculty ?? data?.counts?.faculty ?? 0,
    departments: m?.departments ?? data?.counts?.departments ?? 0,
    programs: m?.programs ?? data?.counts?.programs ?? 0,
    courses: m?.courses ?? data?.counts?.courses ?? 0,
    offerings: m?.offerings ?? data?.counts?.offerings ?? 0,
    admissionsPending: m?.pendingAdmissions ?? data?.counts?.admissionsPending ?? 0,
    circulars: m?.publishedCirculars ?? data?.counts?.circulars ?? 0,
  };
  const circulars = data?.recentCirculars || [];
  const permittedLinks = QUICK_LINKS.filter((l) => hasPermission(...l.perms));

  return (
    <div>
      <PageHeader
        eyebrow={institution?.academicYear ? `Session ${institution.academicYear}` : t('overview')}
        title={`Welcome, ${user?.name || ''}`}
        subtitle={
          roleMeta
            ? `${lang === 'hi' ? roleMeta.labelHi : roleMeta.labelEn} — ${roleMeta.description}`
            : undefined
        }
      />

      {error && (
        <div className="mb-6">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {/* Metrics */}
      {user?.roleCode === 'STUDENT' || user?.roleCode === 'PARENT' ? (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Enrolled Courses"
            value={loading ? '—' : data?.self?.enrolledCourses ?? 0}
          />
          <StatCard
            label="Attendance"
            value={
              loading ? '—' : data?.self?.attendancePercent != null ? `${data.self.attendancePercent}%` : '—'
            }
            hint={`Threshold: ${institution?.attendanceThreshold ?? 75}%`}
          />
          <StatCard
            label="Outstanding Fee"
            value={loading ? '—' : `₹${(data?.self?.feeDue ?? 0).toLocaleString('en-IN')}`}
          />
          <StatCard
            label="Published Results"
            value={loading ? '—' : data?.self?.publishedResults ?? 0}
          />
        </div>
      ) : (
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Students" value={loading ? '—' : counts.students ?? 0} hint={`${counts.users ?? 0} total accounts`} />
          <StatCard label="Faculty" value={loading ? '—' : counts.faculty ?? 0} hint={`${counts.departments ?? 0} ${counts.departments === 1 ? 'department' : 'departments'}`} />
          <StatCard label="Programs & Courses" value={loading ? '—' : `${counts.programs ?? 0} / ${counts.courses ?? 0}`} hint={`${counts.offerings ?? 0} active offerings`} />
          <StatCard label="Pending Admissions" value={loading ? '—' : counts.admissionsPending ?? 0} hint={`${counts.circulars ?? 0} published circulars`} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Quick Actions */}
        <div className="lg:col-span-2">
          <h2 className="mb-3 font-serif text-2xl font-semibold text-navy">Quick Access</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {permittedLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group flex items-center justify-between border border-hairline bg-white p-4 transition-colors hover:border-navy"
                >
                  <div className="flex items-start gap-3">
                    <div className="border border-hairline bg-paper p-2 text-brass group-hover:border-navy/20 group-hover:text-navy">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-navy">{item.label}</p>
                      <p className="text-xs text-muted">{item.description}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-navy" />
                </Link>
              );
            })}
          </div>
        </div>

        {/* Recent Circulars */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-2xl font-semibold text-navy">Recent Circulars</h2>
            <Link to="/app/circulars" className="text-xs text-brass hover:underline">
              View all
            </Link>
          </div>
          {circulars.length === 0 ? (
            <EmptyState
              title="No circulars yet"
              description="Published notices and orders will appear here."
            />
          ) : (
            <Card className="divide-y divide-hairline">
              {circulars.map((c) => (
                <div key={c._id} className="p-4">
                  <div className="mb-1 flex items-center gap-2">
                    <Badge tone={c.category === 'EXAM' ? 'oxblood' : 'navy'}>{c.category}</Badge>
                    {c.isPinned && <Badge tone="forest">Pinned</Badge>}
                  </div>
                  <p className="font-serif text-lg font-semibold leading-snug text-navy">
                    {lang === 'hi' && c.titleHi ? c.titleHi : c.titleEn}
                  </p>
                  {(c.publishedAt || c.createdAt) && (
                    <p className="mt-1 text-[11px] text-muted">
                      {new Date(c.publishedAt || c.createdAt || '').toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  )}
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
