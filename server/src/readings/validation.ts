import { isFutureCalendarDate, isIsoCalendarDate } from '../calendar.js';
import { READING_MESSAGES } from './messages.js';
import { isTimeSlot, type TimeSlot } from './slots.js';

export interface ReadingInput {
  readingDate: string;
  timeSlot: TimeSlot;
  glucoseMgDl: number;
}

export interface ReadingListQuery {
  page: number;
  pageSize: number;
  from?: string;
  to?: string;
  timeSlot?: TimeSlot;
}

export interface ValidationFailure {
  message: string;
  fields: Record<string, string>;
}

const BIGINT_MAX = '9223372036854775807';
const POSITIVE_INT = /^[1-9][0-9]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstQueryValue(value: unknown): string | undefined | 'invalid' {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value === 'string') {
    return value;
  }
  return 'invalid';
}

function parsePositiveInt(raw: string | undefined, fallback: number): number | undefined {
  if (raw === undefined) {
    return fallback;
  }
  if (raw.trim() === '' || !POSITIVE_INT.test(raw)) {
    return undefined;
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    return undefined;
  }
  return parsed;
}

export function parseReadingId(raw: string | undefined): string | undefined {
  if (!raw || !POSITIVE_INT.test(raw)) {
    return undefined;
  }
  if (raw.length > BIGINT_MAX.length || (raw.length === BIGINT_MAX.length && raw > BIGINT_MAX)) {
    return undefined;
  }
  return raw;
}

function parseGlucose(value: unknown, fields: Record<string, string>): number | undefined {
  if (value === undefined || value === null) {
    fields.glucoseMgDl = READING_MESSAGES.glucoseRequired;
    return undefined;
  }

  if (typeof value !== 'number' || !Number.isInteger(value) || value < 40 || value > 600) {
    fields.glucoseMgDl = READING_MESSAGES.glucoseInvalid;
    return undefined;
  }

  return value;
}

function parseReadingDate(
  value: unknown,
  today: string,
  fields: Record<string, string>,
): string | undefined {
  if (typeof value !== 'string' || !isIsoCalendarDate(value)) {
    fields.readingDate = READING_MESSAGES.dateInvalid;
    return undefined;
  }
  if (isFutureCalendarDate(value, today)) {
    fields.readingDate = READING_MESSAGES.dateFuture;
    return undefined;
  }
  return value;
}

function parseSlot(value: unknown, fields: Record<string, string>): TimeSlot | undefined {
  if (value === undefined || value === null || value === '') {
    fields.timeSlot = READING_MESSAGES.slotRequired;
    return undefined;
  }
  if (!isTimeSlot(value)) {
    fields.timeSlot = READING_MESSAGES.slotInvalid;
    return undefined;
  }
  return value;
}

export function parseReadingBody(body: unknown, today: string): ReadingInput | ValidationFailure {
  if (!isRecord(body)) {
    return { message: 'Request body must be a JSON object.', fields: {} };
  }

  const fields: Record<string, string> = {};
  const readingDate = parseReadingDate(body.readingDate, today, fields);
  const timeSlot = parseSlot(body.timeSlot, fields);
  const glucoseMgDl = parseGlucose(body.glucoseMgDl, fields);

  if (Object.keys(fields).length > 0 || !readingDate || !timeSlot || glucoseMgDl === undefined) {
    const message =
      fields.glucoseMgDl ??
      fields.readingDate ??
      fields.timeSlot ??
      'Request body must be a JSON object.';
    return { message, fields };
  }

  return { readingDate, timeSlot, glucoseMgDl };
}

export function parseReadingListQuery(
  query: Record<string, unknown>,
): ReadingListQuery | ValidationFailure {
  const fields: Record<string, string> = {};
  const pageRaw = firstQueryValue(query.page);
  const pageSizeRaw = firstQueryValue(query.pageSize);
  const fromRaw = firstQueryValue(query.from);
  const toRaw = firstQueryValue(query.to);
  const slotRaw = firstQueryValue(query.timeSlot);

  if (
    pageRaw === 'invalid' ||
    pageSizeRaw === 'invalid' ||
    fromRaw === 'invalid' ||
    toRaw === 'invalid' ||
    slotRaw === 'invalid'
  ) {
    return { message: READING_MESSAGES.invalidQuery, fields: {} };
  }

  const page = parsePositiveInt(pageRaw, 1);
  const pageSize = parsePositiveInt(pageSizeRaw, 20);
  if (page === undefined) {
    fields.page = READING_MESSAGES.invalidPage;
  }
  if (pageSize === undefined || pageSize > 50) {
    fields.pageSize = READING_MESSAGES.invalidPageSize;
  }

  let from: string | undefined;
  let to: string | undefined;
  if (fromRaw !== undefined) {
    if (fromRaw.trim() === '' || !isIsoCalendarDate(fromRaw)) {
      fields.from = READING_MESSAGES.dateInvalid;
    } else {
      from = fromRaw;
    }
  }
  if (toRaw !== undefined) {
    if (toRaw.trim() === '' || !isIsoCalendarDate(toRaw)) {
      fields.to = READING_MESSAGES.dateInvalid;
    } else {
      to = toRaw;
    }
  }
  if (from && to && from > to) {
    fields.from = READING_MESSAGES.invalidRange;
  }

  let timeSlot: TimeSlot | undefined;
  if (slotRaw !== undefined) {
    if (slotRaw.trim() === '' || !isTimeSlot(slotRaw)) {
      fields.timeSlot = READING_MESSAGES.slotInvalid;
    } else {
      timeSlot = slotRaw;
    }
  }

  if (Object.keys(fields).length > 0 || page === undefined || pageSize === undefined) {
    const message =
      fields.page ??
      fields.pageSize ??
      fields.from ??
      fields.to ??
      fields.timeSlot ??
      READING_MESSAGES.invalidQuery;
    return { message, fields };
  }

  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) {
    return {
      message: READING_MESSAGES.invalidPage,
      fields: { page: READING_MESSAGES.invalidPage },
    };
  }

  return { page, pageSize, from, to, timeSlot };
}

export function isValidationFailure(
  value: ReadingInput | ReadingListQuery | ValidationFailure,
): value is ValidationFailure {
  return 'fields' in value;
}
