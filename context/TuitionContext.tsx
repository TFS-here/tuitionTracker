import React, { createContext, useContext, useMemo } from 'react';
import {
  AttendanceRecord,
  AttendanceStatus,
  GrantSections,
  GroupAttendanceRecord,
  GroupStudent,
  MemberAttendanceStatus,
  PaymentRecord,
  Student,
  StudentGroup,
  ViewerGrant,
} from '../types';
import { useAuth } from './AuthContext';
import { useRole } from './RoleContext';
import {
  InitialViewerAccess,
  NewGroupInput,
  NewGroupStudentInput,
  NewStudentInput,
  TuitionStats,
} from '../repositories/types';
import {
  overlayQueueOnAttendance,
  overlayQueueOnGroupAttendance,
  overlayQueueOnPayments,
} from '../sync/queueCore';
import { SyncStatusSnapshot } from '../sync/types';
import { useOfflineMutationQueue } from '../sync/useOfflineMutationQueue';
import { computeTuitionStats, DEFAULT_GRANT_SECTIONS } from '../utils/tuitionDomain';
import { useTuitionDataSync } from '../hooks/tuition/useTuitionDataSync';
import { useStudentActions } from '../hooks/tuition/useStudentActions';
import { useGroupActions } from '../hooks/tuition/useGroupActions';
import { useAttendanceActions } from '../hooks/tuition/useAttendanceActions';
import { usePaymentActions } from '../hooks/tuition/usePaymentActions';
import { useSharingActions } from '../hooks/tuition/useSharingActions';

export { DEFAULT_GRANT_SECTIONS };
export type {
  InitialViewerAccess,
  NewGroupInput,
  NewGroupStudentInput,
  NewStudentInput,
  SyncStatusSnapshot,
  TuitionStats,
};

interface TuitionContextValue {
  loading: boolean;
  students: Student[];
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  attendance: AttendanceRecord[];
  groupAttendance: GroupAttendanceRecord[];
  payments: PaymentRecord[];
  stats: TuitionStats;
  syncStatus: SyncStatusSnapshot;
  flushSyncQueue: () => Promise<void>;
  retryFailedSync: () => void;
  addStudent: (data: NewStudentInput, viewerAccess?: InitialViewerAccess) => Promise<void>;
  addGroup: (data: NewGroupInput, viewerAccess?: InitialViewerAccess) => Promise<void>;
  addGroupStudent: (
    groupId: string,
    data: NewGroupStudentInput,
    viewerAccess?: InitialViewerAccess
  ) => Promise<void>;
  updateGroup: (id: string, data: Partial<Omit<StudentGroup, 'id' | 'createdAt'>>) => Promise<void>;
  removeGroup: (id: string) => Promise<void>;
  updateStudent: (
    id: string,
    data: Partial<Omit<Student, 'id' | 'createdAt'>>,
    viewerAccess?: InitialViewerAccess | null
  ) => Promise<void>;
  removeStudent: (id: string) => Promise<void>;
  setAttendanceStatus: (studentId: string, date: string, status: AttendanceStatus) => Promise<void>;
  clearAttendanceStatus: (studentId: string, date: string) => Promise<void>;
  setGroupAttendanceStatus: (groupId: string, date: string, status: AttendanceStatus) => Promise<void>;
  clearGroupAttendanceStatus: (groupId: string, date: string) => Promise<void>;
  setGroupMemberAttendance: (
    groupId: string,
    date: string,
    studentId: string,
    status: MemberAttendanceStatus | null
  ) => Promise<void>;
  markPaid: (studentId: string, month: string, customSnapshot?: Partial<PaymentRecord>) => Promise<void>;
  markPending: (studentId: string, month: string) => Promise<void>;
  grantViewerAccess: (studentId: string, email: string, sections: GrantSections) => Promise<void>;
  updateViewerSections: (studentId: string, sections: GrantSections) => Promise<void>;
  revokeViewerAccess: (studentId: string) => Promise<void>;
  readViewerGrant: (studentId: string) => Promise<ViewerGrant | null>;
  grantGroupViewerAccess: (groupId: string, email: string, sections: GrantSections) => Promise<void>;
  readGroupViewerGrant: (groupId: string) => Promise<ViewerGrant | null>;
  revokeGroupViewerAccess: (groupId: string) => Promise<void>;
}

const TuitionContext = createContext<TuitionContextValue | undefined>(undefined);

