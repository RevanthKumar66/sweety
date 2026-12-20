export const TIME_SLOTS = [
  'morning_fasting',
  'after_breakfast',
  'after_lunch',
  'after_dinner',
] as const;

export type TimeSlot = (typeof TIME_SLOTS)[number];

export const SLOT_LABELS: Record<TimeSlot, string> = {
  morning_fasting: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Reading {
  id: string;
  readingDate: string;
  timeSlot: TimeSlot;
  glucoseMgDl: number;
}

export interface ReadingList {
  items: Reading[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ReportStatistics {
  count: number;
  highest: number | null;
  lowest: number | null;
  average: string | null;
}

export interface DailyReport extends ReportStatistics {
  date: string;
  items: Reading[];
}

export interface RangeReport extends ReportStatistics {
  from: string;
  to: string;
  items: Reading[];
}

export type ReportType = 'daily' | 'month-to-date' | 'monthly';

export interface ReadingInput {
  readingDate: string;
  timeSlot: TimeSlot;
  glucoseMgDl: number;
}

export function isTimeSlot(value: unknown): value is TimeSlot {
  return typeof value === 'string' && (TIME_SLOTS as readonly string[]).includes(value);
}

export function slotLabel(slot: TimeSlot): string {
  return SLOT_LABELS[slot];
}
