import {
  AttendanceRecord,
  AttendanceStatus,
  GrantSections,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  RateType,
  Student,
  StudentGroup,
} from '../types';
import {
  InitialViewerAccess,
  NewGroupInput,
  NewGroupStudentInput,
  TuitionStats,
} from '../repositories/types';
import { isSameMonth, toDateKey } from './date';
import {
  computeEarningsForMonth,
  computeGroupMemberEarningsForMonth,
  computeStudentEarningsForMonth,
} from './earnings';

export const ACCENT_PALETTE = ['#A855F7', '#38BDF8', '#34D399', '#FBBF24', '#F472B6', '#FB923C'];

export const DEFAULT_GRANT_SECTIONS: GrantSections = {
  attendance: true,
  payments: true,
  reports: true,
};

export function pickAccentColor(existingCount: number): string {
  return ACCENT_PALETTE[existingCount % ACCENT_PALETTE.length];
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function generateDemoAttendance(
  students: Student[],
  now: Date = new Date()
): Omit<AttendanceRecord, 'id'>[] {
  const records: Omit<AttendanceRecord, 'id'>[] = [];

  students.forEach((student, idx) => {
    if (!student.isActive) return;

    for (let monthOffset = -1; monthOffset <= 0; monthOffset++) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
      const sessionCount = 4 + ((idx + monthOffset + 2) % 3);

      for (let i = 0; i < sessionCount; i++) {
        const day = Math.min(3 + i * 6 + idx, 27);
        const date = new Date(monthDate.getFullYear(), monthDate.getMonth(), day);
        if (date > now) continue;

        const isLastSessionThisMonth = monthOffset === 0 && i === sessionCount - 1;
        const status: AttendanceStatus =
          isLastSessionThisMonth && idx === 0 ? 'mutualSkipped' : 'taught';

        records.push({ studentId: student.id, date: toDateKey(date), status });
      }
    }
  });

  return records;
}

export function validateNewGroupInput(
  data: NewGroupInput,
  viewerAccess?: InitialViewerAccess
): {
  sharedEmails: string[];
  viewerEmail: string | null;
} {
  if (data.members.length === 0) throw new Error('Add at least one student to the group.');
  if (data.members.length > 20) throw new Error('A group can contain up to 20 students.');
  if (!data.name.trim() || !data.subject.trim()) {
    throw new Error('Enter the group name and shared subject.');
  }
  if (!Number.isFinite(data.rate) || data.rate <= 0) {
    throw new Error('Enter a valid shared monthly fee.');
  }
  const classCount = data.rateType === 'flatMonthly' ? data.daysPerWeek : data.daysPerMonth;
  if (!classCount || classCount <= 0) {
    throw new Error('Enter a valid shared class count.');
  }
  if (data.members.some((member) => !member.name.trim())) {
    throw new Error('Every group student needs a name.');
  }
  if (
    data.members.some(
      (member) =>
        !Number.isFinite(member.discount) || member.discount < 0 || member.discount > data.rate
    )
  ) {
    throw new Error('Every discount must be between zero and the shared monthly fee.');
  }

  const sharedEmails = data.members
    .map((member) => (member.viewerAccess?.email ? normalizeEmail(member.viewerAccess.email) : ''))
    .filter(Boolean);
  if (new Set(sharedEmails).size !== sharedEmails.length) {
    throw new Error('Each group student must use a different shared-access email.');
  }

  const viewerEmail = viewerAccess ? normalizeEmail(viewerAccess.email) : null;
  if (viewerEmail && sharedEmails.includes(viewerEmail)) {
    throw new Error('The group-wide email must be different from every student access email.');
  }
  return { sharedEmails, viewerEmail };
}

export function validateNewGroupStudentInput(
  group: StudentGroup | undefined,
  data: NewGroupStudentInput,
  existingMembers: GroupStudent[],
  viewerAccess?: InitialViewerAccess
): { group: StudentGroup; email: string | null } {
  if (!group) throw new Error('That group no longer exists.');
  if (group.memberIds.length >= 20) throw new Error('A group can contain up to 20 students.');
  if (!data.name.trim()) throw new Error('Enter the student name.');
  if (!Number.isFinite(data.discount) || data.discount < 0 || data.discount > group.rate) {
    throw new Error('Discount must be between zero and the shared monthly fee.');
  }
  const email = viewerAccess ? normalizeEmail(viewerAccess.email) : null;
  if (
    email &&
    (email === group.viewerEmail ||
      existingMembers.some((member) => member.groupId === group.id && member.viewerEmail === email))
  ) {
    throw new Error('Use a shared-access email that is not already assigned in this group.');
  }
  return { group, email };
}

