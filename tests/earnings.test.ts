import { describe, expect, it } from 'vitest';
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
  computeStudentEarningsForYear,
  computeStudentEarningsLifetime,
  listActiveGroupMonthKeys,
  listActiveMonthKeys,
  resolveHistoricalPayment,
} from '../utils/earnings';
import { formatMoney, formatRate, formatSchedule } from '../utils/format';

const flatStudent: Student = {
  id: 'st-flat-1',
  name: 'Flat Monthly Student',
  subject: 'Math',
  rateType: 'flatMonthly',
  rate: 6000,
  daysPerWeek: 3, // 3 * 4 = 12 expected classes
  daysPerMonth: null,
  scheduleDays: [1, 3, 5],
  scheduleTimes: {},
  isActive: true,
  color: '#A855F7',
  createdAt: '2026-01-01T00:00:00.000Z',
  viewerEmail: null,
};

const perClassStudent: Student = {
  id: 'st-perclass-1',
  name: 'Per Class Student',
  subject: 'Physics',
  rateType: 'perClass',
  rate: 500,
  daysPerWeek: null,
  daysPerMonth: 12,
  scheduleDays: [2, 4],
  scheduleTimes: {},
  isActive: true,
  color: '#38BDF8',
  createdAt: '2026-01-01T00:00:00.000Z',
  viewerEmail: null,
};

function makeRecords(
  studentId: string,
  count: number,
  status: AttendanceRecord['status'] = 'taught'
): AttendanceRecord[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `rec-${i}`,
    studentId,
    date: `2026-01-${String(i + 1).padStart(2, '0')}`,
    status,
  }));
}

describe('flatMonthly billing model', () => {
  it('computes pro-rata earnings and caps at the monthly retainer', () => {
    expect(computeStudentEarningsForMonth(flatStudent, makeRecords('st-flat-1', 0), 2026, 0)).toBe(0);
    expect(computeStudentEarningsForMonth(flatStudent, makeRecords('st-flat-1', 1), 2026, 0)).toBe(500);
    expect(computeStudentEarningsForMonth(flatStudent, makeRecords('st-flat-1', 10), 2026, 0)).toBe(5000);
    expect(computeStudentEarningsForMonth(flatStudent, makeRecords('st-flat-1', 12), 2026, 0)).toBe(6000);
    expect(computeStudentEarningsForMonth(flatStudent, makeRecords('st-flat-1', 14), 2026, 0)).toBe(6000);
  });

  it('returns 0 safely when no target classes exist', () => {
    const zeroTarget: Student = { ...flatStudent, daysPerWeek: null, daysPerMonth: null };
    expect(computeStudentEarningsForMonth(zeroTarget, makeRecords('st-flat-1', 3), 2026, 0)).toBe(0);
  });
});

describe('perClass billing model', () => {
  it('scales linearly with no monthly cap', () => {
    expect(computeStudentEarningsForMonth(perClassStudent, makeRecords('st-perclass-1', 0), 2026, 0)).toBe(0);
    expect(computeStudentEarningsForMonth(perClassStudent, makeRecords('st-perclass-1', 1), 2026, 0)).toBe(500);
    expect(computeStudentEarningsForMonth(perClassStudent, makeRecords('st-perclass-1', 5), 2026, 0)).toBe(2500);
    expect(computeStudentEarningsForMonth(perClassStudent, makeRecords('st-perclass-1', 12), 2026, 0)).toBe(6000);
    expect(computeStudentEarningsForMonth(perClassStudent, makeRecords('st-perclass-1', 14), 2026, 0)).toBe(7000);
  });
});

describe('attendance status billability', () => {
  const attendanceRecords: AttendanceRecord[] = [
    { id: 'a1', studentId: 'st-perclass-1', date: '2026-02-01', status: 'taught' },
    { id: 'a2', studentId: 'st-perclass-1', date: '2026-02-02', status: 'studentCancelled' },
    { id: 'a3', studentId: 'st-perclass-1', date: '2026-02-03', status: 'teacherCancelled' },
    { id: 'a4', studentId: 'st-perclass-1', date: '2026-02-04', status: 'mutualSkipped' },
  ];

  it('bills taught and studentCancelled only', () => {
    expect(computeStudentEarningsForMonth(perClassStudent, [attendanceRecords[0]], 2026, 1)).toBe(500);
    expect(computeStudentEarningsForMonth(perClassStudent, [attendanceRecords[1]], 2026, 1)).toBe(500);
    expect(computeStudentEarningsForMonth(perClassStudent, [attendanceRecords[2]], 2026, 1)).toBe(0);
    expect(computeStudentEarningsForMonth(perClassStudent, [attendanceRecords[3]], 2026, 1)).toBe(0);
    expect(computeStudentEarningsForMonth(perClassStudent, attendanceRecords, 2026, 1)).toBe(1000);
  });

  it('lists only payable active month keys', () => {
    const records: AttendanceRecord[] = [
      { id: 'm1', studentId: 'st-perclass-1', date: '2026-01-10', status: 'mutualSkipped' },
      { id: 'm2', studentId: 'st-perclass-1', date: '2026-02-02', status: 'studentCancelled' },
      { id: 'm3', studentId: 'st-perclass-1', date: '2026-03-04', status: 'taught' },
    ];
    expect(listActiveMonthKeys(records, 'st-perclass-1')).toEqual(['2026-02', '2026-03']);
  });
});

