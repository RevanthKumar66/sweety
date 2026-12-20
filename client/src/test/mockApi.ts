import { vi } from 'vitest';

export interface MockCall {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
}

export interface MockResponse {
  status?: number;
  body?: unknown;
  delay?: number;
}

type Handler = (call: MockCall) => MockResponse | Promise<MockResponse>;

export function jsonResponse(status: number, body?: unknown): Response {
  if (status === 204) {
    return new Response(null, { status });
  }
  return new Response(JSON.stringify(body ?? null), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function installFetch(handler: Handler): { calls: MockCall[] } {
  const calls: MockCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      let body: unknown;
      if (typeof init?.body === 'string') {
        body = JSON.parse(init.body) as unknown;
      }
      const call: MockCall = {
        url,
        method: init?.method ?? 'GET',
        headers: new Headers(init?.headers),
        body,
      };
      calls.push(call);

      if (init?.signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      const result = await new Promise<MockResponse>((resolve, reject) => {
        const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
        init?.signal?.addEventListener('abort', abort, { once: true });
        Promise.resolve(handler(call)).then(
          async (response) => {
            if (response.delay) {
              await new Promise((wait) => setTimeout(wait, response.delay));
            }
            init?.signal?.removeEventListener('abort', abort);
            if (init?.signal?.aborted) {
              abort();
              return;
            }
            resolve(response);
          },
          (error: unknown) => reject(error),
        );
      });

      return jsonResponse(result.status ?? 200, result.body);
    }),
  );
  return { calls };
}

export const user = { id: '1', name: 'Demo Patient', email: 'demo@example.com' };

export function unauthorized() {
  return {
    status: 401,
    body: { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } },
  };
}

export function sessionResponse() {
  return { status: 200, body: { user, csrfToken: 'session-csrf' } };
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
) {
  return {
    status,
    body: { error: { code, message, ...(fields ? { fields } : {}) } },
  };
}

export const emptyDaily = {
  date: '2026-12-20',
  count: 0,
  highest: null,
  lowest: null,
  average: null,
  items: [],
};

export function emptyList() {
  return { items: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0 };
}

export function setPath(path: string) {
  window.history.replaceState(null, '', path);
}
