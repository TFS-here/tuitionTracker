import { Dispatch, SetStateAction, useCallback } from 'react';
import { AttendanceRecord, Student } from '../../types';
import {
  saveLocalStudentAndAttendance,
  saveLocalStudents,
} from '../../repositories/localStorage';
import {
  createStudentDoc,
  deleteStudentDoc,
  updateStudentDoc,
} from '../../repositories/tuitionRepository';
import {
  InitialViewerAccess,
  LOCAL_MODE_SHARING_ERROR,
  NewStudentInput,
} from '../../repositories/types';
import { normalizeEmail, pickAccentColor } from '../../utils/tuitionDomain';

interface UseStudentActionsParams {
  uid: string | null;
  tutorName: string;
  students: Student[];
  attendance: AttendanceRecord[];
  setStudents: Dispatch<SetStateAction<Student[]>>;
  setAttendance: Dispatch<SetStateAction<AttendanceRecord[]>>;
}

export function useStudentActions({
  uid,
  tutorName,
  students,
  attendance,
  setStudents,
  setAttendance,
}: UseStudentActionsParams) {
  const addStudent = useCallback(
    async (data: NewStudentInput, viewerAccess?: InitialViewerAccess) => {
      const viewerEmail = viewerAccess ? normalizeEmail(viewerAccess.email) : null;
      const newStudent: Omit<Student, 'id'> = {
        name: data.name,
        subject: data.subject,
        rateType: data.rateType,
        rate: data.rate,
        daysPerWeek: data.daysPerWeek ?? null,
        daysPerMonth: data.daysPerMonth ?? null,
        scheduleDays: data.scheduleDays ?? [],
        scheduleTimes: data.scheduleTimes ?? {},
        isActive: true,
        color: pickAccentColor(students.length),
        createdAt: new Date().toISOString(),
        viewerEmail,
      };

      if (!uid) {
        if (viewerAccess) throw new Error(LOCAL_MODE_SHARING_ERROR);
        const id = Math.random().toString(36).substring(2, 11);
        const updated = [...students, { id, ...newStudent }];
        setStudents(updated);
        await saveLocalStudents(updated);
        return;
      }

      await createStudentDoc({ uid, tutorName, newStudent, viewerEmail, viewerAccess });
    },
    [uid, tutorName, students, setStudents]
  );

  const updateStudent = useCallback(
    async (
      id: string,
      data: Partial<Omit<Student, 'id' | 'createdAt'>>,
      viewerAccess?: InitialViewerAccess | null
    ) => {
      if (!uid) {
        if (viewerAccess !== undefined) throw new Error(LOCAL_MODE_SHARING_ERROR);
        const updated = students.map((s) => (s.id === id ? { ...s, ...data } : s));
        setStudents(updated);
        await saveLocalStudents(updated);
        return;
      }

      const existing = students.find((student) => student.id === id);
      await updateStudentDoc({ uid, tutorName, id, existing, data, viewerAccess });
    },
    [uid, tutorName, students, setStudents]
  );

  const removeStudent = useCallback(
    async (id: string) => {
      if (!uid) {
        const updatedStudents = students.filter((s) => s.id !== id);
        const updatedAttendance = attendance.filter((a) => a.studentId !== id);
        setStudents(updatedStudents);
        setAttendance(updatedAttendance);
        await saveLocalStudentAndAttendance(updatedStudents, updatedAttendance);
        return;
      }

      const sharedWith = students.find((item) => item.id === id)?.viewerEmail;
      await deleteStudentDoc({ uid, id, sharedWith });
    },
    [uid, students, attendance, setStudents, setAttendance]
  );

  return { addStudent, updateStudent, removeStudent };
}
