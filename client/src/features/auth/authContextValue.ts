import { createContext, useContext } from 'react';
import type { User } from '../../lib/types';

export type SessionStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'unavailable';

export interface AuthContextValue {
  status: SessionStatus;
  user: User | null;
  notice: string | null;
  setNotice: (notice: string | null) => void;
  restore: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  endSession: (message: string | null) => void;
  prepareAnonymousCsrf: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('Authentication context is unavailable.');
  }
  return value;
}
