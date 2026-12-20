import { currentPath } from '../../lib/navigation';
import { isTimeSlot, type TimeSlot } from '../../lib/types';
import { isCalendarDate } from '../../lib/dates';

export function addReadingHref(
  options: { date?: string; slot?: TimeSlot; returnTo?: string } = {},
): string {
  const params = new URLSearchParams();
  if (options.date && isCalendarDate(options.date)) {
    params.set('date', options.date);
  }
  if (options.slot && isTimeSlot(options.slot)) {
    params.set('slot', options.slot);
  }
  params.set('return', options.returnTo ?? currentPath());
  return `/readings/new?${params.toString()}`;
}

export function editReadingHref(id: string, returnTo?: string): string {
  const params = new URLSearchParams();
  params.set('return', returnTo ?? currentPath());
  return `/readings/${encodeURIComponent(id)}/edit?${params.toString()}`;
}
