import {
  AttendanceRecord,
  GroupAttendanceRecord,
  PaymentRecord,
} from '../types';
import {
  MutationOutcome,
  QueuedMutation,
  QueuedMutationPayload,
  SyncStatusSnapshot,
} from './types';

export const MAX_RETRY_ATTEMPTS = 6;
export const BASE_BACKOFF_MS = 2_000;
export const MAX_BACKOFF_MS = 60_000;

const PERMANENT_ERROR_CODES = new Set([
  'permission-denied',
  'invalid-argument',
  'failed-precondition',
  'unauthenticated',
  'out-of-range',
  'unimplemented',
]);

export function buildAttendanceDocId(studentId: string, date: string): string {
  return `${studentId}_${date}`.replaceAll('/', '_');
}

export function buildGroupAttendanceDocId(groupId: string, date: string): string {
  return `${groupId}_${date}`.replaceAll('/', '_');
}

export function buildCoalesceKey(uid: string, payload: QueuedMutationPayload): string {
  switch (payload.kind) {
    case 'attendance.upsert':
    case 'attendance.delete':
      return `attendance:${uid}:${payload.studentId}:${payload.date}`;
    case 'groupAttendance.upsert':
    case 'groupAttendance.delete':
      return `groupAttendance:${uid}:${payload.groupId}:${payload.date}`;
    case 'groupAttendance.setMember':
      return `groupMember:${uid}:${payload.groupId}:${payload.date}:${payload.studentId}`;
    case 'payment.upsert':
    case 'payment.delete':
      return `payment:${uid}:${payload.docId}`;
  }
}

function isGroupMemberForRecord(
  item: QueuedMutation,
  uid: string,
  groupId: string,
  date: string
): boolean {
  return (
    item.uid === uid &&
    item.payload.kind === 'groupAttendance.setMember' &&
    item.payload.groupId === groupId &&
    item.payload.date === date
  );
}

/**
 * Deterministic capped exponential backoff with optional jitter.
 * When `jitterRatio` is omitted (0), output is strictly deterministic.
 */
export function computeBackoffMs(attempts: number, jitterRatio = 0): number {
  const safeAttempts = Math.max(1, attempts);
  const raw = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** (safeAttempts - 1));
  const clampedJitter = Math.max(0, Math.min(1, jitterRatio));
  return Math.min(MAX_BACKOFF_MS, Math.round(raw * (1 + clampedJitter * 0.2)));
}

export function isPermanentErrorCode(code: string | undefined | null): boolean {
  if (!code) return false;
  return PERMANENT_ERROR_CODES.has(code);
}

export function extractErrorInfo(error: unknown): { errorMessage: string; permanent: boolean } {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Sync failed — will retry automatically.';
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : null;
  return {
    errorMessage: message,
    permanent: isPermanentErrorCode(code),
  };
}

/**
 * Pure enqueue with deterministic last-write-wins coalescing per `coalesceKey`.
 * Deleting a group attendance record also supersedes any pending member roster
 * edits targeting that same group/date.
 */
export function enqueueMutation(
  queue: readonly QueuedMutation[],
  params: {
    id: string;
    uid: string;
    payload: QueuedMutationPayload;
    now: number;
  }
): QueuedMutation[] {
  const { id, uid, payload, now } = params;

  // Idempotent guard: re-enqueueing the exact same operation ID is a no-op.
  if (queue.some((item) => item.id === id)) {
    return [...queue];
  }

  const coalesceKey = buildCoalesceKey(uid, payload);

  const filtered = queue.filter((item) => {
    if (item.status === 'processing') return true;
    if (item.coalesceKey === coalesceKey) return false;
    if (
      payload.kind === 'groupAttendance.delete' &&
      isGroupMemberForRecord(item, uid, payload.groupId, payload.date)
    ) {
      return false;
    }
    return true;
  });

  const nextItem: QueuedMutation = {
    id,
    coalesceKey,
    uid,
    payload,
    createdAt: now,
    updatedAt: now,
    attempts: 0,
    nextAttemptAt: now,
    status: 'pending',
    lastError: null,
  };

  return [...filtered, nextItem];
}

/**
 * Returns queued items ready for execution in deterministic FIFO order.
 */
export function getDueMutations(
  queue: readonly QueuedMutation[],
  uid: string,
  now: number
): QueuedMutation[] {
  return queue
    .filter((item) => item.uid === uid && item.status === 'pending' && item.nextAttemptAt <= now)
    .sort((a, b) => (a.createdAt !== b.createdAt ? a.createdAt - b.createdAt : a.id.localeCompare(b.id)));
}

