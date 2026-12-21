import { describe, expect, it } from 'vitest';
import {
  buildViewerMonthlySeries,
  getRecentStatuses,
  isGrantPaidForMonth,
  resolveOverallPaymentStatus,
  summarizeAttendanceStatuses,
  ViewerAttendanceItem,
} from '../utils/viewerSummary';

const sample: ViewerAttendanceItem[] = [
  { id: '1', date: '2026-11-05', status: 'taught' },
  { id: '2', date: '2026-12-01', status: 'taught' },
  { id: '3', date: '2026-12-03', status: 'studentCancelled' },
  { id: '4', date: '2026-12-07', status: 'teacherCancelled' },
  { id: '5', date: '2026-12-10', status: 'mutualSkipped' },
  { id: '6', date: '2026-12-15', status: 'taught' },
];

describe('viewerSummary helpers', () => {
  it('summarizes all 4 statuses and computes billable attendance rate', () => {
    const dec = sample.filter((item) => item.date.startsWith('2026-12'));
    expect(summarizeAttendanceStatuses(dec)).toEqual({
      total: 5,
      taught: 2,
      studentCancelled: 1,
      teacherCancelled: 1,
      mutualSkipped: 1,
      billable: 3,
      ratePercent: 60,
    });
    expect(summarizeAttendanceStatuses([]).ratePercent).toBeNull();
  });

  it('builds chronological 6-month series and oldest-to-newest recent dots', () => {
    const series = buildViewerMonthlySeries(sample, new Date(2026, 11, 20), 6);
    expect(series).toHaveLength(6);
    expect(series[4].key).toBe('2026-11');
    expect(series[4].taught).toBe(1);
    expect(series[5].key).toBe('2026-12');
    expect(series[5].isCurrent).toBe(true);
    expect(series[5].total).toBe(5);
    expect(series[5].other).toBe(2);

    expect(getRecentStatuses(sample, 4)).toEqual([
      'studentCancelled',
      'teacherCancelled',
      'mutualSkipped',
      'taught',
    ]);
  });

  it('resolves per-grant and overall monthly payment states', () => {
    expect(
      isGrantPaidForMonth({
        paymentsShared: false,
        payments: [],
        monthKey: '2026-12',
        studentIds: ['s1'],
      })
    ).toBe('hidden');
    expect(
      isGrantPaidForMonth({
        paymentsShared: true,
        payments: [{ id: 's1_2026-12', studentId: 's1', month: '2026-12', paidAt: '2026-12-10' }],
        monthKey: '2026-12',
        studentIds: ['s1'],
      })
    ).toBe('paid');
    expect(
      isGrantPaidForMonth({
        paymentsShared: true,
        payments: [{ id: 's1_2026-12', studentId: 's1', month: '2026-12', paidAt: '2026-12-10' }],
        monthKey: '2026-12',
        studentIds: ['s1', 's2'],
      })
    ).toBe('pending');

    expect(resolveOverallPaymentStatus(['hidden', 'hidden'])).toBe('hidden');
    expect(resolveOverallPaymentStatus(['hidden', 'paid'])).toBe('paid');
    expect(resolveOverallPaymentStatus(['paid', 'pending'])).toBe('pending');
  });
});
