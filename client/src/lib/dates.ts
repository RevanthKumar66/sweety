const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function kolkataToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isCalendarDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
  );
}

export function formatDisplayDate(value: string): string {
  const match = ISO_DATE.exec(value);
  if (!match || !isCalendarDate(value)) {
    return value;
  }

  const day = Number(match[3]);
  const month = MONTHS[Number(match[2]) - 1] ?? match[2];
  return `${day} ${month} ${match[1]}`;
}

export function formatDisplayRange(from: string, to: string): string {
  if (from === to) {
    return formatDisplayDate(from);
  }

  const fromMatch = ISO_DATE.exec(from);
  const toMatch = ISO_DATE.exec(to);
  if (
    fromMatch &&
    toMatch &&
    fromMatch[1] === toMatch[1] &&
    fromMatch[2] === toMatch[2] &&
    isCalendarDate(from) &&
    isCalendarDate(to)
  ) {
    const month = MONTHS[Number(fromMatch[2]) - 1] ?? fromMatch[2];
    return `${Number(fromMatch[3])}–${Number(toMatch[3])} ${month} ${fromMatch[1]}`;
  }

  return `${formatDisplayDate(from)} – ${formatDisplayDate(to)}`;
}
