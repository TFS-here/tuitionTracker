import { describe, expect, it } from 'vitest';
import { Student, StudentGroup } from '../types';
import {
  buildQuickLogContext,
  isValidAttendanceStatus,
  isValidDateKey,
  isValidMonthKey,
  MAX_QUICK_LOG_ACTIONS,
  validateQuickLogResponse,
} from '../utils/quickLog';

const students: Student[] = [
  {
    id: 's_rohan',
    name: 'Rohan Mehta',
    subject: 'Physics',
    rateType: 'perClass',
    rate: 1200,
    daysPerWeek: null,
    daysPerMonth: 12,
    scheduleDays: [1, 3],
    scheduleTimes: {},
    isActive: true,
    color: '#38BDF8',
    createdAt: '2026-01-01T00:00:00Z',
    viewerEmail: 'parent@example.com',
  },
  {
    id: 's_tanvir',
    name: 'Tanvir Ahmed',
    subject: 'Chemistry',
    rateType: 'flatMonthly',
    rate: 3000,
    daysPerWeek: 3,
    daysPerMonth: null,
    scheduleDays: [0, 2, 4],
    scheduleTimes: {},
    isActive: true,
    color: '#34D399',
    createdAt: '2026-01-01T00:00:00Z',
    viewerEmail: null,
  },
];

const groups: StudentGroup[] = [
  {
    id: 'g_phy',
    name: 'Physics Batch A',
    subject: 'Physics',
    rateType: 'flatMonthly',
    rate: 2500,
    daysPerWeek: 2,
    daysPerMonth: null,
    memberIds: ['m1'],
    scheduleDays: [2, 4],
    scheduleTimes: {},
    isActive: true,
    color: '#FBBF24',
    createdAt: '2026-01-01T00:00:00Z',
    viewerEmail: 'batch@example.com',
  },
];

describe('quickLog pure helpers', () => {
  it('validates real Gregorian calendar dates and month keys', () => {
    expect(isValidDateKey('2026-12-21')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true); // leap year
    expect(isValidDateKey('2026-02-29')).toBe(false); // non-leap year
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('today')).toBe(false);
    expect(isValidMonthKey('2026-09')).toBe(true);
    expect(isValidMonthKey('2026-13')).toBe(false);
    expect(isValidMonthKey('2026-00')).toBe(false);
    expect(isValidAttendanceStatus('studentCancelled')).toBe(true);
    expect(isValidAttendanceStatus('excused')).toBe(false);
  });

  it('excludes emails, rates, and schedules from outgoing roster context', () => {
    const ctx = buildQuickLogContext(students, groups, '2026-12-21');
    const serialized = JSON.stringify(ctx);
    expect(ctx.today).toBe('2026-12-21');
    expect(ctx.roster).toHaveLength(3);
    expect(serialized).not.toContain('parent@example.com');
    expect(serialized).not.toContain('batch@example.com');
    expect(serialized).not.toContain('1200');
    expect(serialized).not.toContain('3000');
    expect(serialized).not.toContain('scheduleDays');
  });

  it('accepts valid student, group, clear, and payment actions while keeping canonical names', () => {
    const res = validateQuickLogResponse(
      {
        actions: [
          {
            kind: 'setAttendance',
            targetId: 's_rohan',
            targetName: 'Injected Fake Name',
            date: '2026-12-21',
            status: 'studentCancelled',
          },
          {
            kind: 'setGroupAttendance',
            targetId: 'g_phy',
            date: '2026-12-21',
            status: 'mutualSkipped',
          },
          { kind: 'clearAttendance', targetId: 's_tanvir', date: '2026-12-19' },
          { kind: 'markPaid', targetId: 's_tanvir', month: '2026-09' },
          { kind: 'markPending', targetId: 's_rohan', month: '2026-11' },
        ],
        warnings: ['  Double-check date  '],
      },
      students,
      groups
    );

    expect(res.rejectedCount).toBe(0);
    expect(res.actions).toEqual([
      {
        kind: 'setAttendance',
        targetId: 's_rohan',
        targetName: 'Rohan Mehta',
        date: '2026-12-21',
        status: 'studentCancelled',
      },
      {
        kind: 'setGroupAttendance',
        targetId: 'g_phy',
        targetName: 'Physics Batch A',
        date: '2026-12-21',
        status: 'mutualSkipped',
      },
      {
        kind: 'clearAttendance',
        targetId: 's_tanvir',
        targetName: 'Tanvir Ahmed',
        date: '2026-12-19',
      },
      {
        kind: 'markPaid',
        targetId: 's_tanvir',
        targetName: 'Tanvir Ahmed',
        month: '2026-09',
      },
      {
        kind: 'markPending',
        targetId: 's_rohan',
        targetName: 'Rohan Mehta',
        month: '2026-11',
      },
    ]);
    expect(res.warnings).toEqual(['Double-check date']);
  });

  it('rejects hallucinated IDs, wrong entity types, impossible dates, and invalid statuses', () => {
    const res = validateQuickLogResponse(
      {
        actions: [
          { kind: 'setAttendance', targetId: 'foreign_999', date: '2026-12-21', status: 'taught' },
          { kind: 'setAttendance', targetId: 'g_phy', date: '2026-12-21', status: 'taught' },
          { kind: 'markPaid', targetId: 'g_phy', month: '2026-12' },
          { kind: 'setAttendance', targetId: 's_rohan', date: '2026-02-30', status: 'taught' },
          { kind: 'setAttendance', targetId: 's_rohan', date: '2026-12-21', status: 'excused' },
          null,
        ],
        warnings: [],
      },
      students,
      groups
    );

    expect(res.actions).toEqual([]);
    expect(res.rejectedCount).toBe(6);
    expect(res.warnings).toHaveLength(1);
  });

  it('deduplicates conflicting targets and caps max actions per request', () => {
    const actions = Array.from({ length: MAX_QUICK_LOG_ACTIONS + 3 }, (_, idx) => ({
      kind: 'setAttendance',
      targetId: 's_rohan',
      date: `2026-12-${String(idx + 1).padStart(2, '0')}`,
      status: 'taught',
    }));
    // Duplicate same student+date should coalesce to last entry
    actions.push({
      kind: 'setAttendance',
      targetId: 's_rohan',
      date: '2026-12-01',
      status: 'teacherCancelled',
    });

    const res = validateQuickLogResponse({ actions, warnings: [] }, students, groups);
    expect(res.actions).toHaveLength(MAX_QUICK_LOG_ACTIONS);
    expect(res.actions[0].kind === 'setAttendance' && res.actions[0].status).toBe(
      'teacherCancelled'
    );
    expect(res.rejectedCount).toBe(3);
  });
});
