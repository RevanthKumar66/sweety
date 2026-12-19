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

export function firstDayOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 8)}01`;
}

export function firstDayOfPreviousMonth(isoDate: string): string {
  const [year, month] = isoDate.split('-').map(Number);
  const previous = new Date(Date.UTC(year ?? 0, (month ?? 1) - 2, 1));
  return previous.toISOString().slice(0, 10);
}
