'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api-config';
import { authGet, authPost, closeSession, onSessionClosedElsewhere, openSession, resumeSession } from '@/lib/session';
import type { AuthErrorKey, AuthResult, LoginRequest, MfaChallenge, RegisterRequest, User } from '@/types/auth';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  /** vrai seulement au chargement de la page, le temps de retrouver la session */
  isInitializing: boolean;
  /** étape du code e-mail en cours ; le mot de passe n'est jamais conservé */
  mfaChallenge: MfaChallenge | null;
  login: (credentials: LoginRequest) => Promise<AuthResult>;
  verifyMfa: (code: string) => Promise<AuthResult>;
  resendMfa: () => Promise<AuthResult>;
  cancelMfa: () => void;
  register: (data: RegisterRequest) => Promise<AuthResult>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Traduit une erreur d'appel ; `denied` : sens d'un 400/401 pour cet appel. */
export function authFailure(error: unknown, denied: AuthErrorKey): Extract<AuthResult, { ok: false }> {
  const status = error instanceof ApiError ? error.status : -1;
  const key: AuthErrorKey =
    status === 0 ? 'networkError' : status === 429 ? 'tooManyAttempts' : status === 400 || status === 401 ? denied : 'unexpected';
  return { ok: false, error: key, fields: error instanceof ApiError ? error.fields : null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isInitializing, setInitializing] = useState(true);
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallenge | null>(null);

  useEffect(() => {
    let alive = true;
    resumeSession()
      .then((ok) => (ok ? authGet<User>('/auth/users/me/') : null))
      .then((me) => alive && setUser(me))
      .catch(() => {
        // API injoignable : la session n'est pas effacée, elle reviendra au prochain chargement
      })
      .finally(() => alive && setInitializing(false));
    const off = onSessionClosedElsewhere(() => setUser(null));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const enter = useCallback(async (access: string) => {
    openSession(access);
    setUser(await authGet<User>('/auth/users/me/'));
    setMfaChallenge(null);
  }, []);

  const login = useCallback(
    async (credentials: LoginRequest): Promise<AuthResult> => {
      try {
        const r = await authPost<MfaChallenge | { access: string }>('/auth/jwt/create/', credentials);
        if ('mfa_required' in r) {
          setMfaChallenge(r);
          return { ok: true, mfa: true };
        }
        await enter(r.access);
        return { ok: true };
      } catch (error) {
        return authFailure(error, 'invalidCredentials');
      }
    },
    [enter],
  );

  const verifyMfa = useCallback(
    async (code: string): Promise<AuthResult> => {
      if (!mfaChallenge) return { ok: false, error: 'sessionExpired' };
      try {
        const { access } = await authPost<{ access: string }>('/auth/jwt/verify-code/', { mfa_token: mfaChallenge.mfa_token, code });
        await enter(access);
        return { ok: true };
      } catch (error) {
        return authFailure(error, 'invalidCode');
      }
    },
    [enter, mfaChallenge],
  );

  const resendMfa = useCallback(async (): Promise<AuthResult> => {
    if (!mfaChallenge) return { ok: false, error: 'sessionExpired' };
    try {
      setMfaChallenge(await authPost<MfaChallenge>('/auth/jwt/resend-code/', { mfa_token: mfaChallenge.mfa_token }));
      return { ok: true };
    } catch (error) {
      return authFailure(error, 'sessionExpired');
    }
  }, [mfaChallenge]);

  const register = useCallback(async (data: RegisterRequest): Promise<AuthResult> => {
    try {
      await authPost('/auth/users/', data);
      return { ok: true };
    } catch (error) {
      return authFailure(error, 'unexpected');
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setMfaChallenge(null);
    void closeSession();
  }, []);

  const cancelMfa = useCallback(() => setMfaChallenge(null), []);

  const value = useMemo<AuthContextType>(
    () => ({ user, isAuthenticated: !!user, isInitializing, mfaChallenge, login, verifyMfa, resendMfa, cancelMfa, register, logout }),
    [user, isInitializing, mfaChallenge, login, verifyMfa, resendMfa, cancelMfa, register, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth doit être utilisé dans un AuthProvider');
  return context;
}
