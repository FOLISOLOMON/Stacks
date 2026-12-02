/**
 * Local calendar date string in YYYY-MM-DD format.
 */
export function toDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse 'YYYY-MM-DD' into a UTC midnight timestamp (ms) so calendar day diffs
 * are unaffected by DST or local timezone shifts.
 */
function parseDateUtcMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date string: ${dateStr}. Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return Date.UTC(year, month, day);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Calendar days elapsed from `fromDate` to `toDate` (toDate - fromDate).
 * Same date -> 0; next day -> 1; earlier toDate -> negative.
 */
export function daysBetween(fromDate: string, toDate: string): number {
  const diffMs = parseDateUtcMs(toDate) - parseDateUtcMs(fromDate);
  return Math.round(diffMs / MS_PER_DAY);
}

/**
 * Add `days` calendar days to a 'YYYY-MM-DD' date string.
 */
export function addDays(dateStr: string, days: number): string {
  const ms = parseDateUtcMs(dateStr) + days * MS_PER_DAY;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Human-readable date label (e.g. "Dec 10, 2026").
 */
export function formatDisplayDate(dateStr: string): string {
  const ms = parseDateUtcMs(dateStr);
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Parse 'YYYY-MM-DD' into a local Date object for DateTimePicker.
 */
export function dateStringToLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}
