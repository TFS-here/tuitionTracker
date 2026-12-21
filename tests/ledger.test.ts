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
  buildMonthKey,
  chunkArray,
  computeMonthlyLedgerBreakdown,
  getGroupMonthlySummary,
  getStudentMonthPayment,
} from '../utils/ledger';

const student: Student = {
  id: 's1',
  name: 'Ariana',
  subject: 'Math',
  rateType: 'flatMonthly',
  rate: 4000,
  daysPerWeek: 2, // 8 expected classes -> 500/class
  daysPerMonth: null,
  scheduleDays: [1, 3],
  scheduleTimes: {},
  isActive: true,
  color: '#A855F7',
  createdAt: '2026-01-01T00:00:00.000Z',
  viewerEmail: null,
};

const group: StudentGroup = {
  id: 'g1',
  name: 'Physics Batch',
  subject: 'Physics',
  rateType: 'flatMonthly',
  rate: 2000,
  daysPerWeek: 1, // 4 expected classes -> 500/class
  daysPerMonth: null,
  memberIds: ['m1', 'm2'],
  scheduleDays: [5],
  scheduleTimes: {},
  isActive: true,
  color: '#38BDF8',
  createdAt: '2026-01-01T00:00:00.000Z',
  viewerEmail: null,
};

const members: GroupStudent[] = [
  {
    id: 'm1',
    groupId: 'g1',
    name: 'M1',
    discount: 0,
    isActive: true,
    color: '#34D399',
    createdAt: '2026-01-01T00:00:00.000Z',
    viewerEmail: null,
  },
  {
    id: 'm2',
    groupId: 'g1',
    name: 'M2',
    discount: 400, // 1600 fee -> 400/class
    isActive: true,
    color: '#FBBF24',
    createdAt: '2026-01-01T00:00:00.000Z',
    viewerEmail: null,
  },
];

describe('ledger breakdown', () => {
  it('formats month keys with zero-padded month', () => {
    expect(buildMonthKey(2026, 0)).toBe('2026-01');
    expect(buildMonthKey(2026, 11)).toBe('2026-12');
  });

  it('aggregates collected, pending, dues count, and taught classes across individual & groups', () => {
    const attendance: AttendanceRecord[] = [
      { id: 'a1', studentId: 's1', date: '2026-05-01', status: 'taught' },
      { id: 'a2', studentId: 's1', date: '2026-05-04', status: 'taught' },
    ]; // 2/8 * 4000 = 1000 pending

    const groupAttendance: GroupAttendanceRecord[] = [
      { id: 'ga1', groupId: 'g1', date: '2026-05-02', status: 'taught', memberAttendance: {} },
      { id: 'ga2', groupId: 'g1', date: '2026-05-09', status: 'taught', memberAttendance: {} },
    ]; // m1: 2/4 * 2000 = 1000 (paid snapshot 1000), m2: 2/4 * 1600 = 800 (pending)

    const payments: PaymentRecord[] = [
      { id: 'm1_2026-05', studentId: 'm1', month: '2026-05', paidAt: '2026-05-10T00:00:00.000Z', amountPaid: 1000 },
    ];

    expect(getStudentMonthPayment(student, attendance, payments, 2026, 4)).toEqual({
      id: 's1',
      amount: 1000,
      isPaid: false,
      isLegacy: false,
    });

    const groupSummary = getGroupMonthlySummary(group, members, groupAttendance, payments, 2026, 4);
    expect(groupSummary.monthlyTotal).toBe(3600);
    expect(groupSummary.paidCount).toBe(1);
    expect(groupSummary.dueCount).toBe(2);
    expect(groupSummary.hasPending).toBe(true);
    expect(groupSummary.entries[0].paid).toBe(false); // pending sorted first

    const breakdown = computeMonthlyLedgerBreakdown({
      students: [student],
      groups: [group],
      groupStudents: members,
      attendance,
      groupAttendance,
      payments,
      year: 2026,
      month: 4,
    });

    expect(breakdown).toEqual({
      monthKey: '2026-05',
      collected: 1000,
      pending: 1800,
      total: 2800,
      pendingCount: 2,
      classes: 4,
    });
  });
});

describe('chunkArray', () => {
  it('splits lists evenly to respect Firestore `in` query limits', () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkArray([], 30)).toEqual([]);
    expect(() => chunkArray([1], 0)).toThrow('Chunk size must be positive.');
  });
});
