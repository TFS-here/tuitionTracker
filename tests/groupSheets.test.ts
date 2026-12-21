import { describe, expect, it } from 'vitest';
import {
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  StudentGroup,
} from '../types';
import {
  buildGroupPaymentMatrix,
  cycleMemberAttendanceStatus,
  getMemberMonthAttendanceCounts,
  getMonthAttendanceRecords,
  getRecentMonths,
} from '../utils/groupSheets';

const group: StudentGroup = {
  id: 'g1',
  name: 'Physics Batch',
  subject: 'Physics',
  rateType: 'flatMonthly',
  rate: 3000,
  daysPerWeek: 2,
  daysPerMonth: null,
  memberIds: ['m1', 'm2'],
  scheduleDays: [1, 3],
  scheduleTimes: {},
  isActive: true,
  color: '#38BDF8',
  createdAt: '2026-01-01T00:00:00Z',
  viewerEmail: null,
};

const members: GroupStudent[] = [
  {
    id: 'm1',
    groupId: 'g1',
    name: 'Rohan',
    discount: 0,
    isActive: true,
    color: '#34D399',
    createdAt: '2026-01-01T00:00:00Z',
    viewerEmail: null,
  },
  {
    id: 'm2',
    groupId: 'g1',
    name: 'Tanvir',
    discount: 500,
    isActive: true,
    color: '#FBBF24',
    createdAt: '2026-01-01T00:00:00Z',
    viewerEmail: null,
  },
];

describe('groupSheets helpers', () => {
  it('cycles member attendance status deterministically', () => {
    expect(cycleMemberAttendanceStatus(null)).toBe('present');
    expect(cycleMemberAttendanceStatus('present')).toBe('absent');
    expect(cycleMemberAttendanceStatus('absent')).toBeNull();
  });

  it('filters and sorts monthly attendance records and tallies P/A/untaken counts', () => {
    const records: GroupAttendanceRecord[] = [
      {
        id: 'r2',
        groupId: 'g1',
        date: '2026-12-10',
        status: 'taught',
        memberAttendance: { m1: 'absent', m2: 'present' },
      },
      {
        id: 'r_other',
        groupId: 'g1',
        date: '2026-11-28',
        status: 'taught',
        memberAttendance: { m1: 'present' },
      },
      {
        id: 'r1',
        groupId: 'g1',
        date: '2026-12-03',
        status: 'taught',
        memberAttendance: { m1: 'present' },
      },
    ];

    const monthRecords = getMonthAttendanceRecords(records, '2026-12');
    expect(monthRecords.map((r) => r.date)).toEqual(['2026-12-03', '2026-12-10']);
    expect(getMemberMonthAttendanceCounts(monthRecords, 'm1')).toEqual({
      present: 1,
      absent: 1,
      untaken: 0,
      total: 2,
    });
    expect(getMemberMonthAttendanceCounts(monthRecords, 'm2')).toEqual({
      present: 1,
      absent: 0,
      untaken: 1,
      total: 2,
    });
  });

  it('builds chronological recent month descriptors and payment matrix totals', () => {
    const months = getRecentMonths(new Date(2026, 11, 15), 2);
    expect(months.map((m) => m.monthKey)).toEqual(['2026-11', '2026-12']);

    const records: GroupAttendanceRecord[] = [
      { id: 'n1', groupId: 'g1', date: '2026-11-05', status: 'taught', memberAttendance: {} },
      { id: 'd1', groupId: 'g1', date: '2026-12-05', status: 'taught', memberAttendance: {} },
    ];
    const payments: PaymentRecord[] = [
      {
        id: 'm1_2026-11',
        studentId: 'm1',
        month: '2026-11',
        paidAt: '2026-11-30T00:00:00Z',
        amountPaid: 375,
      },
    ];

    const matrix = buildGroupPaymentMatrix({ group, members, records, payments, months });
    // Target = 2 days/wk * 4 = 8. 1 taught session: m1 = 375, m2 = 2500/8 = 312.5
    expect(matrix.totalPaidCells).toBe(1);
    expect(matrix.totalDueCells).toBe(4);
    expect(matrix.totalCollected).toBe(375);
    expect(matrix.totalPending).toBeCloseTo(375 + 312.5 + 312.5, 5);
    expect(matrix.rows[0].paidCount).toBe(1);
    expect(matrix.rows[1].paidCount).toBe(0);
  });
});
