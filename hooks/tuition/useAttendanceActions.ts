import { Dispatch, SetStateAction, useCallback } from 'react';
import {
  AttendanceRecord,
  AttendanceStatus,
  GroupAttendanceRecord,
  MemberAttendanceStatus,
} from '../../types';
import {
  saveLocalAttendance,
  saveLocalGroupAttendance,
} from '../../repositories/localStorage';
import {
  buildAttendanceDocId,
  buildGroupAttendanceDocId,
} from '../../sync/queueCore';
import { QueuedMutationPayload } from '../../sync/types';

interface UseAttendanceActionsParams {
  uid: string | null;
  attendance: AttendanceRecord[];
  groupAttendance: GroupAttendanceRecord[];
  setAttendance: Dispatch<SetStateAction<AttendanceRecord[]>>;
  setGroupAttendance: Dispatch<SetStateAction<GroupAttendanceRecord[]>>;
  enqueueMutation: (payload: QueuedMutationPayload) => void;
}

export function useAttendanceActions({
  uid,
  attendance,
  groupAttendance,
  setAttendance,
  setGroupAttendance,
  enqueueMutation,
}: UseAttendanceActionsParams) {
  const setAttendanceStatus = useCallback(
    async (studentId: string, date: string, status: AttendanceStatus) => {
      const existing = attendance.find((a) => a.studentId === studentId && a.date === date);

      if (!uid) {
        const updated = existing
          ? attendance.map((a) => (a.id === existing.id ? { ...a, status } : a))
          : [...attendance, { id: Math.random().toString(36).substring(2, 11), studentId, date, status }];
        setAttendance(updated);
        await saveLocalAttendance(updated);
        return;
      }

      enqueueMutation({
        kind: 'attendance.upsert',
        docId: existing?.id ?? buildAttendanceDocId(studentId, date),
        studentId,
        date,
        status,
      });
    },
    [uid, attendance, setAttendance, enqueueMutation]
  );

  const clearAttendanceStatus = useCallback(
    async (studentId: string, date: string) => {
      const existing = attendance.find((a) => a.studentId === studentId && a.date === date);
      if (!existing) return;

      if (!uid) {
        const updated = attendance.filter((a) => a.id !== existing.id);
        setAttendance(updated);
        await saveLocalAttendance(updated);
        return;
      }

      enqueueMutation({
        kind: 'attendance.delete',
        docId: existing.id,
        studentId,
        date,
      });
    },
    [uid, attendance, setAttendance, enqueueMutation]
  );

  const setGroupAttendanceStatus = useCallback(
    async (groupId: string, date: string, status: AttendanceStatus) => {
      const existing = groupAttendance.find(
        (record) => record.groupId === groupId && record.date === date
      );

      if (!uid) {
        const next = existing
          ? groupAttendance.map((record) => (record.id === existing.id ? { ...record, status } : record))
          : [
              ...groupAttendance,
              { id: Math.random().toString(36).slice(2), groupId, date, status, memberAttendance: {} },
            ];
        setGroupAttendance(next);
        await saveLocalGroupAttendance(next);
        return;
      }

      enqueueMutation({
        kind: 'groupAttendance.upsert',
        docId: existing?.id ?? buildGroupAttendanceDocId(groupId, date),
        groupId,
        date,
        status,
      });
    },
    [uid, groupAttendance, setGroupAttendance, enqueueMutation]
  );

  const clearGroupAttendanceStatus = useCallback(
    async (groupId: string, date: string) => {
      const existing = groupAttendance.find(
        (record) => record.groupId === groupId && record.date === date
      );
      if (!existing) return;

      if (!uid) {
        const next = groupAttendance.filter((record) => record.id !== existing.id);
        setGroupAttendance(next);
        await saveLocalGroupAttendance(next);
        return;
      }

      enqueueMutation({
        kind: 'groupAttendance.delete',
        docId: existing.id,
        groupId,
        date,
      });
    },
    [uid, groupAttendance, setGroupAttendance, enqueueMutation]
  );

  const setGroupMemberAttendance = useCallback(
    async (
      groupId: string,
      date: string,
      studentId: string,
      status: MemberAttendanceStatus | null
    ) => {
      const existing = groupAttendance.find(
        (record) => record.groupId === groupId && record.date === date
      );

      if (!uid) {
        const memberAttendance = { ...(existing?.memberAttendance ?? {}) };
        if (status) memberAttendance[studentId] = status;
        else delete memberAttendance[studentId];
        const next = existing
          ? groupAttendance.map((record) =>
              record.id === existing.id ? { ...record, memberAttendance } : record
            )
          : [
              ...groupAttendance,
              {
                id: Math.random().toString(36).slice(2),
                groupId,
                date,
                status: 'taught' as AttendanceStatus,
                memberAttendance,
              },
            ];
        setGroupAttendance(next);
        await saveLocalGroupAttendance(next);
        return;
      }

      enqueueMutation({
        kind: 'groupAttendance.setMember',
        docId: existing?.id ?? buildGroupAttendanceDocId(groupId, date),
        groupId,
        date,
        studentId,
        status,
      });
    },
    [uid, groupAttendance, setGroupAttendance, enqueueMutation]
  );

  return {
    setAttendanceStatus,
    clearAttendanceStatus,
    setGroupAttendanceStatus,
    clearGroupAttendanceStatus,
    setGroupMemberAttendance,
  };
}
