import { Dispatch, SetStateAction, useCallback } from 'react';
import { GroupAttendanceRecord, GroupStudent, StudentGroup } from '../../types';
import { saveLocalGroupBundle, saveLocalGroups } from '../../repositories/localStorage';
import {
  createGroupDocs,
  createGroupStudentDoc,
  deleteGroupDocs,
  updateGroupDoc,
} from '../../repositories/tuitionRepository';
import {
  InitialViewerAccess,
  LOCAL_MODE_SHARING_ERROR,
  NewGroupInput,
  NewGroupStudentInput,
} from '../../repositories/types';
import {
  pickAccentColor,
  validateNewGroupInput,
  validateNewGroupStudentInput,
} from '../../utils/tuitionDomain';

interface UseGroupActionsParams {
  uid: string | null;
  tutorName: string;
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  groupAttendance: GroupAttendanceRecord[];
  setGroups: Dispatch<SetStateAction<StudentGroup[]>>;
  setGroupStudents: Dispatch<SetStateAction<GroupStudent[]>>;
  setGroupAttendance: Dispatch<SetStateAction<GroupAttendanceRecord[]>>;
}

export function useGroupActions({
  uid,
  tutorName,
  groups,
  groupStudents,
  groupAttendance,
  setGroups,
  setGroupStudents,
  setGroupAttendance,
}: UseGroupActionsParams) {
  const addGroup = useCallback(
    async (data: NewGroupInput, viewerAccess?: InitialViewerAccess) => {
      const { sharedEmails, viewerEmail } = validateNewGroupInput(data, viewerAccess);

      if (!uid) {
        if (viewerAccess || sharedEmails.length > 0) throw new Error(LOCAL_MODE_SHARING_ERROR);
        const id = Math.random().toString(36).substring(2, 11);
        const memberIds = data.members.map(() => Math.random().toString(36).substring(2, 11));
        const createdAt = new Date().toISOString();
        const createdGroup: StudentGroup = {
          id,
          name: data.name.trim(),
          subject: data.subject.trim(),
          memberIds,
          rateType: data.rateType,
          rate: data.rate,
          daysPerWeek: data.daysPerWeek ?? null,
          daysPerMonth: data.daysPerMonth ?? null,
          scheduleDays: data.scheduleDays ?? [],
          scheduleTimes: data.scheduleTimes ?? {},
          isActive: true,
          color: pickAccentColor(groups.length),
          createdAt,
          viewerEmail: null,
        };
        const createdMembers: GroupStudent[] = data.members.map((member, index) => ({
          id: memberIds[index],
          groupId: id,
          name: member.name.trim(),
          discount: member.discount,
          isActive: true,
          color: pickAccentColor(index),
          createdAt,
          viewerEmail: null,
        }));
        const nextGroups = [...groups, createdGroup];
        const nextMembers = [...groupStudents, ...createdMembers];
        setGroups(nextGroups);
        setGroupStudents(nextMembers);
        await saveLocalGroupBundle({ groups: nextGroups, groupStudents: nextMembers });
        return;
      }

      await createGroupDocs({
        uid,
        tutorName,
        existingGroupCount: groups.length,
        data,
        viewerEmail,
        viewerAccess,
      });
    },
    [uid, tutorName, groups, groupStudents, setGroups, setGroupStudents]
  );

  const addGroupStudent = useCallback(
    async (groupId: string, data: NewGroupStudentInput, viewerAccess?: InitialViewerAccess) => {
      const { group, email } = validateNewGroupStudentInput(
        groups.find((item) => item.id === groupId),
        data,
        groupStudents,
        viewerAccess
      );

      if (!uid) {
        if (viewerAccess) throw new Error(LOCAL_MODE_SHARING_ERROR);
        const id = Math.random().toString(36).substring(2, 11);
        const member: GroupStudent = {
          id,
          groupId,
          name: data.name.trim(),
          discount: data.discount,
          isActive: true,
          color: pickAccentColor(group.memberIds.length),
          createdAt: new Date().toISOString(),
          viewerEmail: null,
        };
        const nextMembers = [...groupStudents, member];
        const nextGroups = groups.map((item) =>
          item.id === groupId ? { ...item, memberIds: [...item.memberIds, id] } : item
        );
        setGroupStudents(nextMembers);
        setGroups(nextGroups);
        await saveLocalGroupBundle({ groups: nextGroups, groupStudents: nextMembers });
        return;
      }

      await createGroupStudentDoc({ uid, tutorName, group, data, email, viewerAccess });
    },
    [uid, tutorName, groups, groupStudents, setGroups, setGroupStudents]
  );

  const updateGroup = useCallback(
    async (id: string, data: Partial<Omit<StudentGroup, 'id' | 'createdAt'>>) => {
      if (!uid) {
        const next = groups.map((group) => (group.id === id ? { ...group, ...data } : group));
        setGroups(next);
        await saveLocalGroups(next);
        return;
      }

      const group = groups.find((item) => item.id === id);
      if (!group) throw new Error('That group no longer exists.');
      await updateGroupDoc({ uid, group, data });
    },
    [uid, groups, setGroups]
  );

  const removeGroup = useCallback(
    async (id: string) => {
      if (!uid) {
        const nextGroups = groups.filter((group) => group.id !== id);
        const nextMembers = groupStudents.filter((member) => member.groupId !== id);
        const nextAttendance = groupAttendance.filter((record) => record.groupId !== id);
        setGroups(nextGroups);
        setGroupStudents(nextMembers);
        setGroupAttendance(nextAttendance);
        await saveLocalGroupBundle({
          groups: nextGroups,
          groupStudents: nextMembers,
          groupAttendance: nextAttendance,
        });
        return;
      }

      const group = groups.find((item) => item.id === id);
      const members = groupStudents.filter((member) => member.groupId === id);
      await deleteGroupDocs({ uid, id, group, members });
    },
    [uid, groups, groupStudents, groupAttendance, setGroups, setGroupStudents, setGroupAttendance]
  );

  return { addGroup, addGroupStudent, updateGroup, removeGroup };
}
