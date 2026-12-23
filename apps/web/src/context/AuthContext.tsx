import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, setCsrfToken } from '../lib/api';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  userType: 'ADMIN' | 'STAFF' | 'CUSTOMER';
  roleSlug: string | null;
  roleName: string | null;
  staffProfileId: string | null;
  mustChangePassword: boolean;
  permissions: string[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (name: string, email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (code: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ data: { user: AuthUser } }>('/auth/me', {}, true);
      setUser(res.data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ data: { user: AuthUser; csrfToken: string } }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      false
    );
    setCsrfToken(res.data.csrfToken);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await apiRequest<{ data: { user: AuthUser; csrfToken: string } }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify({ name, email, password }) },
      false
    );
    setCsrfToken(res.data.csrfToken);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    await apiRequest('/auth/logout', { method: 'POST' }, false).catch(() => {});
    setCsrfToken(null);
    setUser(null);
  };

  const hasPermission = (code: string) => {
    if (!user) return false;
    if (user.userType === 'ADMIN') return true;
    return user.permissions.includes(code);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
