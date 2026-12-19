import { slotLabel, type TimeSlot } from './slots.js';

export const READING_MESSAGES = {
  glucoseRequired: 'Value is required.',
  glucoseInvalid: 'Value must be a whole number between 40 and 600.',
  dateInvalid: 'Enter a valid date.',
  dateFuture: 'Date cannot be in the future.',
  slotRequired: 'Select a time slot.',
  slotInvalid: 'Select a valid time slot.',
  dailyLimit: 'Maximum four readings per day.',
  notFound: 'The requested resource was not found.',
  invalidPage: 'Enter a valid page.',
  invalidPageSize: 'Enter a valid page size.',
  invalidRange: 'The start date must be on or before the end date.',
  invalidQuery: 'Enter valid list filters.',
  invalidId: 'The requested resource was not found.',
} as const;

export function duplicateSlotMessage(slot: TimeSlot): string {
  return `A reading already exists for ${slotLabel(slot)} on this date.`;
}
