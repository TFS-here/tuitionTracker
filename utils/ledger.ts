import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  Student,
  StudentGroup,
} from '../types';
import {
  computeGroupMemberEarningsForMonth,
  computeStudentEarningsForMonth,
  resolveHistoricalPayment,
} from './earnings';

export interface LedgerEntryResult {
  id: string;
  amount: number;
  isPaid: boolean;
  isLegacy: boolean;
}

export interface MonthlyLedgerBreakdown {
  monthKey: string;
  collected: number;
  pending: number;
  total: number;
  pendingCount: number;
  classes: number;
}

export interface GroupMonthlySummary {
  monthlyTotal: number;
  paidCount: number;
  dueCount: number;
  hasPending: boolean;
  entries: Array<{ member: GroupStudent; amount: number; paid: boolean; isLegacy: boolean }>;
}

export function buildMonthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

export function getStudentMonthPayment(
  student: Student,
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
  year: number,
  month: number
): LedgerEntryResult {
  const monthKey = buildMonthKey(year, month);
  const payment = payments.find((p) => p.studentId === student.id && p.month === monthKey);
  const computed = computeStudentEarningsForMonth(student, attendance, year, month);
  const resolved = resolveHistoricalPayment(payment, computed);
  return {
    id: student.id,
    ...resolved,
  };
}

export function getGroupMonthlySummary(
  group: StudentGroup,
  groupStudents: GroupStudent[],
  groupAttendance: GroupAttendanceRecord[],
  payments: PaymentRecord[],
  year: number,
  month: number
): GroupMonthlySummary {
  const monthKey = buildMonthKey(year, month);
  const records = groupAttendance.filter((r) => r.groupId === group.id);
  let monthlyTotal = 0;
  let paidCount = 0;
  let dueCount = 0;
  const entries: GroupMonthlySummary['entries'] = [];

  group.memberIds.forEach((memberId) => {
    const member = groupStudents.find((item) => item.id === memberId);
    if (!member) return;

    monthlyTotal += Math.max(0, group.rate - (member.discount ?? 0));
    const payment = payments.find((p) => p.studentId === member.id && p.month === monthKey);
    const computed = computeGroupMemberEarningsForMonth(
      group,
      member,
      group.id,
      records,
      year,
      month
    );
    const { amount, isPaid, isLegacy } = resolveHistoricalPayment(payment, computed);
    if (amount > 0) {
      dueCount += 1;
      if (isPaid) paidCount += 1;
      entries.push({ member, amount, paid: isPaid, isLegacy });
    }
  });

  entries.sort((a, b) => Number(a.paid) - Number(b.paid));

  return {
    monthlyTotal,
    paidCount,
    dueCount,
    hasPending: dueCount > paidCount,
    entries,
  };
}

export function computeMonthlyLedgerBreakdown(params: {
  students: Student[];
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  attendance: AttendanceRecord[];
  groupAttendance: GroupAttendanceRecord[];
  payments: PaymentRecord[];
  year: number;
  month: number;
}): MonthlyLedgerBreakdown {
  const { students, groups, groupStudents, attendance, groupAttendance, payments, year, month } =
    params;
  const monthKey = buildMonthKey(year, month);

  let collected = 0;
  let pending = 0;
  let pendingCount = 0;

  students.forEach((student) => {
    const { amount, isPaid } = getStudentMonthPayment(student, attendance, payments, year, month);
    if (amount <= 0) return;
    if (isPaid) collected += amount;
    else {
      pending += amount;
      pendingCount += 1;
    }
  });

  groups.forEach((group) => {
    const summary = getGroupMonthlySummary(
      group,
      groupStudents,
      groupAttendance,
      payments,
      year,
      month
    );
    summary.entries.forEach(({ amount, paid }) => {
      if (paid) collected += amount;
      else {
        pending += amount;
        pendingCount += 1;
      }
    });
  });

  const taughtIndividual = attendance.filter(
    (r) => r.status === 'taught' && r.date.startsWith(monthKey)
  ).length;
  const taughtGroup = groupAttendance.filter(
    (r) => r.status === 'taught' && r.date.startsWith(monthKey)
  ).length;

  return {
    monthKey,
    collected,
    pending,
    total: collected + pending,
    pendingCount,
    classes: taughtIndividual + taughtGroup,
  };
}

/**
 * Splits an array into fixed-size chunks (used to stay safely under Firestore's
 * 30-item limit for `where(..., 'in', [...])` queries).
 */
export function chunkArray<T>(items: T[], size = 30): T[][] {
  if (size <= 0) throw new Error('Chunk size must be positive.');
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}
