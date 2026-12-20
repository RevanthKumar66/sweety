import type {
  DailyReport,
  RangeReport,
  Reading,
  ReadingInput,
  ReadingList,
  ReportType,
  TimeSlot,
  User,
} from './types';
import { isTimeSlot } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export class NetworkError extends Error {
  constructor() {
    super('Couldn’t reach Sweety. Check your connection and try again.');
    this.name = 'NetworkError';
  }
}

let csrfToken: string | null = null;
let sessionGeneration = 0;
const unauthorizedListeners = new Set<(message: string) => void>();
const pendingControllers = new Set<AbortController>();

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getSessionGeneration(): number {
  return sessionGeneration;
}

export function invalidateSessionRequests(): void {
  sessionGeneration += 1;
  for (const controller of pendingControllers) {
    controller.abort();
  }
  pendingControllers.clear();
}

export function onUnauthorized(listener: (message: string) => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function notifyUnauthorized(message: string): void {
  for (const listener of unauthorizedListeners) {
    listener(message);
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim() === '') {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function errorFromBody(status: number, body: unknown): ApiError {
  if (isRecord(body) && isRecord(body.error)) {
    const code = readString(body.error.code) ?? 'REQUEST_FAILED';
    const message = readString(body.error.message) ?? 'The request could not be completed.';
    const fields: Record<string, string> = {};
    if (isRecord(body.error.fields)) {
      for (const [key, value] of Object.entries(body.error.fields)) {
        if (typeof value === 'string') {
          fields[key] = value;
        }
      }
    }
    return new ApiError(status, code, message, fields);
  }

  if (status === 503) {
    return new ApiError(status, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.');
  }
  return new ApiError(status, 'REQUEST_FAILED', 'The request could not be completed.');
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  csrf?: boolean;
  signal?: AbortSignal;
  retryCsrf?: boolean;
  notifyAuth?: boolean;
}

async function request(path: string, options: RequestOptions = {}): Promise<unknown> {
  const method = options.method ?? 'GET';
  const controller = new AbortController();
  pendingControllers.add(controller);

  const abortFromCaller = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', abortFromCaller, { once: true });
    }
  }

  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.csrf && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  const generation = sessionGeneration;

  try {
    let response: Response;
    try {
      response = await fetch(path, {
        method,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw error;
      }
      throw new NetworkError();
    }

    if (response.status === 204) {
      return null;
    }

    const body = await readJson(response);
    if (response.ok) {
      return body;
    }

    const apiError = errorFromBody(response.status, body);

    if (
      apiError.code === 'CSRF_FAILED' &&
      options.csrf &&
      options.retryCsrf !== false &&
      generation === sessionGeneration
    ) {
      const refreshed = await fetchCsrfToken();
      setCsrfToken(refreshed);
      return request(path, { ...options, retryCsrf: false, signal: options.signal });
    }

    if (
      response.status === 401 &&
      apiError.code === 'UNAUTHENTICATED' &&
      options.notifyAuth !== false &&
      generation === sessionGeneration
    ) {
      notifyUnauthorized(apiError.message);
    }

    throw apiError;
  } finally {
    pendingControllers.delete(controller);
    options.signal?.removeEventListener('abort', abortFromCaller);
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function parseUser(value: unknown): User {
  if (!isRecord(value)) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
  }
  const id = readString(value.id);
  const name = readString(value.name);
  const email = readString(value.email);
  if (!id || name === undefined || !email) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
  }
  return { id, name, email };
}

function parseReading(value: unknown): Reading {
  if (!isRecord(value)) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
  }
  const id = readString(value.id);
  const readingDate = readString(value.readingDate);
  const glucose = value.glucoseMgDl;
  if (
    !id ||
    !readingDate ||
    !isTimeSlot(value.timeSlot) ||
    typeof glucose !== 'number' ||
    !Number.isInteger(glucose)
  ) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
  }
  return { id, readingDate, timeSlot: value.timeSlot, glucoseMgDl: glucose };
}

function parseNullableNumber(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
}

function parseStatistics(value: Record<string, unknown>): {
  count: number;
  highest: number | null;
  lowest: number | null;
  average: string | null;
} {
  if (typeof value.count !== 'number' || !Number.isInteger(value.count)) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
  }
  if (value.average !== null && typeof value.average !== 'string') {
    throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
  }
  return {
    count: value.count,
    highest: parseNullableNumber(value.highest),
    lowest: parseNullableNumber(value.lowest),
    average: value.average,
  };
}

function unexpected(): never {
  throw new ApiError(500, 'INVALID_RESPONSE', 'The service returned an unexpected response.');
}

