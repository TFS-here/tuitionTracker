import {
  GroupAttendanceRecord,
  GroupStudent,
  MemberAttendanceStatus,
  PaymentRecord,
  StudentGroup,
} from '../types';
import { computeGroupMemberEarningsForMonth } from './earnings';
import { buildMonthKey } from './ledger';

export function cycleMemberAttendanceStatus(
  current: MemberAttendanceStatus | undefined | null
): MemberAttendanceStatus | null {
  if (current === 'present') return 'absent';
  if (current === 'absent') return null;
  return 'present';
}

export function getMonthAttendanceRecords(
  records: readonly GroupAttendanceRecord[],
  monthKey: string
): GroupAttendanceRecord[] {
  return records
    .filter((record) => record.date.startsWith(monthKey))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function getMemberMonthAttendanceCounts(
  monthRecords: readonly GroupAttendanceRecord[],
  memberId: string
): { present: number; absent: number; untaken: number; total: number } {
  let present = 0;
  let absent = 0;
  let untaken = 0;

  for (const record of monthRecords) {
    const status = record.memberAttendance?.[memberId];
    if (status === 'present') present += 1;
    else if (status === 'absent') absent += 1;
    else untaken += 1;
  }

  return { present, absent, untaken, total: monthRecords.length };
}

export interface MonthDescriptor {
  year: number;
  month: number; // 0-indexed
  monthKey: string;
  shortLabel: string;
  longLabel: string;
}

export function getRecentMonths(anchorDate: Date, count = 6): MonthDescriptor[] {
  const result: MonthDescriptor[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - offset, 1);
    result.push({
      year: d.getFullYear(),
      month: d.getMonth(),
      monthKey: buildMonthKey(d.getFullYear(), d.getMonth()),
      shortLabel: d.toLocaleDateString('en-US', { month: 'short' }),
      longLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    });
  }
  return result;
}

export interface GroupPaymentMatrixCell {
  monthKey: string;
  amount: number;
  paid: boolean;
  isLegacy: boolean;
}

export interface GroupPaymentMatrixRow {
  member: GroupStudent;
  cells: GroupPaymentMatrixCell[];
  paidCount: number;
  dueCount: number;
  collected: number;
  pending: number;
}

export function buildGroupPaymentMatrix(params: {
  group: StudentGroup;
  members: readonly GroupStudent[];
  records: readonly GroupAttendanceRecord[];
  payments: readonly PaymentRecord[];
  months: readonly MonthDescriptor[];
}): {
  rows: GroupPaymentMatrixRow[];
  totalCollected: number;
  totalPending: number;
  totalPaidCells: number;
  totalDueCells: number;
} {
  const { group, members, records, payments, months } = params;

  let totalCollected = 0;
  let totalPending = 0;
  let totalPaidCells = 0;
  let totalDueCells = 0;

  const rows: GroupPaymentMatrixRow[] = members.map((member) => {
    let paidCount = 0;
    let dueCount = 0;
    let collected = 0;
    let pending = 0;

    const cells: GroupPaymentMatrixCell[] = months.map((m) => {
      const payment = payments.find(
        (p) => p.studentId === member.id && p.month === m.monthKey
      );
      const isPaid = Boolean(payment);
      const computed = computeGroupMemberEarningsForMonth(
        group,
        member,
        group.id,
        records as GroupAttendanceRecord[],
        m.year,
        m.month
      );
      const amount =
        isPaid && payment?.amountPaid !== undefined ? payment.amountPaid : computed;
      const isLegacy = isPaid && payment?.amountPaid === undefined;

      if (amount > 0) {
        dueCount += 1;
        totalDueCells += 1;
        if (isPaid) {
          paidCount += 1;
          totalPaidCells += 1;
          collected += amount;
          totalCollected += amount;
        } else {
          pending += amount;
          totalPending += amount;
        }
      }

      return {
        monthKey: m.monthKey,
        amount,
        paid: isPaid,
        isLegacy,
      };
    });

    return {
      member,
      cells,
      paidCount,
      dueCount,
      collected,
      pending,
    };
  });

  return {
    rows,
    totalCollected,
    totalPending,
    totalPaidCells,
    totalDueCells,
  };
}
