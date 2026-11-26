import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AuthProviderInfo,
  AuthTokenResponse,
  AuthUserProfile,
  ProjectMembershipView,
} from '../types/auth';
import {
  apiFetch,
  apiJson,
  refreshAccessToken,
  setAccessToken,
  setOnSessionExpired,
} from './apiClient';

interface AuthContextValue {
  user: AuthUserProfile | null;
  loading: boolean;
  providerInfo: AuthProviderInfo | null;
  activeProject: ProjectMembershipView | null;
  setActiveProjectId: (projectId: string) => void;
  can: (permission: string, projectId?: string) => boolean;
  login: (email: string, password: string, totpCode?: string) => Promise<AuthUserProfile>;
  acceptInvite: (token: string, password: string, fullName?: string) => Promise<AuthUserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACTIVE_PROJECT_KEY = 'koralqa_active_project_id';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [providerInfo, setProviderInfo] = useState<AuthProviderInfo | null>(null);
  const [activeProjectId, setActiveProjectIdState] = useState<string>(
    () => localStorage.getItem(ACTIVE_PROJECT_KEY) || ''
  );

  const applyAuthenticatedUser = useCallback((profile: AuthUserProfile) => {
    setUser(profile);
    setActiveProjectIdState((prev) => {
      if (prev && profile.projects.some((p) => p.project_id === prev)) {
        return prev;
      }
      const firstId = profile.projects[0]?.project_id || '';
      if (firstId) localStorage.setItem(ACTIVE_PROJECT_KEY, firstId);
      return firstId;
    });
  }, []);

  const setActiveProjectId = useCallback((projectId: string) => {
    setActiveProjectIdState(projectId);
    localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await apiJson<AuthUserProfile>('/api/auth/me');
    applyAuthenticatedUser(profile);
  }, [applyAuthenticatedUser]);

  useEffect(() => {
    setOnSessionExpired(() => {
      setAccessToken(null);
      setUser(null);
    });
    return () => setOnSessionExpired(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const provRes = await fetch('/api/auth/provider');
        if (provRes.ok && active) {
          setProviderInfo(await provRes.json());
        }
      } catch {
        // ignore provider probe error
      }

      try {
        const token = await refreshAccessToken();
        if (token && active) {
          const meRes = await apiFetch('/api/auth/me', {}, false);
          if (meRes.ok && active) {
            const profile = (await meRes.json()) as AuthUserProfile;
            applyAuthenticatedUser(profile);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applyAuthenticatedUser]);

  const login = useCallback(
    async (email: string, password: string, totpCode?: string): Promise<AuthUserProfile> => {
      const data = await apiJson<AuthTokenResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          totp_code: totpCode?.trim() || null,
        }),
      });
      setAccessToken(data.access_token);
      applyAuthenticatedUser(data.user);
      return data.user;
    },
    [applyAuthenticatedUser]
  );

  const acceptInvite = useCallback(
    async (token: string, password: string, fullName?: string): Promise<AuthUserProfile> => {
      const data = await apiJson<AuthTokenResponse>('/api/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify({
          token,
          password,
          full_name: fullName?.trim() || null,
        }),
      });
      setAccessToken(data.access_token);
      applyAuthenticatedUser(data.user);
      return data.user;
    },
    [applyAuthenticatedUser]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' }, false);
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const activeProject = useMemo(() => {
    if (!user || user.projects.length === 0) return null;
    return (
      user.projects.find((p) => p.project_id === activeProjectId) ?? user.projects[0]
    );
  }, [user, activeProjectId]);

  const can = useCallback(
    (permission: string, projectId?: string): boolean => {
      if (!user) return false;
      const targetId = projectId ?? activeProject?.project_id;
      if (user.is_org_admin && user.org_permissions.includes(permission)) {
        return true;
      }
      if (targetId) {
        const membership = user.projects.find((p) => p.project_id === targetId);
        return Boolean(membership?.permissions.includes(permission));
      }
      return (
        user.org_permissions.includes(permission) ||
        user.projects.some((p) => p.permissions.includes(permission))
      );
    },
    [user, activeProject]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      providerInfo,
      activeProject,
      setActiveProjectId,
      can,
      login,
      acceptInvite,
      logout,
      refreshProfile,
    }),
    [user, loading, providerInfo, activeProject, setActiveProjectId, can, login, acceptInvite, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export const ProtectedRoute: React.FC<{
  permission?: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}> = ({ permission, fallback = null, children }) => {
  const { user, can } = useAuth();
  if (!user) return <>{fallback}</>;
  if (permission && !can(permission)) return <>{fallback}</>;
  return <>{children}</>;
};
