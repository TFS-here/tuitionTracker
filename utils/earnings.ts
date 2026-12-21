import { AttendanceRecord, GroupAttendanceRecord, GroupStudent, PaymentRecord, RateType, Student, StudentGroup } from '../types';
import { isSameMonth } from './date';

// Student cancellations are payable because the tutor kept that day's
// availability. Teacher cancellations and mutual skips are unpaid until a
// later taught class fills the monthly target. The cap prevents makeup days
// from paying beyond the agreed monthly salary.
export function getEstimatedMonthlyDays(student: Student): number {
  if (student.rateType === 'flatMonthly') {
    // Existing records briefly stored the converted monthly target in
    // daysPerMonth, so retain that as a compatibility fallback.
    return student.daysPerWeek ? student.daysPerWeek * 4 : student.daysPerMonth ?? 0;
  }
  return student.daysPerMonth ?? 0;
}

export function computeStudentEarningsForMonth(
  student: Student,
  attendance: AttendanceRecord[],
  year: number,
  month: number
): number {
  const records = attendance.filter(
    (a) => a.studentId === student.id && isSameMonth(a.date, year, month)
  );
  const payableDays = records.filter(
    (a) => a.status === 'taught' || a.status === 'studentCancelled'
  ).length;

  // perClass: fee for one class, earnings = payableSessions × classRate (no monthly cap)
  if (student.rateType === 'perClass') {
    return payableDays * student.rate;
  }

  // flatMonthly: fixed retainer model, earnings = min(monthlyRate, pro-rata payable amount)
  const target = getEstimatedMonthlyDays(student);
  return target > 0 ? Math.min(student.rate, (student.rate / target) * payableDays) : 0;
}

export function computeEarningsForMonth(
  students: Student[],
  attendance: AttendanceRecord[],
  year: number,
  month: number
): number {
  return students.reduce(
    (sum, student) => sum + computeStudentEarningsForMonth(student, attendance, year, month),
    0
  );
}

export function computeGroupMemberEarningsForMonth(
  group: StudentGroup,
  student: GroupStudent,
  groupId: string,
  attendance: GroupAttendanceRecord[],
  year: number,
  month: number
): number {
  // Batch-level group billing: if the group session was taught, all active members
  // remain billable regardless of individual roster attendance.
  const payableDays = attendance.filter(
    (record) =>
      record.groupId === groupId &&
      isSameMonth(record.date, year, month) &&
      (record.status === 'taught' || record.status === 'studentCancelled')
  ).length;

  // Older groups stored the complete Student shape on each member. New groups
  // keep the schedule and fee once on the group, so use the member fields only
  // when they are actually present.
  const legacyRate = student.rate ?? group.rate ?? 0;
  const rateType: RateType = student.rateType ?? group.rateType ?? 'flatMonthly';
  const discount = Math.max(0, Math.min(student.discount ?? 0, legacyRate));
  const memberFee = Math.max(0, legacyRate - discount);

  // perClass group rate
  if (rateType === 'perClass') {
    return payableDays * memberFee;
  }

  // flatMonthly group rate: fixed retainer model
  const target = student.rateType
    ? getEstimatedMonthlyDays(student as Student)
    : group.rateType === 'flatMonthly'
      ? (group.daysPerWeek ? group.daysPerWeek * 4 : group.daysPerMonth ?? 0)
      : group.daysPerMonth ?? 0;

  return target > 0 ? Math.min(memberFee, (memberFee / target) * payableDays) : 0;
}

export function listActiveGroupMonthKeys(
  attendance: GroupAttendanceRecord[],
  groupId: string
): string[] {
  return Array.from(
    new Set(
      attendance
        .filter(
          (record) =>
            record.groupId === groupId &&
            (record.status === 'taught' || record.status === 'studentCancelled')
        )
        .map((record) => record.date.slice(0, 7))
    )
  ).sort();
}

// Sum each calendar month separately so flatMonthly students are charged once
// per active month. When payments are provided, historical paid months use the
// immutable payment snapshot rather than recalculating from current rates.
export function computeStudentEarningsForYear(
  student: Student,
  attendance: AttendanceRecord[],
  year: number,
  payments?: PaymentRecord[]
): number {
  return Array.from({ length: 12 }, (_, month) => {
    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const payment = payments?.find((p) => p.studentId === student.id && p.month === monthKey);
    if (payment?.amountPaid !== undefined) {
      return payment.amountPaid;
    }
    return computeStudentEarningsForMonth(student, attendance, year, month);
  }).reduce((sum, amount) => sum + amount, 0);
}

// Lifetime follows the same month-by-month billing semantics as yearly totals,
// deriving its range from attendance and respecting stored payment snapshots.
export function computeStudentEarningsLifetime(
  student: Student,
  attendance: AttendanceRecord[],
  payments?: PaymentRecord[]
): number {
  return listActiveMonthKeys(attendance, student.id).reduce((sum, monthKey) => {
    const [year, month] = monthKey.split('-').map(Number);
    const payment = payments?.find((p) => p.studentId === student.id && p.month === monthKey);
    if (payment?.amountPaid !== undefined) {
      return sum + payment.amountPaid;
    }
    return sum + computeStudentEarningsForMonth(student, attendance, year, month - 1);
  }, 0);
}

// Resolves whether a payment record has an immutable stored snapshot, or is a legacy record.
export function resolveHistoricalPayment(
  payment: PaymentRecord | undefined,
  fallbackEarned: number
): { amount: number; isPaid: boolean; isLegacy: boolean } {
  if (!payment) {
    return { amount: fallbackEarned, isPaid: false, isLegacy: false };
  }
  if (payment.amountPaid !== undefined) {
    return { amount: payment.amountPaid, isPaid: true, isLegacy: false };
  }
  if (payment.amountDue !== undefined) {
    return { amount: payment.amountDue, isPaid: true, isLegacy: false };
  }
  return { amount: fallbackEarned, isPaid: true, isLegacy: true };
}

// Returns months containing payable activity, including student cancellations.
// Skipped/cancelled-only months do not create an earnings period.
export function listActiveMonthKeys(
  attendance: AttendanceRecord[],
  studentId: string
): string[] {
  return Array.from(
    new Set(
      attendance
        .filter((record) => record.studentId === studentId && (record.status === 'taught' || record.status === 'studentCancelled'))
        .map((record) => record.date.slice(0, 7))
    )
  ).sort();
}
