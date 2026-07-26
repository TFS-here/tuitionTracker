import { Student } from '../types';

export function formatRate(student: Student, currencySymbol: string): string {
  return student.rateType === 'flatMonthly'
    ? `${currencySymbol}${student.rate}/month`
    : `${currencySymbol}${student.rate}/class`;
}

// Returns null when there's nothing to show (e.g. legacy records saved
// before schedule tracking existed) — callers decide whether to render it.
export function formatSchedule(student: Student): string | null {
  if (student.rateType === 'flatMonthly') {
    return student.daysPerWeek ? `${student.daysPerWeek} days/week` : null;
  }
  return student.daysPerMonth ? `${student.daysPerMonth} days/month` : null;
}
