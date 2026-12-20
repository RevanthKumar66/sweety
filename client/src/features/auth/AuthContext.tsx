import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ApiError,
  fetchCurrentSession,
  fetchCsrfToken,
  invalidateSessionRequests,
  loginAccount,
  logoutAccount,
  onUnauthorized,
  registerAccount,
  setCsrfToken,
} from '../../lib/api';
import type { User } from '../../lib/types';
import { AuthContext, type AuthContextValue, type SessionStatus } from './authContextValue';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('checking');
  const [user, setUser] = useState<User | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const userRef = useRef<User | null>(null);
  const restoreId = useRef(0);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearPrivateState = useCallback((message: string | null) => {
    invalidateSessionRequests();
    setCsrfToken(null);
    setUser(null);
    userRef.current = null;
    setStatus('unauthenticated');
    setNotice(message);
  }, []);

  const [restoreAttempt, setRestoreAttempt] = useState(0);

  const restore = useCallback(async () => {
    setStatus('checking');
    setRestoreAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const requestId = ++restoreId.current;
    let active = true;
    fetchCurrentSession()
      .then((session) => {
        if (!active || requestId !== restoreId.current) {
          return;
        }
        setCsrfToken(session.csrfToken);
        setUser(session.user);
        setStatus('authenticated');
        setNotice(null);
      })
      .catch((error: unknown) => {
        if (!active || requestId !== restoreId.current) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          setCsrfToken(null);
          setUser(null);
          setStatus('unauthenticated');
          if (error.message === 'Your session has expired. Sign in again.') {
            setNotice(error.message);
          }
          return;
        }
        setStatus('unavailable');
      });
    return () => {
      active = false;
    };
  }, [restoreAttempt]);

  useEffect(() => {
    return onUnauthorized((message) => {
      if (!userRef.current) {
        return;
      }
      const expired =
        message === 'Your session has expired. Sign in again.'
          ? message
          : 'Your session has expired. Sign in again.';
      clearPrivateState(expired);
    });
  }, [clearPrivateState]);

  const prepareAnonymousCsrf = useCallback(async () => {
    const token = await fetchCsrfToken();
    setCsrfToken(token);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session = await loginAccount({ email, password });
    invalidateSessionRequests();
    setCsrfToken(session.csrfToken);
    setUser(session.user);
    userRef.current = session.user;
    setNotice(null);
    setStatus('authenticated');
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    await registerAccount({ name, email, password });
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        throw error;
      }
    }
    clearPrivateState(null);
  }, [clearPrivateState]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      notice,
      setNotice,
      restore,
      login,
      register,
      logout,
      endSession: clearPrivateState,
      prepareAnonymousCsrf,
    }),
    [
      status,
      user,
      notice,
      restore,
      login,
      register,
      logout,
      clearPrivateState,
      prepareAnonymousCsrf,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
