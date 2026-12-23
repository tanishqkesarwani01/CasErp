import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { AppShell } from './components/Layout';
import { PublicPortalPage } from './pages/PublicPortalPage';
import { SetupWizardPage } from './pages/SetupWizardPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { RolesPage } from './pages/RolesPage';
import { CircularsPage } from './pages/CircularsPage';
import { AdmissionsPage } from './pages/AdmissionsPage';
import { AcademicsPage } from './pages/AcademicsPage';
import { TimetablePage } from './pages/TimetablePage';
import { AttendancePage } from './pages/AttendancePage';
import { FeesPage } from './pages/FeesPage';
import { ExamsPage } from './pages/ExamsPage';
import { LmsPage } from './pages/LmsPage';
import { QrPage } from './pages/QrPage';
import { ReportsPage } from './pages/ReportsPage';
import { AuditPage } from './pages/AuditPage';
import { SettingsPage } from './pages/SettingsPage';
import { ProfilePage } from './pages/ProfilePage';

const FullPageLoader: React.FC = () => (
  <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-muted">
    Loading Centre for Advanced Studies ERP...
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, needsSetup, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (needsSetup) return <Navigate to="/setup" replace />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export default function App() {
  const { needsSetup, loading } = useAuth();
  if (loading) return <FullPageLoader />;

  return (
    <Routes>
      <Route path="/" element={<PublicPortalPage />} />
      <Route
        path="/setup"
        element={needsSetup ? <SetupWizardPage /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/login"
        element={needsSetup ? <Navigate to="/setup" replace /> : <LoginPage />}
      />
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="circulars" element={<CircularsPage />} />
        <Route path="admissions" element={<AdmissionsPage />} />
        <Route path="academics" element={<AcademicsPage />} />
        <Route path="timetable" element={<TimetablePage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="fees" element={<FeesPage />} />
        <Route path="exams" element={<ExamsPage />} />
        <Route path="lms" element={<LmsPage />} />
        <Route path="qr" element={<QrPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
