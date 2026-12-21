import { Student } from '../types';
import { WEEKDAY_SHORT_NAMES, formatTimeLabel } from './date';

export function formatRate(student: Student, currencySymbol: string): string {
  if (student.rateType === 'perClass') {
    return `${currencySymbol}${student.rate}/class`;
  }
  return `${currencySymbol}${student.rate}/month`;
}

export function formatMoney(amount: number, currencySymbol: string = ''): string {
  if (!Number.isFinite(amount)) return `${currencySymbol}0`;
  const isInteger = Math.round(amount) === amount;
  const formatted = isInteger
    ? amount.toLocaleString('en-US')
    : amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currencySymbol}${formatted}`;
}

// Returns null when there's nothing to show (e.g. legacy records saved
// before schedule tracking existed) — callers decide whether to render it.
export function formatSchedule(
  student: Pick<Student, 'rateType' | 'daysPerWeek' | 'daysPerMonth'>
): string | null {
  if (student.rateType === 'flatMonthly') {
    return student.daysPerWeek ? `${student.daysPerWeek} days/week` : null;
  }
  return student.daysPerMonth ? `${student.daysPerMonth} days/month` : null;
}

// The actual weekly meeting schedule — 'Mon 5:00 PM · Wed 7:30 PM'. Days with
// no time set render as just the day name, since the time is optional. Same
// null contract as formatSchedule above: callers decide whether to render.
export function formatWeeklySchedule(student: Student): string | null {
  if (!student.scheduleDays?.length) return null;

  return [...student.scheduleDays]
    .sort((a, b) => a - b)
    .map((day) => {
      const time = student.scheduleTimes?.[String(day)];
      return time
        ? `${WEEKDAY_SHORT_NAMES[day]} ${formatTimeLabel(time)}`
        : WEEKDAY_SHORT_NAMES[day];
    })
    .join(' · ');
}

// The time for one specific weekday, already formatted — null when that day
// isn't scheduled or has no time set.
export function formatDayTime(student: Student, weekday: number): string | null {
  const time = student.scheduleTimes?.[String(weekday)];
  return time ? formatTimeLabel(time) : null;
}
