import { AttendanceStatus, MemberAttendanceStatus, PaymentRecord } from '../types';

export type MutationStatus = 'pending' | 'processing' | 'failed';

export type QueuedMutationPayload =
  | {
      kind: 'attendance.upsert';
      docId: string;
      studentId: string;
      date: string;
      status: AttendanceStatus;
    }
  | {
      kind: 'attendance.delete';
      docId: string;
      studentId: string;
      date: string;
    }
  | {
      kind: 'groupAttendance.upsert';
      docId: string;
      groupId: string;
      date: string;
      status: AttendanceStatus;
    }
  | {
      kind: 'groupAttendance.delete';
      docId: string;
      groupId: string;
      date: string;
    }
  | {
      kind: 'groupAttendance.setMember';
      docId: string;
      groupId: string;
      date: string;
      studentId: string;
      status: MemberAttendanceStatus | null;
    }
  | {
      kind: 'payment.upsert';
      docId: string;
      payment: Omit<PaymentRecord, 'id'>;
    }
  | {
      kind: 'payment.delete';
      docId: string;
      studentId: string;
      month: string;
    };

export type MutationKind = QueuedMutationPayload['kind'];

export interface QueuedMutation {
  id: string;
  coalesceKey: string;
  uid: string;
  payload: QueuedMutationPayload;
  createdAt: number;
  updatedAt: number;
  attempts: number;
  nextAttemptAt: number;
  status: MutationStatus;
  lastError: string | null;
}

export type MutationOutcome =
  | { ok: true }
  | { ok: false; errorMessage: string; permanent: boolean };

export interface SyncStatusSnapshot {
  pendingCount: number;
  failedCount: number;
  isFlushing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
}
