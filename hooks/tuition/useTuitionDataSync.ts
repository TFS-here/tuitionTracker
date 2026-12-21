import { useEffect, useState } from 'react';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  Student,
  StudentGroup,
} from '../../types';
import {
  clearLocalTuitionData,
  hasLocalTuitionData,
  loadLocalTuitionData,
} from '../../repositories/localStorage';
import {
  seedDemoDataIfEmpty,
  subscribeToTuitionData,
  syncLocalDataToFirestore,
} from '../../repositories/tuitionRepository';

export function useTuitionDataSync(uid: string | null, role: string | null) {
  const [students, setStudents] = useState<Student[]>([]);
  const [groups, setGroups] = useState<StudentGroup[]>([]);
  const [groupStudents, setGroupStudents] = useState<GroupStudent[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [groupAttendance, setGroupAttendance] = useState<GroupAttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    if (uid && role !== 'teacher') {
      setStudents([]);
      setGroups([]);
      setGroupStudents([]);
      setAttendance([]);
      setGroupAttendance([]);
      setPayments([]);
      setLoading(false);
      return;
    }

    if (!uid) {
      setLoading(true);
      (async () => {
        try {
          const localData = await loadLocalTuitionData();
          if (!cancelled) {
            setStudents(localData.students);
            setAttendance(localData.attendance);
            setPayments(localData.payments);
            setGroups(localData.groups);
            setGroupStudents(localData.groupStudents);
            setGroupAttendance(localData.groupAttendance);
            setLoading(false);
          }
        } catch (error) {
          console.warn('[useTuitionDataSync] local load error', error);
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);

    // Push locally-created records to the teacher account after sign-in. Local
    // keys are cleared only after the complete batch commits so failed uploads
    // remain retryable on the next sign-in.
    (async () => {
      try {
        const localData = await loadLocalTuitionData();
        if (hasLocalTuitionData(localData)) {
          await syncLocalDataToFirestore(uid, localData);
          await clearLocalTuitionData();
        }
      } catch (err) {
        console.warn('[useTuitionDataSync] sync failed', err);
      }
    })();

    // Render immediately with local/cached data (or empty) and stream live updates.
    setLoading(false);

    const unsubscribe = subscribeToTuitionData(
      uid,
      {
        onStudents: setStudents,
        onGroups: setGroups,
        onGroupStudents: setGroupStudents,
        onAttendance: setAttendance,
        onGroupAttendance: setGroupAttendance,
        onPayments: setPayments,
      },
      () => cancelled
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [uid, role]);

  // Keep demo seeding limited to an explicitly selected Teacher workspace.
  useEffect(() => {
    if (!uid || role !== 'teacher') return;

    let cancelled = false;
    (async () => {
      try {
        await seedDemoDataIfEmpty(uid, () => cancelled);
      } catch (error) {
        console.warn('[useTuitionDataSync] seed check failed', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [uid, role]);

  return {
    loading,
    students,
    setStudents,
    groups,
    setGroups,
    groupStudents,
    setGroupStudents,
    attendance,
    setAttendance,
    groupAttendance,
    setGroupAttendance,
    payments,
    setPayments,
  };
}
