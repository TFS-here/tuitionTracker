import { Colors } from '../constants/theme';
import { AttendanceRecord, AttendanceStatus } from '../types';

export function normalizeAttendanceRecord(record: AttendanceRecord): AttendanceRecord {
  const legacyStatus = record.status as AttendanceStatus | 'skipped' | 'cancelled';
  if (legacyStatus === 'skipped') return { ...record, status: 'mutualSkipped' };
  if (legacyStatus === 'cancelled') return { ...record, status: 'teacherCancelled' };
  return record;
}

export const STATUS_CYCLE_ORDER: AttendanceStatus[] = [
  'taught',
  'studentCancelled',
  'teacherCancelled',
  'mutualSkipped',
];

export function getNextStatus(current: AttendanceStatus | null | undefined): AttendanceStatus {
  const index = current ? STATUS_CYCLE_ORDER.indexOf(current) : -1;
  return STATUS_CYCLE_ORDER[(index + 1) % STATUS_CYCLE_ORDER.length];
}

export const STATUS_META: Record<AttendanceStatus, { label: string; color: string; dim: string }> = {
  taught: {
    label: 'Taught',
    color: Colors.statusTaught,
    dim: Colors.statusTaughtSurface,
  },
  studentCancelled: {
    label: 'Student cancel',
    color: Colors.statusStudentCancelled,
    dim: Colors.statusStudentCancelledSurface,
  },
  teacherCancelled: {
    label: 'Teacher cancel',
    color: Colors.statusTeacherCancelled,
    dim: Colors.statusTeacherCancelledSurface,
  },
  mutualSkipped: {
    label: 'Mutual skip',
    color: Colors.statusMutualSkipped,
    dim: Colors.statusMutualSkippedSurface,
  },
};
