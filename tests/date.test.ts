import { describe, expect, it } from 'vitest';
import {
  formatTimeLabel,
  isSameMonth,
  isSameYear,
  parseDateKey,
  toDateKey,
  toMonthKey,
  toTimeValue,
} from '../utils/date';
import { getNextStatus, normalizeAttendanceRecord } from '../utils/attendance';

describe('date helpers (timezone-safe local keys)', () => {
  it('formats local dates without UTC drift', () => {
    const localMidnight = new Date(2026, 0, 5, 0, 15, 0);
    expect(toDateKey(localMidnight)).toBe('2026-01-05');
    expect(toMonthKey(localMidnight)).toBe('2026-01');
  });

  it('parses and compares date keys accurately', () => {
    expect(parseDateKey('2026-12-19')).toEqual({ year: 2026, month: 11, day: 19 });
    expect(isSameMonth('2026-12-19', 2026, 11)).toBe(true);
    expect(isSameMonth('2026-12-19', 2026, 10)).toBe(false);
    expect(isSameYear('2026-12-19', 2026)).toBe(true);
    expect(isSameYear('2025-12-19', 2026)).toBe(false);
  });

  it('handles 12 AM and 12 PM conversions accurately', () => {
    expect(toTimeValue(12, 0, 'AM')).toBe('00:00');
    expect(toTimeValue(12, 30, 'PM')).toBe('12:30');
    expect(toTimeValue(5, 5, 'PM')).toBe('17:05');
    expect(formatTimeLabel('00:00')).toBe('12:00 AM');
    expect(formatTimeLabel('12:30')).toBe('12:30 PM');
    expect(formatTimeLabel('17:05')).toBe('5:05 PM');
  });
});

describe('attendance status helpers', () => {
  it('normalizes legacy status values', () => {
    expect(
      normalizeAttendanceRecord({ id: '1', studentId: 's', date: '2026-01-01', status: 'skipped' as any }).status
    ).toBe('mutualSkipped');
    expect(
      normalizeAttendanceRecord({ id: '2', studentId: 's', date: '2026-01-01', status: 'cancelled' as any }).status
    ).toBe('teacherCancelled');
  });

  it('cycles through all four statuses deterministically', () => {
    expect(getNextStatus(undefined)).toBe('taught');
    expect(getNextStatus('taught')).toBe('studentCancelled');
    expect(getNextStatus('studentCancelled')).toBe('teacherCancelled');
    expect(getNextStatus('teacherCancelled')).toBe('mutualSkipped');
    expect(getNextStatus('mutualSkipped')).toBe('taught');
  });
});
