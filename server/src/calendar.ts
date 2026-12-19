export function kolkataCalendarDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addCalendarDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const shifted = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + days));
  return shifted.toISOString().slice(0, 10);
}

interface CalendarParts {
  year: number;
  month: number;
  day: number;
}

function parseIsoParts(isoDate: string): CalendarParts {
  return {
    year: Number(isoDate.slice(0, 4)),
    month: Number(isoDate.slice(5, 7)),
    day: Number(isoDate.slice(8, 10)),
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

export function firstDayOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 8)}01`;
}

export function lastDayOfMonth(isoDate: string): string {
  const { year, month } = parseIsoParts(isoDate);
  return formatIsoDate(year, month, daysInMonth(year, month));
}

export function firstDayOfPreviousMonth(isoDate: string): string {
  const { year, month } = parseIsoParts(isoDate);
  if (month === 1) {
    return formatIsoDate(year - 1, 12, 1);
  }
  return formatIsoDate(year, month - 1, 1);
}

export function lastDayOfPreviousMonth(isoDate: string): string {
  return lastDayOfMonth(firstDayOfPreviousMonth(isoDate));
}

export interface InclusiveDateRange {
  from: string;
  to: string;
}

export function dailyRange(isoDate: string): InclusiveDateRange {
  return { from: isoDate, to: isoDate };
}

export function monthToDateRange(isoDate: string): InclusiveDateRange {
  return { from: firstDayOfMonth(isoDate), to: isoDate };
}

export function previousMonthRange(isoDate: string): InclusiveDateRange | undefined {
  const from = firstDayOfPreviousMonth(isoDate);
  if (from.startsWith('0000-')) {
    return undefined;
  }
  return { from, to: lastDayOfMonth(from) };
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoCalendarDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
  );
}

export function isFutureCalendarDate(isoDate: string, today: string): boolean {
  return isoDate > today;
}