export function buildPaymentPayload(params: {
  studentId: string;
  month: string;
  students: Student[];
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  attendance: AttendanceRecord[];
  groupAttendance: GroupAttendanceRecord[];
  customSnapshot?: Partial<PaymentRecord>;
  nowIso?: string;
}): { paymentId: string; payload: Omit<PaymentRecord, 'id'> } {
  const {
    studentId,
    month,
    students,
    groups,
    groupStudents,
    attendance,
    groupAttendance,
    customSnapshot,
    nowIso = new Date().toISOString(),
  } = params;

  const paymentId = `${studentId}_${month}`;
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;

  let amountDue = 0;
  let rateSnapshot = 0;
  let rateTypeSnapshot: RateType = 'flatMonthly';
  let discountSnapshot = 0;
  let groupId: string | null = null;

  const student = students.find((s) => s.id === studentId);
  if (student) {
    amountDue = computeStudentEarningsForMonth(student, attendance, year, monthIdx);
    rateSnapshot = student.rate;
    rateTypeSnapshot = student.rateType;
    discountSnapshot = 0;
    groupId = null;
  } else {
    const groupStudent = groupStudents.find((s) => s.id === studentId);
    const group = groups.find(
      (g) => g.id === groupStudent?.groupId || g.memberIds.includes(studentId)
    );
    if (group) {
      const member = groupStudent ?? students.find((s) => s.id === studentId);
      const normalizedMember: GroupStudent = member
        ? {
            id: member.id,
            groupId: group.id,
            name: member.name,
            discount: (member as GroupStudent).discount ?? 0,
            isActive: member.isActive,
            color: member.color,
            createdAt: member.createdAt,
            viewerEmail: member.viewerEmail,
            rateType: member.rateType,
            rate: member.rate,
          }
        : {
            id: studentId,
            groupId: group.id,
            name: 'Unknown',
            discount: 0,
            isActive: true,
            color: '#3B82F6',
            createdAt: nowIso,
            viewerEmail: null,
          };
      amountDue = computeGroupMemberEarningsForMonth(
        group,
        normalizedMember,
        group.id,
        groupAttendance,
        year,
        monthIdx
      );
      rateSnapshot = normalizedMember.rate ?? group.rate ?? 0;
      rateTypeSnapshot = normalizedMember.rateType ?? group.rateType ?? 'flatMonthly';
      discountSnapshot = normalizedMember.discount ?? 0;
      groupId = group.id;
    }
  }

  // Round to 2 decimal places to avoid floating point anomalies in stored records.
  const roundedAmountDue = Math.round(amountDue * 100) / 100;

  return {
    paymentId,
    payload: {
      studentId,
      month,
      paidAt: customSnapshot?.paidAt ?? nowIso,
      amountDue: customSnapshot?.amountDue ?? roundedAmountDue,
      amountPaid: customSnapshot?.amountPaid ?? roundedAmountDue,
      rateSnapshot: customSnapshot?.rateSnapshot ?? rateSnapshot,
      rateTypeSnapshot: customSnapshot?.rateTypeSnapshot ?? rateTypeSnapshot,
      discountSnapshot: customSnapshot?.discountSnapshot ?? discountSnapshot,
      groupId: customSnapshot?.groupId !== undefined ? customSnapshot.groupId : groupId,
    },
  };
}

export function computeTuitionStats(params: {
  students: Student[];
  attendance: AttendanceRecord[];
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  groupAttendance: GroupAttendanceRecord[];
  now?: Date;
}): TuitionStats {
  const { students, attendance, groups, groupStudents, groupAttendance, now = new Date() } = params;
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const taughtThisMonth = attendance.filter(
    (a) => a.status === 'taught' && isSameMonth(a.date, now.getFullYear(), now.getMonth())
  );

  const earningsThisMonth = computeEarningsForMonth(
    students,
    attendance,
    now.getFullYear(),
    now.getMonth()
  );
  const earningsLastMonth = computeEarningsForMonth(
    students,
    attendance,
    prev.getFullYear(),
    prev.getMonth()
  );

  const computeGroupsTotal = (year: number, month: number) =>
    groups.reduce((sum, group) => {
      if (!group.isActive) return sum;
      const members = groupStudents.filter(
        (member) => group.memberIds.includes(member.id) && member.isActive
      );
      return (
        sum +
        members.reduce(
          (memberTotal, member) =>
            memberTotal +
            computeGroupMemberEarningsForMonth(group, member, group.id, groupAttendance, year, month),
          0
        )
      );
    }, 0);

  const totalEarningsThisMonth =
    earningsThisMonth + computeGroupsTotal(now.getFullYear(), now.getMonth());
  const totalEarningsLastMonth =
    earningsLastMonth + computeGroupsTotal(prev.getFullYear(), prev.getMonth());

  const earningsDelta =
    totalEarningsLastMonth > 0
      ? Math.round(((totalEarningsThisMonth - totalEarningsLastMonth) / totalEarningsLastMonth) * 100)
      : null;

  return {
    activeTuitions:
      students.filter((s) => s.isActive).length + groups.filter((group) => group.isActive).length,
    classesThisMonth:
      taughtThisMonth.length +
      groupAttendance.filter(
        (record) =>
          record.status === 'taught' && isSameMonth(record.date, now.getFullYear(), now.getMonth())
      ).length,
    earningsThisMonth: totalEarningsThisMonth,
    earningsDelta,
  };
}
