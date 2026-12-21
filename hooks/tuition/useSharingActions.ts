import { useCallback } from 'react';
import { GrantSections, Student, StudentGroup, ViewerGrant } from '../../types';
import {
  readViewerGrantDoc,
  revokeGroupGrantBatch,
  writeGroupGrantTx,
  writeStudentGrantTx,
} from '../../repositories/tuitionRepository';
import { LOCAL_MODE_SHARING_ERROR } from '../../repositories/types';
import { normalizeEmail } from '../../utils/tuitionDomain';

interface UseSharingActionsParams {
  uid: string | null;
  tutorName: string;
  students: Student[];
  groups: StudentGroup[];
}

export function useSharingActions({ uid, tutorName, students, groups }: UseSharingActionsParams) {
  const writeGrant = useCallback(
    async (studentId: string, email: string | null, sections: GrantSections | null) => {
      if (!uid) throw new Error(LOCAL_MODE_SHARING_ERROR);
      if (!students.some((item) => item.id === studentId)) {
        throw new Error('That student no longer exists.');
      }
      await writeStudentGrantTx({ uid, tutorName, studentId, email, sections });
    },
    [uid, tutorName, students]
  );

  const grantViewerAccess = useCallback(
    async (studentId: string, email: string, sections: GrantSections) => {
      const normalized = normalizeEmail(email);
      if (!normalized) throw new Error('Enter an email address to share with.');
      await writeGrant(studentId, normalized, sections);
    },
    [writeGrant]
  );

  const updateViewerSections = useCallback(
    async (studentId: string, sections: GrantSections) => {
      const student = students.find((item) => item.id === studentId);
      if (!student?.viewerEmail) throw new Error('This record is not shared with anyone yet.');
      await writeGrant(studentId, student.viewerEmail, sections);
    },
    [students, writeGrant]
  );

  const revokeViewerAccess = useCallback(
    async (studentId: string) => {
      await writeGrant(studentId, null, null);
    },
    [writeGrant]
  );

  const readViewerGrant = useCallback(
    async (studentId: string): Promise<ViewerGrant | null> => {
      const student = students.find((item) => item.id === studentId);
      if (!uid || !student?.viewerEmail) return null;
      return readViewerGrantDoc(uid, student.viewerEmail);
    },
    [uid, students]
  );

  const grantGroupViewerAccess = useCallback(
    async (groupId: string, email: string, sections: GrantSections) => {
      if (!uid) throw new Error(LOCAL_MODE_SHARING_ERROR);
      if (!groups.some((item) => item.id === groupId)) {
        throw new Error('That group no longer exists.');
      }
      const normalized = normalizeEmail(email);
      if (!normalized) throw new Error('Enter an email address to share with.');
      await writeGroupGrantTx({ uid, tutorName, groupId, email: normalized, sections });
    },
    [uid, tutorName, groups]
  );

  const readGroupViewerGrant = useCallback(
    async (groupId: string): Promise<ViewerGrant | null> => {
      const group = groups.find((item) => item.id === groupId);
      if (!uid || !group?.viewerEmail) return null;
      return readViewerGrantDoc(uid, group.viewerEmail);
    },
    [uid, groups]
  );

  const revokeGroupViewerAccess = useCallback(
    async (groupId: string) => {
      if (!uid) throw new Error(LOCAL_MODE_SHARING_ERROR);
      const group = groups.find((item) => item.id === groupId);
      if (!group) return;
      await revokeGroupGrantBatch({ uid, groupId, viewerEmail: group.viewerEmail });
    },
    [uid, groups]
  );

  return {
    grantViewerAccess,
    updateViewerSections,
    revokeViewerAccess,
    readViewerGrant,
    grantGroupViewerAccess,
    readGroupViewerGrant,
    revokeGroupViewerAccess,
  };
}
