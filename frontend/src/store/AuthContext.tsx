import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { LoginRequest, RegisterInviteRequest, UpdateProfileRequest, UserProfile } from '@shared/api-contract';
import { api } from '@/services/api';
import { getAuthToken, setAuthToken } from '@/lib/tokenStorage';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (req: LoginRequest) => Promise<void>;
  registerInvite: (req: RegisterInviteRequest) => Promise<void>;
  updateProfile: (req: UpdateProfileRequest) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    await setAuthToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = await getAuthToken();
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      try {
        const me = await api.getMe();
        if (active) setUser(me);
      } catch {
        await setAuthToken(null);
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const onUnauthorized = () => {
      logout();
    };
    window.addEventListener('sotien:unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('sotien:unauthorized', onUnauthorized);
    };
  }, [logout]);

  const login = async (req: LoginRequest) => {
    const res = await api.login(req);
    await setAuthToken(res.token);
    setUser(res.user);
  };

  const registerInvite = async (req: RegisterInviteRequest) => {
    const res = await api.registerInvite(req);
    await setAuthToken(res.token);
    setUser(res.user);
  };

  const updateProfile = async (req: UpdateProfileRequest) => {
    const updated = await api.updateMe(req);
    setUser(updated);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, registerInvite, updateProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
