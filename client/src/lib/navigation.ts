import { useSyncExternalStore } from 'react';

export interface LocationState {
  pathname: string;
  search: string;
}

const listeners = new Set<() => void>();
let current: LocationState = readLocation();

function readLocation(): LocationState {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
  };
}

function emit(): void {
  current = readLocation();
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', listenerFromBrowser);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener('popstate', listenerFromBrowser);
    }
  };
}

function listenerFromBrowser(): void {
  emit();
}

function getSnapshot(): LocationState {
  const pathname = window.location.pathname;
  const search = window.location.search;
  if (pathname !== current.pathname || search !== current.search) {
    current = { pathname, search };
  }
  return current;
}

export function useLocation(): LocationState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export const AUTH_EMAIL_STATE_KEY = 'sweetyAuthEmail';

export function readAuthEmailFromHistory(): string {
  const state: unknown = window.history.state;
  if (!state || typeof state !== 'object') return '';
  const value = (state as Record<string, unknown>)[AUTH_EMAIL_STATE_KEY];
  return typeof value === 'string' ? value : '';
}

function historyStateWithEmail(email: string | undefined): unknown {
  const current: unknown = window.history.state;
  const base =
    current && typeof current === 'object' ? { ...(current as Record<string, unknown>) } : {};
  if (email === undefined) {
    delete base[AUTH_EMAIL_STATE_KEY];
  } else {
    base[AUTH_EMAIL_STATE_KEY] = email;
  }
  return base;
}

export function replaceAuthEmailInHistory(email: string | undefined): void {
  window.history.replaceState(
    historyStateWithEmail(email),
    '',
    `${window.location.pathname}${window.location.search}${window.location.hash}`,
  );
}

export function navigate(
  to: string,
  options: { replace?: boolean; authEmail?: string } = {},
): void {
  const url = new URL(to, window.location.origin);
  const next = `${url.pathname}${url.search}${url.hash}`;
  const existing = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const state = historyStateWithEmail(options.authEmail);
  if (next === existing && !options.replace) {
    if (options.authEmail !== undefined) {
      window.history.replaceState(state, '', next);
    }
    emit();
    return;
  }
  if (options.replace) {
    window.history.replaceState(state, '', next);
  } else {
    window.history.pushState(state, '', next);
  }
  emit();
  if (typeof window.scrollTo === 'function' && !navigator.userAgent.includes('jsdom')) {
    window.scrollTo({ top: 0 });
  }
}

export function currentPath(): string {
  return `${window.location.pathname}${window.location.search}`;
}

export function safeReturnPath(value: string | null, fallback: string): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return fallback;
  }
  const pathname = value.split('?')[0] ?? value;
  if (pathname === '/login' || pathname === '/register' || pathname === '/account/password') {
    return fallback;
  }
  return value;
}

export function syncLocationFromBrowser(): void {
  emit();
}
