import { describe, expect, it } from 'vitest';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  Student,
  StudentGroup,
} from '../types';
import { NewGroupInput } from '../repositories/types';
import { getGrantStudentIds } from '../utils/objections';
import {
  buildPaymentPayload,
  computeTuitionStats,
  DEFAULT_GRANT_SECTIONS,
  generateDemoAttendance,
  validateNewGroupInput,
  validateNewGroupStudentInput,
} from '../utils/tuitionDomain';

const baseStudent: Student = {
  id: 's1',
  name: 'Amina',
  subject: 'Math',
  rateType: 'perClass',
  rate: 1200,
  daysPerWeek: null,
  daysPerMonth: 12,
  scheduleDays: [1, 3, 5],
  scheduleTimes: {},
  isActive: true,
  color: '#34D399',
  createdAt: '2026-01-01T00:00:00Z',
  viewerEmail: null,
};

const baseGroup: StudentGroup = {
  id: 'g1',
  name: 'Physics Batch',
  subject: 'Physics',
  rateType: 'flatMonthly',
  rate: 3000,
  daysPerWeek: 2,
  daysPerMonth: null,
  memberIds: ['m1'],
  scheduleDays: [2, 4],
  scheduleTimes: {},
  isActive: true,
  color: '#38BDF8',
  createdAt: '2026-01-01T00:00:00Z',
  viewerEmail: 'batch@example.com',
};

const baseMember: GroupStudent = {
  id: 'm1',
  groupId: 'g1',
  name: 'Rohan',
  discount: 500,
  isActive: true,
  color: '#FBBF24',
  createdAt: '2026-01-01T00:00:00Z',
  viewerEmail: 'rohan@example.com',
};

const validGroupInput: NewGroupInput = {
  name: 'Chemistry Batch',
  subject: 'Chemistry',
  rateType: 'flatMonthly',
  rate: 2500,
  daysPerWeek: 3,
  daysPerMonth: null,
  scheduleDays: [1, 3, 5],
  scheduleTimes: {},
  members: [
    {
      name: 'Nadia',
      discount: 200,
      viewerAccess: { email: 'Nadia@Example.com', sections: DEFAULT_GRANT_SECTIONS },
    },
  ],
};

describe('getGrantStudentIds', () => {
  it('deduplicates legacy studentId and group studentIds while ignoring empty values', () => {
    expect(getGrantStudentIds({ studentId: 's1', studentIds: undefined })).toEqual(['s1']);
    expect(getGrantStudentIds({ studentId: null, studentIds: ['m1', 'm2'] })).toEqual(['m1', 'm2']);
    expect(getGrantStudentIds({ studentId: 'm1', studentIds: ['m1', '', '  ', 'm2'] })).toEqual([
      'm1',
      'm2',
    ]);
  });
});

describe('group validation helpers', () => {
  it('normalizes valid group viewer emails', () => {
    const result = validateNewGroupInput(validGroupInput, {
      email: ' Group@Example.com ',
      sections: DEFAULT_GRANT_SECTIONS,
    });
    expect(result).toEqual({
      sharedEmails: ['nadia@example.com'],
      viewerEmail: 'group@example.com',
    });
  });

  it('rejects duplicate member emails or colliding group-wide email', () => {
    expect(() =>
      validateNewGroupInput({
        ...validGroupInput,
        members: [
          {
            name: 'A',
            discount: 0,
            viewerAccess: { email: 'dup@example.com', sections: DEFAULT_GRANT_SECTIONS },
          },
          {
            name: 'B',
            discount: 0,
            viewerAccess: { email: ' DUP@example.com ', sections: DEFAULT_GRANT_SECTIONS },
          },
        ],
      })
    ).toThrow(/different shared-access email/i);

    expect(() =>
      validateNewGroupInput(validGroupInput, {
        email: 'nadia@example.com',
        sections: DEFAULT_GRANT_SECTIONS,
      })
    ).toThrow(/different from every student access email/i);
  });

  it('rejects out-of-range discounts and duplicate group member emails', () => {
    expect(() =>
      validateNewGroupStudentInput(baseGroup, { name: 'Karim', discount: 3500 }, [baseMember])
    ).toThrow(/between zero and the shared monthly fee/i);

    expect(() =>
      validateNewGroupStudentInput(baseGroup, { name: 'Karim', discount: 0 }, [baseMember], {
        email: 'rohan@example.com',
        sections: DEFAULT_GRANT_SECTIONS,
      })
    ).toThrow(/already assigned/i);
  });
});

