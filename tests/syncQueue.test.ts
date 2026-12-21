import { describe, expect, it } from 'vitest';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  PaymentRecord,
} from '../types';
import {
  applyMutationResult,
  BASE_BACKOFF_MS,
  buildAttendanceDocId,
  buildGroupAttendanceDocId,
  computeBackoffMs,
  enqueueMutation,
  getDueMutations,
  getNextRetryDelayMs,
  isPermanentErrorCode,
  markMutationProcessing,
  MAX_BACKOFF_MS,
  MAX_RETRY_ATTEMPTS,
  overlayQueueOnAttendance,
  overlayQueueOnGroupAttendance,
  overlayQueueOnPayments,
  resetFailedMutations,
  resetStuckProcessingMutations,
  summarizeQueue,
} from '../sync/queueCore';
import { QueuedMutation } from '../sync/types';

describe('offline mutation queue core', () => {
  it('builds deterministic attendance doc IDs', () => {
    expect(buildAttendanceDocId('s1', '2026-09-05')).toBe('s1_2026-09-05');
    expect(buildGroupAttendanceDocId('g1', '2026-09-05')).toBe('g1_2026-09-05');
  });

  it('coalesces repeated attendance mutations and deduplicates identical operation IDs', () => {
    let q: QueuedMutation[] = [];
    q = enqueueMutation(q, {
      id: 'm1',
      uid: 'u1',
      now: 1000,
      payload: {
        kind: 'attendance.upsert',
        docId: 's1_2026-09-05',
        studentId: 's1',
        date: '2026-09-05',
        status: 'taught',
      },
    });
    // Duplicate idempotency key is a no-op
    q = enqueueMutation(q, {
      id: 'm1',
      uid: 'u1',
      now: 1100,
      payload: {
        kind: 'attendance.upsert',
        docId: 's1_2026-09-05',
        studentId: 's1',
        date: '2026-09-05',
        status: 'mutualSkipped',
      },
    });
    expect(q).toHaveLength(1);
    expect(q[0].payload.kind === 'attendance.upsert' && q[0].payload.status).toBe('taught');

    // New mutation for same student+date supersedes the pending upsert
    q = enqueueMutation(q, {
      id: 'm2',
      uid: 'u1',
      now: 1200,
      payload: {
        kind: 'attendance.upsert',
        docId: 's1_2026-09-05',
        studentId: 's1',
        date: '2026-09-05',
        status: 'teacherCancelled',
      },
    });
    expect(q).toHaveLength(1);
    expect(q[0].id).toBe('m2');
    expect(q[0].payload.kind === 'attendance.upsert' && q[0].payload.status).toBe('teacherCancelled');

    // Delete supersedes pending upsert
    q = enqueueMutation(q, {
      id: 'm3',
      uid: 'u1',
      now: 1300,
      payload: {
        kind: 'attendance.delete',
        docId: 's1_2026-09-05',
        studentId: 's1',
        date: '2026-09-05',
      },
    });
    expect(q).toHaveLength(1);
    expect(q[0].payload.kind).toBe('attendance.delete');
  });

  it('keeps group status and member roster mutations separate until group delete supersedes all', () => {
    let q: QueuedMutation[] = [];
    q = enqueueMutation(q, {
      id: 'm1',
      uid: 'u1',
      now: 1000,
      payload: {
        kind: 'groupAttendance.upsert',
        docId: 'g1_2026-09-05',
        groupId: 'g1',
        date: '2026-09-05',
        status: 'taught',
      },
    });
    q = enqueueMutation(q, {
      id: 'm2',
      uid: 'u1',
      now: 1001,
      payload: {
        kind: 'groupAttendance.setMember',
        docId: 'g1_2026-09-05',
        groupId: 'g1',
        date: '2026-09-05',
        studentId: 'gm1',
        status: 'present',
      },
    });
    q = enqueueMutation(q, {
      id: 'm3',
      uid: 'u1',
      now: 1002,
      payload: {
        kind: 'groupAttendance.setMember',
        docId: 'g1_2026-09-05',
        groupId: 'g1',
        date: '2026-09-05',
        studentId: 'gm2',
        status: 'absent',
      },
    });
    expect(q).toHaveLength(3);

    // Group delete wipes all pending status + member writes for that group+date
    q = enqueueMutation(q, {
      id: 'm4',
      uid: 'u1',
      now: 1003,
      payload: {
        kind: 'groupAttendance.delete',
        docId: 'g1_2026-09-05',
        groupId: 'g1',
        date: '2026-09-05',
      },
    });
    expect(q).toHaveLength(1);
    expect(q[0].id).toBe('m4');
  });

  it('orders due mutations in deterministic FIFO order and respects backoff timestamps', () => {
    let q: QueuedMutation[] = [];
    q = enqueueMutation(q, {
      id: 'b',
      uid: 'u1',
      now: 2000,
      payload: { kind: 'payment.delete', docId: 's2_2026-09', studentId: 's2', month: '2026-09' },
    });
    q = enqueueMutation(q, {
      id: 'a',
      uid: 'u1',
      now: 1000,
      payload: { kind: 'payment.delete', docId: 's1_2026-09', studentId: 's1', month: '2026-09' },
    });
    q = enqueueMutation(q, {
      id: 'other-user',
      uid: 'u2',
      now: 500,
      payload: { kind: 'payment.delete', docId: 's9_2026-09', studentId: 's9', month: '2026-09' },
    });

    expect(getDueMutations(q, 'u1', 1500).map((m) => m.id)).toEqual(['a']);
    expect(getDueMutations(q, 'u1', 2000).map((m) => m.id)).toEqual(['a', 'b']);

    // Transient failure pushes item into the future with deterministic backoff
    q = applyMutationResult(
      q,
      'a',
      { ok: false, errorMessage: 'offline', permanent: false },
      2000,
      0
    );
    expect(getDueMutations(q, 'u1', 2000).map((m) => m.id)).toEqual(['b']);
    expect(getNextRetryDelayMs(q, 'u1', 2000)).toBe(0); // 'b' is due now
    expect(getDueMutations(q, 'u1', 2000 + BASE_BACKOFF_MS).map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('computes capped exponential backoff with deterministic jitter bounds', () => {
    expect(computeBackoffMs(1, 0)).toBe(2000);
    expect(computeBackoffMs(2, 0)).toBe(4000);
    expect(computeBackoffMs(3, 0)).toBe(8000);
    expect(computeBackoffMs(10, 0)).toBe(MAX_BACKOFF_MS);
    expect(computeBackoffMs(1, 1)).toBe(2400);
    expect(computeBackoffMs(10, 1)).toBe(MAX_BACKOFF_MS);
  });

  it('classifies permanent errors and transitions retries to failed cleanly', () => {
    expect(isPermanentErrorCode('permission-denied')).toBe(true);
    expect(isPermanentErrorCode('unavailable')).toBe(false);
    expect(isPermanentErrorCode(null)).toBe(false);

    let q = enqueueMutation([], {
      id: 'm1',
      uid: 'u1',
      now: 1000,
      payload: { kind: 'payment.delete', docId: 's1_2026-09', studentId: 's1', month: '2026-09' },
    });

    // Transient failures up to MAX_RETRY_ATTEMPTS
    for (let attempt = 1; attempt < MAX_RETRY_ATTEMPTS; attempt += 1) {
      q = applyMutationResult(q, 'm1', { ok: false, errorMessage: 'net down', permanent: false }, 1000);
      expect(q[0].status).toBe('pending');
      expect(q[0].attempts).toBe(attempt);
    }
    q = applyMutationResult(q, 'm1', { ok: false, errorMessage: 'still down', permanent: false }, 1000);
    expect(q[0].status).toBe('failed');
    expect(q[0].attempts).toBe(MAX_RETRY_ATTEMPTS);

    // Manual reset requeues failed items
    q = resetFailedMutations(q, 'u1', 5000);
    expect(q[0].status).toBe('pending');
    expect(q[0].attempts).toBe(0);
    expect(q[0].nextAttemptAt).toBe(5000);
    expect(q[0].lastError).toBeNull();

    // Permanent error fails immediately
    q = applyMutationResult(q, 'm1', { ok: false, errorMessage: 'denied', permanent: true }, 6000);
    expect(q[0].status).toBe('failed');
    expect(q[0].attempts).toBe(1);
  });

  it('drops a failed in-flight mutation if a newer replacement is already queued', () => {
    let q = enqueueMutation([], {
      id: 'm1',
      uid: 'u1',
      now: 1000,
      payload: {
        kind: 'attendance.upsert',
        docId: 's1_2026-09-05',
        studentId: 's1',
        date: '2026-09-05',
        status: 'taught',
      },
    });
    q = markMutationProcessing(q, 'm1');
    q = enqueueMutation(q, {
      id: 'm2',
      uid: 'u1',
      now: 1100,
      payload: {
        kind: 'attendance.upsert',
        docId: 's1_2026-09-05',
        studentId: 's1',
        date: '2026-09-05',
        status: 'mutualSkipped',
      },
    });
    expect(q).toHaveLength(2);

    q = applyMutationResult(q, 'm1', { ok: false, errorMessage: 'stale failure', permanent: true }, 1200);
    expect(q).toHaveLength(1);
    expect(q[0].id).toBe('m2');
    expect(q[0].status).toBe('pending');
  });

  it('recovers stuck processing items on restart and summarizes per user', () => {
    let q = enqueueMutation([], {
      id: 'm1',
      uid: 'u1',
      now: 1000,
      payload: { kind: 'payment.delete', docId: 's1_2026-09', studentId: 's1', month: '2026-09' },
    });
    q = markMutationProcessing(q, 'm1');
    q = resetStuckProcessingMutations(q, 9000);
    expect(q[0].status).toBe('pending');
    expect(q[0].nextAttemptAt).toBe(9000);

    expect(summarizeQueue(q, 'u1', { isFlushing: false, lastSyncedAt: 4000 })).toEqual({
      pendingCount: 1,
      failedCount: 0,
      isFlushing: false,
      lastSyncedAt: 4000,
      lastError: null,
    });
    expect(summarizeQueue(q, 'other', { isFlushing: false, lastSyncedAt: null }).pendingCount).toBe(0);
  });

  it('overlays pending attendance, group roster, and payment mutations without mutating server snapshots', () => {
    const serverAttendance: AttendanceRecord[] = [
      { id: 'rand_1', studentId: 's1', date: '2026-09-01', status: 'taught' },
      { id: 'rand_2', studentId: 's2', date: '2026-09-02', status: 'taught' },
    ];
    const serverGroups: GroupAttendanceRecord[] = [
      { id: 'gdoc_1', groupId: 'g1', date: '2026-09-03', status: 'taught', memberAttendance: { gm1: 'present' } },
    ];
    const serverPayments: PaymentRecord[] = [
      { id: 's1_2026-09', studentId: 's1', month: '2026-09', paidAt: '2026-09-10T00:00:00Z', amountPaid: 1000 },
    ];

    let q: QueuedMutation[] = [];
    q = enqueueMutation(q, {
      id: 'a1',
      uid: 'u1',
      now: 1,
      payload: {
        kind: 'attendance.upsert',
        docId: 'rand_1',
        studentId: 's1',
        date: '2026-09-01',
        status: 'studentCancelled',
      },
    });
    q = enqueueMutation(q, {
      id: 'a2',
      uid: 'u1',
      now: 2,
      payload: { kind: 'attendance.delete', docId: 'rand_2', studentId: 's2', date: '2026-09-02' },
    });
    q = enqueueMutation(q, {
      id: 'g1',
      uid: 'u1',
      now: 3,
      payload: {
        kind: 'groupAttendance.setMember',
        docId: 'gdoc_1',
        groupId: 'g1',
        date: '2026-09-03',
        studentId: 'gm2',
        status: 'absent',
      },
    });
    q = enqueueMutation(q, {
      id: 'p1',
      uid: 'u1',
      now: 4,
      payload: {
        kind: 'payment.upsert',
        docId: 's2_2026-09',
        payment: { studentId: 's2', month: '2026-09', paidAt: '2026-09-12T00:00:00Z', amountPaid: 500 },
      },
    });
    q = enqueueMutation(q, {
      id: 'p2',
      uid: 'u1',
      now: 5,
      payload: { kind: 'payment.delete', docId: 's1_2026-09', studentId: 's1', month: '2026-09' },
    });

    const nextAttendance = overlayQueueOnAttendance(serverAttendance, q, 'u1');
    expect(nextAttendance).toEqual([
      { id: 'rand_1', studentId: 's1', date: '2026-09-01', status: 'studentCancelled' },
    ]);
    expect(serverAttendance).toHaveLength(2);

    const nextGroups = overlayQueueOnGroupAttendance(serverGroups, q, 'u1');
    expect(nextGroups[0].memberAttendance).toEqual({ gm1: 'present', gm2: 'absent' });
    expect(serverGroups[0].memberAttendance).toEqual({ gm1: 'present' });

    const nextPayments = overlayQueueOnPayments(serverPayments, q, 'u1');
    expect(nextPayments).toEqual([
      { id: 's2_2026-09', studentId: 's2', month: '2026-09', paidAt: '2026-09-12T00:00:00Z', amountPaid: 500 },
    ]);
    expect(serverPayments).toHaveLength(1);
  });
});
