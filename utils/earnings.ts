import { AttendanceRecord, Student } from '../types';
import { isSameMonth } from './date';

// A flatMonthly student contributes their full rate once, IF they had at
// least one taught session that month. A perClass student contributes
// rate × taught-session-count.
export function computeStudentEarningsForMonth(
  student: Student,
  attendance: AttendanceRecord[],
  year: number,
  month: number
): number {
  const count = attendance.filter(
    (a) => a.studentId === student.id && a.status === 'taught' && isSameMonth(a.date, year, month)
  ).length;
  if (count === 0) return 0;
  return student.rateType === 'flatMonthly' ? student.rate : student.rate * count;
}

export function computeEarningsForMonth(
  students: Student[],
  attendance: AttendanceRecord[],
  year: number,
  month: number
): number {
  return students.reduce(
    (sum, student) => sum + computeStudentEarningsForMonth(student, attendance, year, month),
    0
  );
}