describe('buildPaymentPayload', () => {
  it('captures immutable snapshot for individual perClass students with rounding', () => {
    const attendance: AttendanceRecord[] = [
      { id: 'a1', studentId: 's1', date: '2026-09-02', status: 'taught' },
      { id: 'a2', studentId: 's1', date: '2026-09-04', status: 'studentCancelled' },
      { id: 'a3', studentId: 's1', date: '2026-09-06', status: 'teacherCancelled' },
    ];

    const { paymentId, payload } = buildPaymentPayload({
      studentId: 's1',
      month: '2026-09',
      students: [baseStudent],
      groups: [],
      groupStudents: [],
      attendance,
      groupAttendance: [],
      nowIso: '2026-09-30T10:00:00Z',
    });

    expect(paymentId).toBe('s1_2026-09');
    expect(payload).toEqual({
      studentId: 's1',
      month: '2026-09',
      paidAt: '2026-09-30T10:00:00Z',
      amountDue: 2400,
      amountPaid: 2400,
      rateSnapshot: 1200,
      rateTypeSnapshot: 'perClass',
      discountSnapshot: 0,
      groupId: null,
    });
  });

  it('captures group member snapshot with discount and respects custom overrides', () => {
    const groupAttendance: GroupAttendanceRecord[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `ga${idx}`,
      groupId: 'g1',
      date: `2026-09-${String(idx + 1).padStart(2, '0')}`,
      status: 'taught',
      memberAttendance: {},
    }));

    const { paymentId, payload } = buildPaymentPayload({
      studentId: 'm1',
      month: '2026-09',
      students: [],
      groups: [baseGroup],
      groupStudents: [baseMember],
      attendance: [],
      groupAttendance,
      customSnapshot: { amountPaid: 2000 },
      nowIso: '2026-09-30T10:00:00Z',
    });

    expect(paymentId).toBe('m1_2026-09');
    expect(payload.amountDue).toBe(2500);
    expect(payload.amountPaid).toBe(2000);
    expect(payload.rateSnapshot).toBe(3000);
    expect(payload.discountSnapshot).toBe(500);
    expect(payload.groupId).toBe('g1');
  });
});

describe('computeTuitionStats & generateDemoAttendance', () => {
  it('computes active counts, taught classes, earnings, and delta across individual and group records', () => {
    const attendance: AttendanceRecord[] = [
      { id: 'a1', studentId: 's1', date: '2026-08-05', status: 'taught' },
      { id: 'a2', studentId: 's1', date: '2026-09-05', status: 'taught' },
      { id: 'a3', studentId: 's1', date: '2026-09-07', status: 'taught' },
      { id: 'a4', studentId: 's1', date: '2026-09-09', status: 'mutualSkipped' },
    ];
    const groupAttendance: GroupAttendanceRecord[] = [
      { id: 'ga1', groupId: 'g1', date: '2026-08-10', status: 'taught', memberAttendance: {} },
      { id: 'ga2', groupId: 'g1', date: '2026-09-10', status: 'taught', memberAttendance: {} },
      { id: 'ga3', groupId: 'g1', date: '2026-09-12', status: 'taught', memberAttendance: {} },
    ];

    const stats = computeTuitionStats({
      students: [baseStudent, { ...baseStudent, id: 's2', isActive: false }],
      attendance,
      groups: [baseGroup],
      groupStudents: [baseMember],
      groupAttendance,
      now: new Date(2026, 8, 15),
    });

    // Aug: 1200 (s1) + 312.5 (m1) = 1512.5; Sep: 2400 (s1) + 625 (m1) = 3025 -> +100%
    expect(stats.activeTuitions).toBe(2);
    expect(stats.classesThisMonth).toBe(4);
    expect(stats.earningsThisMonth).toBe(3025);
    expect(stats.earningsDelta).toBe(100);
  });

  it('returns null delta when previous month had zero earnings', () => {
    const stats = computeTuitionStats({
      students: [baseStudent],
      attendance: [{ id: 'a1', studentId: 's1', date: '2026-09-05', status: 'taught' }],
      groups: [],
      groupStudents: [],
      groupAttendance: [],
      now: new Date(2026, 8, 15),
    });

    expect(stats.earningsDelta).toBeNull();
    expect(stats.earningsThisMonth).toBe(1200);
  });

  it('skips inactive students and future dates when generating demo attendance', () => {
    const now = new Date(2026, 8, 10);
    const records = generateDemoAttendance(
      [baseStudent, { ...baseStudent, id: 'inactive', isActive: false }],
      now
    );
    expect(records.length).toBeGreaterThan(0);
    expect(records.every((r) => r.studentId === 's1')).toBe(true);
    expect(records.every((r) => r.date <= '2026-09-10')).toBe(true);
  });
});
