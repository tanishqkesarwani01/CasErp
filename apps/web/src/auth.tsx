import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Permission, RoleCode } from '@cas-erp/shared';
import { apiFetch, getAccessToken, setAccessToken } from './api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  roleCode: RoleCode;
  permissions: Permission[];
  phone?: string;
  rollNo?: string | null;
  employeeId?: string | null;
  departmentId?: string | null;
  programId?: string | null;
  semesterNumber?: number | null;
  section?: string;
}

export interface InstitutionInfo {
  name: string;
  shortName: string;
  university: string;
  city: string;
  academicYear: string;
  attendanceThreshold: number;
  sessionIdleMinutes: number;
  address?: string;
  contactEmail?: string;
  contactPhone?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  institution: InstitutionInfo | null;
  needsSetup: boolean;
  loading: boolean;
  hasPermission: (...perms: Permission[]) => boolean;
  refreshStatus: () => Promise<void>;
  login: (email: string, password: string, roleCode?: RoleCode) => Promise<AuthUser>;
  logout: () => Promise<void>;
  completeSetup: (accessToken: string, user: AuthUser) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [institution, setInstitution] = useState<InstitutionInfo | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshStatus = useCallback(async () => {
    try {
      const status = await apiFetch<{ needsSetup: boolean; institution: InstitutionInfo | null }>(
        '/api/auth/setup-status',
        { skipAuth: true }
      );
      setNeedsSetup(status.needsSetup);
      setInstitution(status.institution);

      if (status.needsSetup) {
        setUser(null);
        setAccessToken(null);
        return;
      }

      if (getAccessToken()) {
        try {
          const me = await apiFetch<{ user: AuthUser }>('/api/auth/me');
          setUser(me.user);
        } catch {
          setUser(null);
          setAccessToken(null);
        }
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const onExpired = () => {
      setAccessToken(null);
      setUser(null);
    };
    window.addEventListener('cas:session-expired', onExpired);
    return () => window.removeEventListener('cas:session-expired', onExpired);
  }, []);

  const hasPermission = useCallback(
    (...perms: Permission[]) => {
      if (!user) return false;
      if (user.roleCode === 'SUPER_ADMIN') return true;
      return perms.some((p) => user.permissions.includes(p));
    },
    [user]
  );

  const login = async (email: string, password: string, roleCode?: RoleCode): Promise<AuthUser> => {
    const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(roleCode ? { roleCode } : {}) }),
      skipAuth: true,
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
  };

  const completeSetup = async (accessToken: string, createdUser: AuthUser) => {
    setAccessToken(accessToken);
    setUser(createdUser);
    setNeedsSetup(false);
    await refreshStatus();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        institution,
        needsSetup,
        loading,
        hasPermission,
        refreshStatus,
        login,
        logout,
        completeSetup,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