describe('group batch billing', () => {
  const group: StudentGroup = {
    id: 'grp-1',
    name: 'Group A',
    subject: 'Chemistry',
    rateType: 'flatMonthly',
    rate: 4000,
    daysPerWeek: 2, // 8 expected sessions
    daysPerMonth: null,
    memberIds: ['m1', 'm2', 'm3'],
    scheduleDays: [1, 4],
    scheduleTimes: {},
    isActive: true,
    color: '#34D399',
    createdAt: '2026-01-01T00:00:00.000Z',
    viewerEmail: null,
  };

  const memberA: GroupStudent = {
    id: 'm1',
    groupId: 'grp-1',
    name: 'Student A',
    discount: 0,
    isActive: true,
    color: '#34D399',
    createdAt: '2026-01-01T00:00:00.000Z',
    viewerEmail: null,
  };

  const memberB: GroupStudent = {
    id: 'm2',
    groupId: 'grp-1',
    name: 'Student B',
    discount: 500,
    isActive: true,
    color: '#FBBF24',
    createdAt: '2026-01-01T00:00:00.000Z',
    viewerEmail: null,
  };

  const groupRecords: GroupAttendanceRecord[] = [
    {
      id: 'gr-1',
      groupId: 'grp-1',
      date: '2026-03-01',
      status: 'taught',
      memberAttendance: { m1: 'present', m2: 'absent' },
    },
    {
      id: 'gr-2',
      groupId: 'grp-1',
      date: '2026-03-05',
      status: 'teacherCancelled',
      memberAttendance: {},
    },
  ];

  it('bills absent members for taught batch sessions and respects discounts', () => {
    expect(computeGroupMemberEarningsForMonth(group, memberA, 'grp-1', [groupRecords[0]], 2026, 2)).toBe(500);
    expect(computeGroupMemberEarningsForMonth(group, memberB, 'grp-1', [groupRecords[0]], 2026, 2)).toBe(437.5);
    expect(computeGroupMemberEarningsForMonth(group, memberA, 'grp-1', [groupRecords[1]], 2026, 2)).toBe(0);
  });

  it('clamps member discount so fees never go negative', () => {
    const overDiscounted: GroupStudent = { ...memberB, discount: 9999 };
    expect(computeGroupMemberEarningsForMonth(group, overDiscounted, 'grp-1', [groupRecords[0]], 2026, 2)).toBe(0);
  });

  it('lists active group month keys sorted ascending', () => {
    expect(listActiveGroupMonthKeys(groupRecords, 'grp-1')).toEqual(['2026-03']);
  });
});

describe('immutable payment snapshots', () => {
  const initialStudent: Student = { ...flatStudent, id: 'st-hist-1', rate: 5000, daysPerWeek: 2 };
  const updatedStudent: Student = { ...initialStudent, rate: 8000 };
  const janAttendance = makeRecords('st-hist-1', 8);

  const janPayment: PaymentRecord = {
    id: 'st-hist-1_2026-01',
    studentId: 'st-hist-1',
    month: '2026-01',
    paidAt: '2026-01-31T18:00:00.000Z',
    amountDue: 5000,
    amountPaid: 5000,
    rateSnapshot: 5000,
    rateTypeSnapshot: 'flatMonthly',
    discountSnapshot: 0,
    groupId: null,
  };

  it('preserves historical snapshot totals after rate changes', () => {
    const resolved = resolveHistoricalPayment(
      janPayment,
      computeStudentEarningsForMonth(updatedStudent, janAttendance, 2026, 0)
    );
    expect(resolved).toEqual({ amount: 5000, isPaid: true, isLegacy: false });
    expect(computeStudentEarningsForYear(updatedStudent, janAttendance, 2026, [janPayment])).toBe(5000);
    expect(computeStudentEarningsLifetime(updatedStudent, janAttendance, [janPayment])).toBe(5000);
  });

  it('marks pre-snapshot records as legacy and falls back cleanly', () => {
    const legacyPayment: PaymentRecord = {
      id: 'st-legacy_2025-12',
      studentId: 'st-hist-1',
      month: '2025-12',
      paidAt: '2025-12-31T00:00:00.000Z',
    };
    expect(resolveHistoricalPayment(legacyPayment, 4000)).toEqual({
      amount: 4000,
      isPaid: true,
      isLegacy: true,
    });
  });
});

describe('formatting helpers', () => {
  it('formats rates, currency amounts, and schedules consistently', () => {
    expect(formatRate(flatStudent, '৳')).toBe('৳6000/month');
    expect(formatRate(perClassStudent, '৳')).toBe('৳500/class');
    expect(formatMoney(6000, '৳')).toBe('৳6,000');
    expect(formatMoney(437.5, '৳')).toBe('৳437.50');
    expect(formatMoney(666.666666667, '৳')).toBe('৳666.67');
    expect(formatMoney(Number.NaN, '৳')).toBe('৳0');
    expect(formatSchedule(flatStudent)).toBe('3 days/week');
    expect(formatSchedule(perClassStudent)).toBe('12 days/month');
  });
});