export function getNextRetryDelayMs(
  queue: readonly QueuedMutation[],
  uid: string,
  now: number
): number | null {
  let earliest: number | null = null;
  for (const item of queue) {
    if (item.uid !== uid || item.status !== 'pending') continue;
    if (earliest === null || item.nextAttemptAt < earliest) {
      earliest = item.nextAttemptAt;
    }
  }
  if (earliest === null) return null;
  return Math.max(0, earliest - now);
}

export function markMutationProcessing(
  queue: readonly QueuedMutation[],
  mutationId: string
): QueuedMutation[] {
  return queue.map((item) =>
    item.id === mutationId ? { ...item, status: 'processing' } : item
  );
}

export function applyMutationResult(
  queue: readonly QueuedMutation[],
  mutationId: string,
  outcome: MutationOutcome,
  now: number,
  jitterRatio = 0
): QueuedMutation[] {
  if (outcome.ok) {
    return queue.filter((item) => item.id !== mutationId);
  }

  const target = queue.find((item) => item.id === mutationId);
  if (!target) return [...queue];

  // If a newer mutation for the same coalesceKey is already queued, drop the
  // failed superseded attempt instead of leaving a phantom failure banner.
  const hasNewerReplacement = queue.some(
    (item) =>
      item.id !== mutationId &&
      item.coalesceKey === target.coalesceKey &&
      item.status !== 'failed' &&
      item.createdAt >= target.createdAt
  );
  if (hasNewerReplacement) {
    return queue.filter((item) => item.id !== mutationId);
  }

  return queue.map((item) => {
    if (item.id !== mutationId) return item;
    const attempts = item.attempts + 1;
    const shouldFail = outcome.permanent || attempts >= MAX_RETRY_ATTEMPTS;
    if (shouldFail) {
      return {
        ...item,
        attempts,
        status: 'failed',
        updatedAt: now,
        lastError: outcome.errorMessage,
      };
    }
    return {
      ...item,
      attempts,
      status: 'pending',
      updatedAt: now,
      nextAttemptAt: now + computeBackoffMs(attempts, jitterRatio),
      lastError: outcome.errorMessage,
    };
  });
}

export function resetFailedMutations(
  queue: readonly QueuedMutation[],
  uid: string,
  now: number
): QueuedMutation[] {
  return queue.map((item) =>
    item.uid === uid && item.status === 'failed'
      ? {
          ...item,
          status: 'pending',
          attempts: 0,
          nextAttemptAt: now,
          updatedAt: now,
          lastError: null,
        }
      : item
  );
}

export function resetStuckProcessingMutations(
  queue: readonly QueuedMutation[],
  now: number
): QueuedMutation[] {
  return queue.map((item) =>
    item.status === 'processing'
      ? { ...item, status: 'pending', nextAttemptAt: now, updatedAt: now }
      : item
  );
}

export function summarizeQueue(
  queue: readonly QueuedMutation[],
  uid: string | null,
  runtime: { isFlushing: boolean; lastSyncedAt: number | null }
): SyncStatusSnapshot {
  if (!uid) {
    return {
      pendingCount: 0,
      failedCount: 0,
      isFlushing: false,
      lastSyncedAt: null,
      lastError: null,
    };
  }

  let pendingCount = 0;
  let failedCount = 0;
  let lastError: string | null = null;

  for (const item of queue) {
    if (item.uid !== uid) continue;
    if (item.status === 'failed') {
      failedCount += 1;
      lastError = item.lastError ?? lastError;
    } else {
      pendingCount += 1;
      if (!lastError && item.lastError) lastError = item.lastError;
    }
  }

  return {
    pendingCount,
    failedCount,
    isFlushing: runtime.isFlushing,
    lastSyncedAt: runtime.lastSyncedAt,
    lastError,
  };
}

// ---------------------------------------------------------------------------
// Optimistic read overlays — keep UI state consistent with queued writes even
// when Firestore emits stale snapshots during reconnect/retry windows.
// ---------------------------------------------------------------------------
function sortUserMutations(queue: readonly QueuedMutation[], uid: string): QueuedMutation[] {
  return queue
    .filter((item) => item.uid === uid)
    .sort((a, b) => (a.createdAt !== b.createdAt ? a.createdAt - b.createdAt : a.id.localeCompare(b.id)));
}