export async function fetchCsrfToken(signal?: AbortSignal): Promise<string> {
  const body = await request('/api/auth/csrf', { signal, notifyAuth: false });
  if (!isRecord(body) || typeof body.csrfToken !== 'string' || body.csrfToken === '') {
    return unexpected();
  }
  return body.csrfToken;
}

export async function fetchCurrentSession(signal?: AbortSignal): Promise<{
  user: User;
  csrfToken: string;
}> {
  const body = await request('/api/auth/me', { signal, notifyAuth: false });
  if (!isRecord(body) || typeof body.csrfToken !== 'string') {
    return unexpected();
  }
  return { user: parseUser(body.user), csrfToken: body.csrfToken };
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const body = await request('/api/auth/register', {
    method: 'POST',
    body: input,
    csrf: true,
    notifyAuth: false,
  });
  if (!isRecord(body)) {
    return unexpected();
  }
  return parseUser(body.user);
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<{ user: User; csrfToken: string }> {
  const body = await request('/api/auth/login', {
    method: 'POST',
    body: input,
    csrf: true,
    notifyAuth: false,
  });
  if (!isRecord(body) || typeof body.csrfToken !== 'string') {
    return unexpected();
  }
  return { user: parseUser(body.user), csrfToken: body.csrfToken };
}

export async function logoutAccount(): Promise<void> {
  await request('/api/auth/logout', { method: 'POST', csrf: true, notifyAuth: false });
}

export interface ReadingListParams {
  page?: number;
  pageSize?: number;
  from?: string;
  to?: string;
  timeSlot?: TimeSlot;
}

export async function listReadings(
  params: ReadingListParams,
  signal?: AbortSignal,
): Promise<ReadingList> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.timeSlot) query.set('timeSlot', params.timeSlot);
  const suffix = query.toString();
  const body = await request(`/api/readings${suffix ? `?${suffix}` : ''}`, { signal });
  if (
    !isRecord(body) ||
    !Array.isArray(body.items) ||
    typeof body.page !== 'number' ||
    typeof body.pageSize !== 'number' ||
    typeof body.totalItems !== 'number' ||
    typeof body.totalPages !== 'number'
  ) {
    return unexpected();
  }
  return {
    items: body.items.map(parseReading),
    page: body.page,
    pageSize: body.pageSize,
    totalItems: body.totalItems,
    totalPages: body.totalPages,
  };
}

export async function getReading(id: string, signal?: AbortSignal): Promise<Reading> {
  return parseReading(await request(`/api/readings/${encodeURIComponent(id)}`, { signal }));
}

export async function createReading(input: ReadingInput): Promise<Reading> {
  return parseReading(await request('/api/readings', { method: 'POST', body: input, csrf: true }));
}

export async function updateReading(id: string, input: ReadingInput): Promise<Reading> {
  return parseReading(
    await request(`/api/readings/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: input,
      csrf: true,
    }),
  );
}

export async function deleteReading(id: string): Promise<void> {
  await request(`/api/readings/${encodeURIComponent(id)}`, { method: 'DELETE', csrf: true });
}

export async function fetchDailyReport(date: string, signal?: AbortSignal): Promise<DailyReport> {
  const body = await request(`/api/reports/daily?date=${encodeURIComponent(date)}`, { signal });
  if (!isRecord(body) || typeof body.date !== 'string' || !Array.isArray(body.items)) {
    return unexpected();
  }
  return {
    date: body.date,
    ...parseStatistics(body),
    items: body.items.map(parseReading),
  };
}

export async function fetchRangeReport(
  type: Exclude<ReportType, 'daily'>,
  date: string,
  signal?: AbortSignal,
): Promise<RangeReport> {
  const path = type === 'monthly' ? '/api/reports/monthly' : '/api/reports/month-to-date';
  const body = await request(`${path}?date=${encodeURIComponent(date)}`, { signal });
  if (
    !isRecord(body) ||
    typeof body.from !== 'string' ||
    typeof body.to !== 'string' ||
    !Array.isArray(body.items)
  ) {
    return unexpected();
  }
  return {
    from: body.from,
    to: body.to,
    items: body.items.map(parseReading),
    ...parseStatistics(body),
  };
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await request('/api/auth/password', {
    method: 'POST',
    body: input,
    csrf: true,
    notifyAuth: false,
  });
}

export function userMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'INTERNAL_ERROR' || error.code === 'REQUEST_FAILED') {
      return fallback;
    }
    return error.message;
  }
  if (error instanceof NetworkError) {
    return error.message;
  }
  return fallback;
}