export function TuitionProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { role } = useRole();
  const uid = user?.uid ?? null;
  const tutorName = user?.displayName ?? user?.email ?? 'Your tutor';

  const {
    loading,
    students,
    setStudents,
    groups,
    setGroups,
    groupStudents,
    setGroupStudents,
    attendance: serverAttendance,
    setAttendance,
    groupAttendance: serverGroupAttendance,
    setGroupAttendance,
    payments: serverPayments,
    setPayments,
  } = useTuitionDataSync(uid, role);

  const queueUid = uid && role === 'teacher' ? uid : null;
  const {
    queue,
    syncStatus,
    enqueue: enqueueMutation,
    flushNow: flushSyncQueue,
    retryFailed: retryFailedSync,
  } = useOfflineMutationQueue(queueUid);

  // Overlay queued local mutations onto live Firestore snapshots so edits remain
  // immediately visible and never flicker back to stale server values while offline.
  const attendance = useMemo(
    () => overlayQueueOnAttendance(serverAttendance, queue, queueUid),
    [serverAttendance, queue, queueUid]
  );
  const groupAttendance = useMemo(
    () => overlayQueueOnGroupAttendance(serverGroupAttendance, queue, queueUid),
    [serverGroupAttendance, queue, queueUid]
  );
  const payments = useMemo(
    () => overlayQueueOnPayments(serverPayments, queue, queueUid),
    [serverPayments, queue, queueUid]
  );

  const { addStudent, updateStudent, removeStudent } = useStudentActions({
    uid,
    tutorName,
    students,
    attendance,
    setStudents,
    setAttendance,
  });

  const { addGroup, addGroupStudent, updateGroup, removeGroup } = useGroupActions({
    uid,
    tutorName,
    groups,
    groupStudents,
    groupAttendance,
    setGroups,
    setGroupStudents,
    setGroupAttendance,
  });

  const {
    setAttendanceStatus,
    clearAttendanceStatus,
    setGroupAttendanceStatus,
    clearGroupAttendanceStatus,
    setGroupMemberAttendance,
  } = useAttendanceActions({
    uid: queueUid,
    attendance,
    groupAttendance,
    setAttendance,
    setGroupAttendance,
    enqueueMutation,
  });

  const { markPaid, markPending } = usePaymentActions({
    uid: queueUid,
    students,
    groups,
    groupStudents,
    attendance,
    groupAttendance,
    payments,
    setPayments,
    enqueueMutation,
  });

  const {
    grantViewerAccess,
    updateViewerSections,
    revokeViewerAccess,
    readViewerGrant,
    grantGroupViewerAccess,
    readGroupViewerGrant,
    revokeGroupViewerAccess,
  } = useSharingActions({
    uid,
    tutorName,
    students,
    groups,
  });

  const stats = useMemo<TuitionStats>(
    () =>
      computeTuitionStats({
        students,
        attendance,
        groups,
        groupStudents,
        groupAttendance,
      }),
    [students, attendance, groups, groupStudents, groupAttendance]
  );

  const value = useMemo<TuitionContextValue>(
    () => ({
      loading,
      students,
      groups,
      groupStudents,
      attendance,
      groupAttendance,
      payments,
      stats,
      syncStatus,
      flushSyncQueue,
      retryFailedSync,
      addStudent,
      addGroup,
      addGroupStudent,
      updateGroup,
      removeGroup,
      updateStudent,
      removeStudent,
      setAttendanceStatus,
      clearAttendanceStatus,
      setGroupAttendanceStatus,
      clearGroupAttendanceStatus,
      setGroupMemberAttendance,
      markPaid,
      markPending,
      grantViewerAccess,
      updateViewerSections,
      revokeViewerAccess,
      readViewerGrant,
      grantGroupViewerAccess,
      readGroupViewerGrant,
      revokeGroupViewerAccess,
    }),
    [
      loading,
      students,
      groups,
      groupStudents,
      attendance,
      groupAttendance,
      payments,
      stats,
      syncStatus,
      flushSyncQueue,
      retryFailedSync,
      addStudent,
      addGroup,
      addGroupStudent,
      updateGroup,
      removeGroup,
      updateStudent,
      removeStudent,
      setAttendanceStatus,
      clearAttendanceStatus,
      setGroupAttendanceStatus,
      clearGroupAttendanceStatus,
      setGroupMemberAttendance,
      markPaid,
      markPending,
      grantViewerAccess,
      updateViewerSections,
      revokeViewerAccess,
      readViewerGrant,
      grantGroupViewerAccess,
      readGroupViewerGrant,
      revokeGroupViewerAccess,
    ]
  );

  return <TuitionContext.Provider value={value}>{children}</TuitionContext.Provider>;
}

export function useTuition() {
  const ctx = useContext(TuitionContext);
  if (!ctx) {
    throw new Error('useTuition must be used within a <TuitionProvider>');
  }
  return ctx;
}
