import {
  AttendanceRecord,
  GrantSections,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  RateType,
  Student,
  StudentGroup,
} from '../types';

export const LOCAL_STORAGE_KEYS = [
  'local_students',
  'local_attendance',
  'local_payments',
  'local_groups',
  'local_group_students',
  'local_group_attendance',
] as const;

export const LOCAL_MODE_SHARING_ERROR =
  'Sign in to share a record — shared access needs a cloud account.';

export interface TuitionStats {
  activeTuitions: number;
  classesThisMonth: number;
  earningsThisMonth: number;
  earningsDelta: number | null;
}

export interface NewStudentInput {
  name: string;
  subject: string;
  rateType: RateType;
  rate: number;
  daysPerWeek: number | null;
  daysPerMonth: number | null;
  scheduleDays: number[];
  scheduleTimes: Record<string, string>;
}

export interface InitialViewerAccess {
  email: string;
  sections: GrantSections;
}

export interface NewGroupStudentInput {
  name: string;
  discount: number;
}

export interface NewGroupInput {
  name: string;
  subject: string;
  rateType: RateType;
  rate: number;
  daysPerWeek: number | null;
  daysPerMonth: number | null;
  members: Array<NewGroupStudentInput & { viewerAccess?: InitialViewerAccess }>;
  scheduleDays: number[];
  scheduleTimes: Record<string, string>;
}

export interface TuitionDataSnapshot {
  students: Student[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  groupAttendance: GroupAttendanceRecord[];
}
