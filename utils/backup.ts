import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  Student,
  StudentGroup,
} from '../types';

export interface BackupDataInput {
  students: readonly Student[];
  groups: readonly StudentGroup[];
  groupStudents: readonly GroupStudent[];
  attendance: readonly AttendanceRecord[];
  groupAttendance: readonly GroupAttendanceRecord[];
  payments: readonly PaymentRecord[];
  currencySymbol: string;
  exportedAt?: string;
}

export interface TuitionBackupPayload {
  app: 'tuition-tracker';
  schemaVersion: 1;
  exportedAt: string;
  settings: {
    currencySymbol: string;
  };
  counts: {
    students: number;
    groups: number;
    groupStudents: number;
    attendance: number;
    groupAttendance: number;
    payments: number;
  };
  data: {
    students: Student[];
    groups: StudentGroup[];
    groupStudents: GroupStudent[];
    attendance: AttendanceRecord[];
    groupAttendance: GroupAttendanceRecord[];
    payments: PaymentRecord[];
  };
}

export function buildBackupPayload(input: BackupDataInput): TuitionBackupPayload {
  const exportedAt = input.exportedAt ?? new Date().toISOString();
  return {
    app: 'tuition-tracker',
    schemaVersion: 1,
    exportedAt,
    settings: {
      currencySymbol: input.currencySymbol,
    },
    counts: {
      students: input.students.length,
      groups: input.groups.length,
      groupStudents: input.groupStudents.length,
      attendance: input.attendance.length,
      groupAttendance: input.groupAttendance.length,
      payments: input.payments.length,
    },
    data: {
      students: [...input.students],
      groups: [...input.groups],
      groupStudents: [...input.groupStudents],
      attendance: [...input.attendance],
      groupAttendance: [...input.groupAttendance],
      payments: [...input.payments],
    },
  };
}

export function buildBackupFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `tuition-tracker-backup-${year}-${month}-${day}.json`;
}

export async function exportBackupJson(input: BackupDataInput): Promise<void> {
  const payload = buildBackupPayload(input);
  const json = JSON.stringify(payload, null, 2);
  const filename = buildBackupFilename();

  if (Platform.OS === 'web') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('File sharing is not available on this device.');
  }

  // Write into the app-owned scoped cache directory so Expo Go and standalone
  // builds both pass FilePermissionService checks cleanly.
  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create({ overwrite: true });
  file.write(json);

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Export Tuition Tracker backup',
    UTI: 'public.json',
  });
}
