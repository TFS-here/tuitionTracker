import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-file-system', () => ({ File: class {}, Paths: { cache: '' } }));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: async () => {} }));

import { buildBackupFilename, buildBackupPayload } from '../utils/backup';

describe('backup helpers', () => {
  it('builds a versioned JSON backup payload with accurate counts without mutating input arrays', () => {
    const students = [
      {
        id: 's1',
        name: 'Ariana',
        subject: 'Math',
        rateType: 'flatMonthly' as const,
        rate: 3000,
        daysPerWeek: 3,
        daysPerMonth: null,
        scheduleDays: [1, 3, 5],
        scheduleTimes: {},
        isActive: true,
        color: '#34D399',
        createdAt: '2026-01-01T00:00:00Z',
        viewerEmail: null,
      },
    ];
    const payload = buildBackupPayload({
      students,
      groups: [],
      groupStudents: [],
      attendance: [],
      groupAttendance: [],
      payments: [],
      currencySymbol: '৳',
      exportedAt: '2026-12-21T14:00:00.000Z',
    });

    expect(payload.app).toBe('tuition-tracker');
    expect(payload.schemaVersion).toBe(1);
    expect(payload.exportedAt).toBe('2026-12-21T14:00:00.000Z');
    expect(payload.settings.currencySymbol).toBe('৳');
    expect(payload.counts).toEqual({
      students: 1,
      groups: 0,
      groupStudents: 0,
      attendance: 0,
      groupAttendance: 0,
      payments: 0,
    });
    expect(payload.data.students).toEqual(students);
    expect(payload.data.students).not.toBe(students);
  });

  it('formats a date-stamped backup filename', () => {
    expect(buildBackupFilename(new Date(2026, 11, 5))).toBe(
      'tuition-tracker-backup-2026-12-05.json'
    );
  });
});
