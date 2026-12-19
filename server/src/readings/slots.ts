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

export const SLOT_ORDER_SQL = `CASE time_slot
  WHEN 'morning_fasting' THEN 1
  WHEN 'after_breakfast' THEN 2
  WHEN 'after_lunch' THEN 3
  WHEN 'after_dinner' THEN 4
END`;

export function isTimeSlot(value: unknown): value is TimeSlot {
  return typeof value === 'string' && (TIME_SLOTS as readonly string[]).includes(value);
}

export function slotLabel(slot: TimeSlot): string {
  return SLOT_LABELS[slot];
}
