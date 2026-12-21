/**
 * We store dates as plain 'YYYY-MM-DD' strings (matching what
 * react-native-calendars uses for markedDates). These helpers convert
 * to/from that format using LOCAL calendar components only.
 *
 * Deliberately not using `date.toISOString().split('T')[0]` — that
 * converts through UTC first, which silently shifts the date by one day
 * for any timezone ahead of UTC (e.g. a class taught at local midnight
 * could get logged as the previous day). Always go through these helpers
 * instead of touching Date/ISOString conversions directly.
 */

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// 'YYYY-MM' — used for payment records, which track paid/pending per
// student per month rather than per exact day.
export function toMonthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateKey.split('-').map(Number);
  return { year, month: month - 1, day }; // month is 0-indexed to match Date
}

export function isSameMonth(dateKey: string, year: number, month: number): boolean {
  const parsed = parseDateKey(dateKey);
  return parsed.year === year && parsed.month === month;
}

export function isSameYear(dateKey: string, year: number): boolean {
  return parseDateKey(dateKey).year === year;
}

/**
 * Class times follow the same plain-string rule as dates above: stored as
 * 'HH:mm' in 24-hour form, never as a Date. That keeps them free of any
 * timezone/DST conversion, and makes lexicographic string order identical to
 * chronological order — so sorting a day's classes is just a string compare.
 */

// Short weekday names, index 0 = Sunday to match Date#getDay().
export const WEEKDAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAY_FULL_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function parseTimeValue(hhmm: string): { hour: number; minute: number } {
  const [hour, minute] = hhmm.split(':').map(Number);
  return { hour, minute };
}

// Builds an 'HH:mm' value from the three wheel columns. hour12 is 1–12.
export function toTimeValue(hour12: number, minute: number, meridiem: 'AM' | 'PM'): string {
  // 12 AM is hour 0 and 12 PM is hour 12 — the two cases plain arithmetic
  // gets wrong if you just add 12 for PM.
  let hour = hour12 % 12;
  if (meridiem === 'PM') hour += 12;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// '17:00' -> '5:00 PM'. Deliberately not toLocaleTimeString: that varies by
// device locale, which would make the same class read differently on two
// phones and break the fixed-width layout in the report.
export function formatTimeLabel(hhmm: string): string {
  const { hour, minute } = parseTimeValue(hhmm);
  const meridiem = hour < 12 ? 'AM' : 'PM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${meridiem}`;
}
