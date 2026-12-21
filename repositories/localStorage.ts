import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  Student,
  StudentGroup,
} from '../types';
import { normalizeAttendanceRecord } from '../utils/attendance';
import { LOCAL_STORAGE_KEYS, TuitionDataSnapshot } from './types';

function parseArray<T>(raw: string | null | undefined): T[] {
  return raw ? (JSON.parse(raw) as T[]) : [];
}

function normalizeStudent(student: Student): Student {
  return {
    ...student,
    scheduleDays: student.scheduleDays ?? [],
    scheduleTimes: student.scheduleTimes ?? {},
  };
}

export async function loadLocalTuitionData(): Promise<TuitionDataSnapshot> {
  const entries = Object.fromEntries(await AsyncStorage.multiGet(LOCAL_STORAGE_KEYS));
  return {
    students: parseArray<Student>(entries.local_students).map(normalizeStudent),
    attendance: parseArray<AttendanceRecord>(entries.local_attendance).map(normalizeAttendanceRecord),
    payments: parseArray<PaymentRecord>(entries.local_payments),
    groups: parseArray<StudentGroup>(entries.local_groups),
    groupStudents: parseArray<GroupStudent>(entries.local_group_students),
    groupAttendance: parseArray<GroupAttendanceRecord>(entries.local_group_attendance),
  };
}

export function hasLocalTuitionData(data: TuitionDataSnapshot): boolean {
  return (
    data.students.length > 0 ||
    data.attendance.length > 0 ||
    data.payments.length > 0 ||
    data.groups.length > 0 ||
    data.groupStudents.length > 0 ||
    data.groupAttendance.length > 0
  );
}

export async function clearLocalTuitionData(): Promise<void> {
  await AsyncStorage.multiRemove(LOCAL_STORAGE_KEYS);
}

export async function saveLocalStudents(students: Student[]): Promise<void> {
  await AsyncStorage.setItem('local_students', JSON.stringify(students));
}

export async function saveLocalAttendance(attendance: AttendanceRecord[]): Promise<void> {
  await AsyncStorage.setItem('local_attendance', JSON.stringify(attendance));
}

export async function saveLocalPayments(payments: PaymentRecord[]): Promise<void> {
  await AsyncStorage.setItem('local_payments', JSON.stringify(payments));
}

export async function saveLocalGroups(groups: StudentGroup[]): Promise<void> {
  await AsyncStorage.setItem('local_groups', JSON.stringify(groups));
}

export async function saveLocalGroupStudents(groupStudents: GroupStudent[]): Promise<void> {
  await AsyncStorage.setItem('local_group_students', JSON.stringify(groupStudents));
}

export async function saveLocalGroupAttendance(
  groupAttendance: GroupAttendanceRecord[]
): Promise<void> {
  await AsyncStorage.setItem('local_group_attendance', JSON.stringify(groupAttendance));
}

export async function saveLocalGroupBundle(params: {
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  groupAttendance?: GroupAttendanceRecord[];
}): Promise<void> {
  const pairs: Array<[string, string]> = [
    ['local_groups', JSON.stringify(params.groups)],
    ['local_group_students', JSON.stringify(params.groupStudents)],
  ];
  if (params.groupAttendance !== undefined) {
    pairs.push(['local_group_attendance', JSON.stringify(params.groupAttendance)]);
  }
  await AsyncStorage.multiSet(pairs);
}

export async function saveLocalStudentAndAttendance(
  students: Student[],
  attendance: AttendanceRecord[]
): Promise<void> {
  await AsyncStorage.multiSet([
    ['local_students', JSON.stringify(students)],
    ['local_attendance', JSON.stringify(attendance)],
  ]);
}
