import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Receipt,
  Settings,
  Shield,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import type { Permission } from '@cas-erp/shared';
import { ROLE_MAP } from '@cas-erp/shared';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  perms?: Permission[];
}

interface NavGroup {
  titleKey: string;
  items: NavItem[];
}

export const AppShell: React.FC = () => {
  const { user, institution, hasPermission, logout } = useAuth();
  const { lang, toggleLang, t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();

  const groups: NavGroup[] = [
    {
      titleKey: 'overview',
      items: [
        { to: '/app', labelKey: 'dashboard', icon: LayoutDashboard },
        { to: '/app/circulars', labelKey: 'circulars', icon: FileText, perms: ['circulars:read'] },
      ],
    },
    {
      titleKey: 'administration',
      items: [
        { to: '/app/users', labelKey: 'users', icon: Users, perms: ['users:read'] },
        { to: '/app/roles', labelKey: 'rolesMatrix', icon: Shield, perms: ['roles:manage'] },
        { to: '/app/admissions', labelKey: 'admissions', icon: ClipboardList, perms: ['admissions:read'] },
        { to: '/app/academics', labelKey: 'academics', icon: GraduationCap, perms: ['academic:read'] },
      ],
    },
    {
      titleKey: 'academicOps',
      items: [
        { to: '/app/timetable', labelKey: 'timetable', icon: Calendar, perms: ['timetable:read'] },
        {
          to: '/app/attendance',
          labelKey: 'attendance',
          icon: CheckSquare,
          perms: ['attendance:read', 'attendance:write', 'attendance:self'],
        },
        { to: '/app/lms', labelKey: 'lms', icon: BookOpen, perms: ['lms:read'] },
      ],
    },
    {
      titleKey: 'financeOps',
      items: [
        {
          to: '/app/fees',
          labelKey: 'fees',
          icon: Receipt,
          perms: ['fees:read', 'fees:write', 'fees:self'],
        },
        {
          to: '/app/exams',
          labelKey: 'exams',
          icon: FileSpreadsheet,
          perms: ['exams:read', 'marks:write', 'marks:verify', 'results:self'],
        },
        { to: '/app/qr', labelKey: 'qrVerify', icon: QrCode, perms: ['qr:verify', 'qr:issue'] },
      ],
    },
    {
      titleKey: 'governance',
      items: [
        { to: '/app/reports', labelKey: 'reports', icon: FileSpreadsheet, perms: ['reports:read'] },
        { to: '/app/audit', labelKey: 'auditLogs', icon: ShieldCheck, perms: ['audit:view'] },
        { to: '/app/settings', labelKey: 'settings', icon: Settings, perms: ['settings:manage'] },
        { to: '/app/profile', labelKey: 'profile', icon: User },
      ],
    },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const roleMeta = user ? ROLE_MAP[user.roleCode] : null;
  const roleLabel = roleMeta ? (lang === 'hi' ? roleMeta.labelHi : roleMeta.labelEn) : '';

  const SidebarContent = (
    <div className="flex h-full flex-col bg-navy text-paper">
      <div className="border-b border-white/10 px-5 py-5">
        <Link to="/app" className="block" onClick={() => setDrawerOpen(false)}>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-light">
            {institution?.shortName || 'CAS'} · AKTU
          </p>
          <p className="mt-1 font-serif text-xl font-semibold leading-tight text-paper">
            {t('brandTitle')}
          </p>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {groups.map((group) => {
          const visible = group.items.filter(
            (item) => !item.perms || hasPermission(...item.perms)
          );
          if (visible.length === 0) return null;
          return (
            <div key={group.titleKey} className="mb-5">
              <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/45">
                {t(group.titleKey)}
              </p>
              <div className="flex flex-col gap-0.5">
                {visible.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/app'}
                      onClick={() => setDrawerOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 border-l-2 px-2.5 py-2 text-[13px] transition-colors ${
                          isActive
                            ? 'border-brass bg-white/10 font-medium text-paper'
                            : 'border-transparent text-paper/75 hover:bg-white/5 hover:text-paper'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t(item.labelKey)}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3.5 text-xs">
        <p className="truncate font-medium text-paper">{user?.name}</p>
        <p className="truncate text-[11px] text-brass-light">{roleLabel}</p>
        <div className="mt-2.5 flex items-center gap-2">
          <Link
            to="/"
            className="flex flex-1 items-center justify-center gap-1 border border-white/15 px-2 py-1.5 text-[11px] text-paper/80 hover:bg-white/10"
          >
            <Globe className="h-3.5 w-3.5" />
            {t('portal')}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex flex-1 items-center justify-center gap-1 border border-white/15 px-2 py-1.5 text-[11px] text-paper/80 hover:bg-oxblood hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t('signOut')}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-paper">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{SidebarContent}</div>
          <button
            type="button"
            className="flex-1 bg-navy/40"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          />
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="absolute right-4 top-4 bg-white p-1.5 text-navy"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-hairline bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="p-1.5 text-navy lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden text-xs font-medium tracking-wide text-muted sm:inline">
              {institution?.name || t('brandTitle')} · {institution?.academicYear || ''}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleLang}
              className="border border-hairline px-2.5 py-1 text-xs font-medium text-navy hover:bg-stone"
            >
              {t('languageToggle')}
            </button>
            <span className="hidden border-l border-hairline pl-3 text-xs text-muted sm:inline">
              {roleLabel}
            </span>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
