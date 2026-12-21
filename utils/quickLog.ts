import { AttendanceStatus, Student, StudentGroup } from '../types';

export const MAX_QUICK_LOG_INPUT_LENGTH = 500;
export const MAX_QUICK_LOG_ACTIONS = 8;

const VALID_STATUSES: ReadonlySet<AttendanceStatus> = new Set([
  'taught',
  'studentCancelled',
  'teacherCancelled',
  'mutualSkipped',
]);

export interface QuickLogRosterItem {
  id: string;
  name: string;
  subject: string;
  type: 'student' | 'group';
}

export interface QuickLogContext {
  today: string; // local 'YYYY-MM-DD'
  roster: QuickLogRosterItem[];
}

export type QuickLogAction =
  | {
      kind: 'setAttendance';
      targetId: string;
      targetName: string;
      date: string;
      status: AttendanceStatus;
    }
  | {
      kind: 'clearAttendance';
      targetId: string;
      targetName: string;
      date: string;
    }
  | {
      kind: 'setGroupAttendance';
      targetId: string;
      targetName: string;
      date: string;
      status: AttendanceStatus;
    }
  | {
      kind: 'markPaid';
      targetId: string;
      targetName: string;
      month: string;
    }
  | {
      kind: 'markPending';
      targetId: string;
      targetName: string;
      month: string;
    };

export interface ValidatedQuickLogResult {
  actions: QuickLogAction[];
  warnings: string[];
  rejectedCount: number;
}

/**
 * Validates that a string is a real Gregorian calendar date (`YYYY-MM-DD`).
 */
export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Validates a `YYYY-MM` month key (`01`–`12`).
 */
export function isValidMonthKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

export function isValidAttendanceStatus(value: unknown): value is AttendanceStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value as AttendanceStatus);
}

/**
 * Builds the minimal anonymized roster context sent to the Quick Log parser.
 * Deliberately excludes emails, rates, discounts, phone numbers, and history.
 */
export function buildQuickLogContext(
  students: readonly Student[],
  groups: readonly StudentGroup[],
  today: string
): QuickLogContext {
  const roster: QuickLogRosterItem[] = [
    ...students.map((student) => ({
      id: student.id,
      name: student.name,
      subject: student.subject,
      type: 'student' as const,
    })),
    ...groups.map((group) => ({
      id: group.id,
      name: group.name,
      subject: group.subject,
      type: 'group' as const,
    })),
  ];

  return { today, roster };
}

function actionDedupeKey(action: QuickLogAction): string {
  switch (action.kind) {
    case 'setAttendance':
    case 'clearAttendance':
      return `att:${action.targetId}:${action.date}`;
    case 'setGroupAttendance':
      return `gatt:${action.targetId}:${action.date}`;
    case 'markPaid':
    case 'markPending':
      return `pay:${action.targetId}:${action.month}`;
  }
}

/**
 * Deterministically validates untrusted LLM/proxy output against the tutor's
 * real student/group roster, calendar dates, and allowed status enums.
 * Any hallucinated ID, impossible date, or unsupported action is rejected.
 */
export function validateQuickLogResponse(
  raw: unknown,
  students: readonly Student[],
  groups: readonly StudentGroup[]
): ValidatedQuickLogResult {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  const warnings: string[] = [];
  if (typeof raw === 'object' && raw !== null && 'warnings' in raw) {
    const rawWarnings = (raw as { warnings: unknown }).warnings;
    if (Array.isArray(rawWarnings)) {
      rawWarnings.forEach((item) => {
        if (typeof item === 'string' && item.trim().length > 0) {
          warnings.push(item.trim().slice(0, 200));
        }
      });
    }
  }

  const rawActions =
    typeof raw === 'object' && raw !== null && 'actions' in raw
      ? (raw as { actions: unknown }).actions
      : [];

  if (!Array.isArray(rawActions)) {
    return { actions: [], warnings, rejectedCount: 0 };
  }

  const deduped = new Map<string, QuickLogAction>();
  let rejectedCount = 0;

  for (const item of rawActions) {
    if (typeof item !== 'object' || item === null) {
      rejectedCount += 1;
      continue;
    }

    const candidate = item as Record<string, unknown>;
    const kind = candidate.kind;
    const targetId = typeof candidate.targetId === 'string' ? candidate.targetId : '';

    let validated: QuickLogAction | null = null;

    if (kind === 'setAttendance') {
      const student = studentMap.get(targetId);
      if (student && isValidDateKey(candidate.date) && isValidAttendanceStatus(candidate.status)) {
        validated = {
          kind: 'setAttendance',
          targetId: student.id,
          targetName: student.name,
          date: candidate.date,
          status: candidate.status,
        };
      }
    } else if (kind === 'clearAttendance') {
      const student = studentMap.get(targetId);
      if (student && isValidDateKey(candidate.date)) {
        validated = {
          kind: 'clearAttendance',
          targetId: student.id,
          targetName: student.name,
          date: candidate.date,
        };
      }
    } else if (kind === 'setGroupAttendance') {
      const group = groupMap.get(targetId);
      if (group && isValidDateKey(candidate.date) && isValidAttendanceStatus(candidate.status)) {
        validated = {
          kind: 'setGroupAttendance',
          targetId: group.id,
          targetName: group.name,
          date: candidate.date,
          status: candidate.status,
        };
      }
    } else if (kind === 'markPaid' || kind === 'markPending') {
      const student = studentMap.get(targetId);
      if (student && isValidMonthKey(candidate.month)) {
        validated = {
          kind,
          targetId: student.id,
          targetName: student.name,
          month: candidate.month,
        };
      }
    }

    if (!validated) {
      rejectedCount += 1;
      continue;
    }

    const key = actionDedupeKey(validated);
    if (!deduped.has(key) && deduped.size >= MAX_QUICK_LOG_ACTIONS) {
      rejectedCount += 1;
      continue;
    }
    deduped.set(key, validated);
  }

  if (rejectedCount > 0) {
    warnings.push(
      `${rejectedCount} invalid or unsupported ${rejectedCount === 1 ? 'suggestion was' : 'suggestions were'} ignored.`
    );
  }

  return {
    actions: Array.from(deduped.values()),
    warnings,
    rejectedCount,
  };
}
