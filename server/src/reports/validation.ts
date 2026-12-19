import { isFutureCalendarDate, isIsoCalendarDate } from '../calendar.js';
import { REPORT_MESSAGES } from './messages.js';

export interface ReportDateQuery {
  date: string;
}

export interface ValidationFailure {
  message: string;
  fields: Record<string, string>;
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

export function parseReportDateQuery(
  query: Record<string, unknown>,
  today: string,
): ReportDateQuery | ValidationFailure {
  const dateRaw = firstQueryValue(query.date);
  if (dateRaw === undefined || dateRaw === 'invalid' || dateRaw.trim() === '') {
    return {
      message: REPORT_MESSAGES.dateInvalid,
      fields: { date: REPORT_MESSAGES.dateInvalid },
    };
  }
  if (!isIsoCalendarDate(dateRaw)) {
    return {
      message: REPORT_MESSAGES.dateInvalid,
      fields: { date: REPORT_MESSAGES.dateInvalid },
    };
  }
  if (isFutureCalendarDate(dateRaw, today)) {
    return {
      message: REPORT_MESSAGES.dateFuture,
      fields: { date: REPORT_MESSAGES.dateFuture },
    };
  }
  return { date: dateRaw };
}

export function isValidationFailure(
  value: ReportDateQuery | ValidationFailure,
): value is ValidationFailure {
  return 'fields' in value;
}
