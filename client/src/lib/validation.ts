import { isCalendarDate, kolkataToday } from './dates';
import { isTimeSlot, type TimeSlot } from './types';

export const MESSAGES = {
  glucoseRequired: 'Value is required.',
  glucoseInvalid: 'Value must be a whole number between 40 and 600.',
  dateInvalid: 'Enter a valid date.',
  dateFuture: 'Date cannot be in the future.',
  slotRequired: 'Select a time slot.',
  slotInvalid: 'Select a valid time slot.',
  invalidRange: 'The start date must be on or before the end date.',
  nameRequired: 'Name is required.',
  nameLength: 'Name must be between 1 and 100 characters.',
  emailRequired: 'Email is required.',
  emailInvalid: 'Enter a valid email address.',
  passwordRequired: 'Password is required.',
  passwordMin: 'Password must be at least 8 characters.',
  passwordMaxBytes: 'Password must be at most 72 UTF-8 bytes.',
} as const;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(value: string): string | undefined {
  const name = value.trim();
  if (name === '') {
    return MESSAGES.nameRequired;
  }
  if (Array.from(name).length > 100) {
    return MESSAGES.nameLength;
  }
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  const email = value.trim().toLowerCase();
  if (email === '') {
    return MESSAGES.emailRequired;
  }
  if (email.length > 320 || !emailPattern.test(email)) {
    return MESSAGES.emailInvalid;
  }
  return undefined;
}

export function validatePassword(value: string, enforceMinimum: boolean): string | undefined {
  if (value === '') {
    return MESSAGES.passwordRequired;
  }
  if (enforceMinimum && Array.from(value).length < 8) {
    return MESSAGES.passwordMin;
  }
  if (new TextEncoder().encode(value).length > 72) {
    return MESSAGES.passwordMaxBytes;
  }
  return undefined;
}

export function validateGlucose(raw: string): string | undefined {
  if (raw.trim() === '') {
    return MESSAGES.glucoseRequired;
  }
  if (!/^[0-9]+$/.test(raw.trim())) {
    return MESSAGES.glucoseInvalid;
  }
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value < 40 || value > 600) {
    return MESSAGES.glucoseInvalid;
  }
  return undefined;
}

export function validateReadingDate(value: string, today = kolkataToday()): string | undefined {
  if (!isCalendarDate(value)) {
    return MESSAGES.dateInvalid;
  }
  if (value > today) {
    return MESSAGES.dateFuture;
  }
  return undefined;
}

export function validateSlot(value: string): value is TimeSlot {
  return isTimeSlot(value);
}