export function overlayQueueOnAttendance(
  serverRecords: readonly AttendanceRecord[],
  queue: readonly QueuedMutation[],
  uid: string | null
): AttendanceRecord[] {
  if (!uid) return [...serverRecords];
  const mutations = sortUserMutations(queue, uid).filter(
    (item) =>
      item.payload.kind === 'attendance.upsert' || item.payload.kind === 'attendance.delete'
  );
  if (mutations.length === 0) return [...serverRecords];

  let next = [...serverRecords];
  for (const item of mutations) {
    const payload = item.payload;
    if (payload.kind === 'attendance.upsert') {
      const idx = next.findIndex(
        (r) => r.id === payload.docId || (r.studentId === payload.studentId && r.date === payload.date)
      );
      const record: AttendanceRecord = {
        id: idx >= 0 ? next[idx].id : payload.docId,
        studentId: payload.studentId,
        date: payload.date,
        status: payload.status,
      };
      if (idx >= 0) next[idx] = record;
      else next.push(record);
    } else if (payload.kind === 'attendance.delete') {
      next = next.filter(
        (r) => r.id !== payload.docId && !(r.studentId === payload.studentId && r.date === payload.date)
      );
    }
  }
  return next;
}

export function overlayQueueOnGroupAttendance(
  serverRecords: readonly GroupAttendanceRecord[],
  queue: readonly QueuedMutation[],
  uid: string | null
): GroupAttendanceRecord[] {
  if (!uid) return [...serverRecords];
  const mutations = sortUserMutations(queue, uid).filter(
    (item) =>
      item.payload.kind === 'groupAttendance.upsert' ||
      item.payload.kind === 'groupAttendance.delete' ||
      item.payload.kind === 'groupAttendance.setMember'
  );
  if (mutations.length === 0) return [...serverRecords];

  let next = serverRecords.map((record) => ({
    ...record,
    memberAttendance: { ...record.memberAttendance },
  }));

  for (const item of mutations) {
    const payload = item.payload;
    if (payload.kind === 'groupAttendance.upsert') {
      const idx = next.findIndex(
        (r) => r.id === payload.docId || (r.groupId === payload.groupId && r.date === payload.date)
      );
      if (idx >= 0) {
        next[idx] = { ...next[idx], status: payload.status };
      } else {
        next.push({
          id: payload.docId,
          groupId: payload.groupId,
          date: payload.date,
          status: payload.status,
          memberAttendance: {},
        });
      }
    } else if (payload.kind === 'groupAttendance.setMember') {
      const idx = next.findIndex(
        (r) => r.id === payload.docId || (r.groupId === payload.groupId && r.date === payload.date)
      );
      if (idx >= 0) {
        const updatedMembers = { ...next[idx].memberAttendance };
        if (payload.status) updatedMembers[payload.studentId] = payload.status;
        else delete updatedMembers[payload.studentId];
        next[idx] = { ...next[idx], memberAttendance: updatedMembers };
      } else if (payload.status) {
        next.push({
          id: payload.docId,
          groupId: payload.groupId,
          date: payload.date,
          status: 'taught',
          memberAttendance: { [payload.studentId]: payload.status },
        });
      }
    } else if (payload.kind === 'groupAttendance.delete') {
      next = next.filter(
        (r) => r.id !== payload.docId && !(r.groupId === payload.groupId && r.date === payload.date)
      );
    }
  }
  return next;
}

export function overlayQueueOnPayments(
  serverRecords: readonly PaymentRecord[],
  queue: readonly QueuedMutation[],
  uid: string | null
): PaymentRecord[] {
  if (!uid) return [...serverRecords];
  const mutations = sortUserMutations(queue, uid).filter(
    (item) => item.payload.kind === 'payment.upsert' || item.payload.kind === 'payment.delete'
  );
  if (mutations.length === 0) return [...serverRecords];

  let next = [...serverRecords];
  for (const item of mutations) {
    const payload = item.payload;
    if (payload.kind === 'payment.upsert') {
      const record: PaymentRecord = { id: payload.docId, ...payload.payment };
      const idx = next.findIndex((p) => p.id === payload.docId);
      if (idx >= 0) next[idx] = record;
      else next.push(record);
    } else if (payload.kind === 'payment.delete') {
      next = next.filter((p) => p.id !== payload.docId);
    }
  }
  return next;
}
