import { AttendanceStatus, PaymentRecord } from '../types';
import { buildMonthKey } from './ledger';

export interface ViewerAttendanceItem {
  id: string;
  date: string;
  status: AttendanceStatus;
}

export interface ViewerStatusSummary {
  total: number;
  taught: number;
  studentCancelled: number;
  teacherCancelled: number;
  mutualSkipped: number;
  billable: number;
  ratePercent: number | null;
}

export interface MonthlyAttendancePoint {
  key: string;
  shortLabel: string;
  longLabel: string;
  taught: number;
  studentCancelled: number;
  other: number;
  total: number;
  isCurrent: boolean;
}

export function summarizeAttendanceStatuses(
  items: readonly ViewerAttendanceItem[]
): ViewerStatusSummary {
  let taught = 0;
  let studentCancelled = 0;
  let teacherCancelled = 0;
  let mutualSkipped = 0;

  for (const item of items) {
    if (item.status === 'taught') taught += 1;
    else if (item.status === 'studentCancelled') studentCancelled += 1;
    else if (item.status === 'teacherCancelled') teacherCancelled += 1;
    else mutualSkipped += 1;
  }

  const total = taught + studentCancelled + teacherCancelled + mutualSkipped;
  const billable = taught + studentCancelled;
  const ratePercent = total > 0 ? Math.round((billable / total) * 100) : null;

  return {
    total,
    taught,
    studentCancelled,
    teacherCancelled,
    mutualSkipped,
    billable,
    ratePercent,
  };
}

export function buildViewerMonthlySeries(
  items: readonly ViewerAttendanceItem[],
  anchorDate: Date,
  count = 6
): MonthlyAttendancePoint[] {
  const currentKey = buildMonthKey(anchorDate.getFullYear(), anchorDate.getMonth());
  const series: MonthlyAttendancePoint[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - offset, 1);
    const key = buildMonthKey(d.getFullYear(), d.getMonth());
    const monthItems = items.filter((item) => item.date.startsWith(key));
    const summary = summarizeAttendanceStatuses(monthItems);

    series.push({
      key,
      shortLabel: d.toLocaleDateString('en-US', { month: 'short' }),
      longLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      taught: summary.taught,
      studentCancelled: summary.studentCancelled,
      other: summary.teacherCancelled + summary.mutualSkipped,
      total: summary.total,
      isCurrent: key === currentKey,
    });
  }

  return series;
}

export function getRecentStatuses(
  items: readonly ViewerAttendanceItem[],
  limit = 5
): AttendanceStatus[] {
  return items
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit)
    .reverse()
    .map((item) => item.status);
}

export function isGrantPaidForMonth(params: {
  paymentsShared: boolean;
  payments: readonly PaymentRecord[];
  monthKey: string;
  studentIds: readonly string[];
}): 'hidden' | 'paid' | 'pending' {
  const { paymentsShared, payments, monthKey, studentIds } = params;
  if (!paymentsShared) return 'hidden';
  if (studentIds.length === 0) return 'pending';

  const paidIds = new Set(
    payments.filter((p) => p.month === monthKey).map((p) => p.studentId)
  );
  const allPaid = studentIds.every((id) => paidIds.has(id));
  return allPaid ? 'paid' : 'pending';
}

export function resolveOverallPaymentStatus(
  states: ReadonlyArray<'hidden' | 'paid' | 'pending'>
): 'hidden' | 'paid' | 'pending' {
  const visible = states.filter((s) => s !== 'hidden');
  if (visible.length === 0) return 'hidden';
  return visible.every((s) => s === 'paid') ? 'paid' : 'pending';
}
