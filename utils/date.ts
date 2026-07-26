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
