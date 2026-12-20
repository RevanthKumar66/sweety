import * as z from 'zod';
import { AUTH_MESSAGES } from './messages.js';
import { unicodeLength, utf8ByteLength } from './crypto.js';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ValidationFailure {
  message: string;
  fields: Record<string, string>;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validateEmail(
  raw: string | undefined,
  fields: Record<string, string>,
): string | undefined {
  if (raw === undefined || raw.trim() === '') {
    fields.email = AUTH_MESSAGES.emailRequired;
    return undefined;
  }

  const email = normalizeEmail(raw);
  if (email.length > 320 || !emailPattern.test(email) || !z.email().safeParse(email).success) {
    fields.email = AUTH_MESSAGES.emailInvalid;
    return undefined;
  }

  return email;
}

function validatePassword(
  raw: string | undefined,
  fields: Record<string, string>,
  requiredMessage: string,
  fieldName = 'password',
): string | undefined {
  if (raw === undefined || raw === '') {
    fields[fieldName] = requiredMessage;
    return undefined;
  }

  if (unicodeLength(raw) < 8) {
    fields[fieldName] = AUTH_MESSAGES.passwordMin;
    return undefined;
  }

  if (utf8ByteLength(raw) > 72) {
    fields[fieldName] = AUTH_MESSAGES.passwordMaxBytes;
    return undefined;
  }

  return raw;
}

export function parseRegisterBody(body: unknown): RegisterInput | ValidationFailure {
  if (!isRecord(body)) {
    return { message: AUTH_MESSAGES.invalidBody, fields: {} };
  }

  const fields: Record<string, string> = {};
  const rawName = readString(body.name);
  const name = rawName?.trim() ?? '';
  if (rawName === undefined || name === '') {
    fields.name = AUTH_MESSAGES.nameRequired;
  } else if (unicodeLength(name) > 100) {
    fields.name = AUTH_MESSAGES.nameLength;
  }

  const email = validateEmail(readString(body.email), fields);
  const password = validatePassword(
    readString(body.password),
    fields,
    AUTH_MESSAGES.passwordRequired,
  );

  if (Object.keys(fields).length > 0 || !email || password === undefined || name === '') {
    const first = fields.name ?? fields.email ?? fields.password ?? AUTH_MESSAGES.invalidBody;
    return { message: first, fields };
  }

  return { name, email, password };
}

export function parseLoginBody(body: unknown): LoginInput | ValidationFailure {
  if (!isRecord(body)) {
    return { message: AUTH_MESSAGES.invalidBody, fields: {} };
  }

  const fields: Record<string, string> = {};
  const email = validateEmail(readString(body.email), fields);
  const password = readString(body.password);
  if (password === undefined || password === '') {
    fields.password = AUTH_MESSAGES.passwordRequired;
  }

  if (Object.keys(fields).length > 0 || !email || password === undefined) {
    const first = fields.email ?? fields.password ?? AUTH_MESSAGES.invalidBody;
    return { message: first, fields };
  }

  return { email, password };
}

export interface PasswordChangeInput {
  currentPassword: string;
  newPassword: string;
}

export function parsePasswordChangeBody(body: unknown): PasswordChangeInput | ValidationFailure {
  if (!isRecord(body)) {
    return { message: AUTH_MESSAGES.invalidBody, fields: {} };
  }

  const fields: Record<string, string> = {};
  const currentPassword = readString(body.currentPassword);
  if (currentPassword === undefined || currentPassword === '') {
    fields.currentPassword = 'Current password is required.';
  }

  const newPassword = validatePassword(
    readString(body.newPassword),
    fields,
    'New password is required.',
    'newPassword',
  );

  if (
    Object.keys(fields).length > 0 ||
    currentPassword === undefined ||
    newPassword === undefined
  ) {
    const first = fields.currentPassword ?? fields.newPassword ?? AUTH_MESSAGES.invalidBody;
    return { message: first, fields };
  }

  return { currentPassword, newPassword };
}

export function isValidationFailure(
  value: RegisterInput | LoginInput | PasswordChangeInput | ValidationFailure,
): value is ValidationFailure {
  return 'fields' in value;
}
