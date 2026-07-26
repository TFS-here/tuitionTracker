import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { AttendanceRecord, AttendanceStatus, PaymentRecord, RateType, Student } from '../types';
import { isSameMonth, toDateKey } from '../utils/date';
import { computeEarningsForMonth } from '../utils/earnings';

const ACCENT_PALETTE = ['#A855F7', '#38BDF8', '#34D399', '#FBBF24', '#F472B6', '#FB923C'];

function pickAccentColor(existingCount: number) {
  return ACCENT_PALETTE[existingCount % ACCENT_PALETTE.length];
}

// ---------------------------------------------------------------------------
// First-login demo data. Seeded into Firestore exactly once per account —
// triggered by a one-time "is this user's students collection empty?" check,
// not a separate flag, so it can never re-seed over real data later. Mixes
// both rate types so the earnings math is visibly demonstrated for both.
// Remove this whole block once you're happy adding your own students.
// ---------------------------------------------------------------------------
const DEMO_STUDENT_TEMPLATES: Omit<Student, 'id'>[] = [
  { name: 'Ariana Chen', subject: 'Mathematics', rateType: 'flatMonthly', rate: 120, daysPerWeek: 3, daysPerMonth: null, scheduleDays: [0, 2, 4], isActive: true, color: ACCENT_PALETTE[0], createdAt: new Date().toISOString() },
  { name: 'Rohan Mehta', subject: 'Physics', rateType: 'perClass', rate: 15, daysPerWeek: null, daysPerMonth: 12, scheduleDays: [1, 3, 5], isActive: true, color: ACCENT_PALETTE[1], createdAt: new Date().toISOString() },
  { name: 'Tanvir Ahmed', subject: 'Chemistry', rateType: 'flatMonthly', rate: 150, daysPerWeek: 4, daysPerMonth: null, scheduleDays: [1, 2, 3, 6], isActive: true, color: ACCENT_PALETTE[2], createdAt: new Date().toISOString() },
  { name: 'Sofia Martinez', subject: 'English', rateType: 'perClass', rate: 18, daysPerWeek: null, daysPerMonth: 8, scheduleDays: [0], isActive: false, color: ACCENT_PALETTE[3], createdAt: new Date().toISOString() },
];

function generateDemoAttendance(students: Student[]): Omit<AttendanceRecord, 'id'>[] {
  const records: Omit<AttendanceRecord, 'id'>[] = [];
  const now = new Date();

  students.forEach((student, idx) => {
    if (!student.isActive) return;

    for (let monthOffset = -1; monthOffset <= 0; monthOffset++) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
      const sessionCount = 4 + ((idx + monthOffset + 2) % 3);

      for (let i = 0; i < sessionCount; i++) {
        const day = Math.min(3 + i * 6 + idx, 27);
        const date = new Date(monthDate.getFullYear(), monthDate.getMonth(), day);
        if (date > now) continue;

        const isLastSessionThisMonth = monthOffset === 0 && i === sessionCount - 1;
        const status: AttendanceStatus = isLastSessionThisMonth && idx === 0 ? 'skipped' : 'taught';

        records.push({ studentId: student.id, date: toDateKey(date), status });
      }
    }
  });

  return records;
}

async function seedDemoDataForUser(uid: string) {
  const studentsRef = collection(db, 'users', uid, 'students');
  const attendanceRef = collection(db, 'users', uid, 'attendance');
  const batch = writeBatch(db);

  // doc(collectionRef) generates a real Firestore ID synchronously, before
  // the write is committed — that's what lets us know each student's final
  // id up front, so generateDemoAttendance can reference the right studentId.
  const seededStudents: Student[] = DEMO_STUDENT_TEMPLATES.map((template) => {
    const ref = doc(studentsRef);
    batch.set(ref, template);
    return { ...template, id: ref.id };
  });

  generateDemoAttendance(seededStudents).forEach((record) => {
    batch.set(doc(attendanceRef), record);
  });

  await batch.commit();
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------
interface TuitionStats {
  activeTuitions: number;
  classesThisMonth: number;
  earningsThisMonth: number;
  earningsDelta: number | null;
}

interface NewStudentInput {
  name: string;
  subject: string;
  rateType: RateType;
  rate: number;
  daysPerWeek?: number;
  daysPerMonth?: number;
  scheduleDays: number[];
}

interface TuitionContextValue {
  loading: boolean;
  students: Student[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  stats: TuitionStats;
  addStudent: (data: NewStudentInput) => Promise<void>;
  updateStudent: (id: string, data: Partial<Omit<Student, 'id' | 'createdAt'>>) => Promise<void>;
  removeStudent: (id: string) => Promise<void>;
  setAttendanceStatus: (studentId: string, date: string, status: AttendanceStatus) => Promise<void>;
  clearAttendanceStatus: (studentId: string, date: string) => Promise<void>;
  markPaid: (studentId: string, month: string) => Promise<void>;
  markPending: (studentId: string, month: string) => Promise<void>;
}

const TuitionContext = createContext<TuitionContextValue | undefined>(undefined);

export function TuitionProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    if (!uid) {
      setLoading(true);
      (async () => {
        try {
          const s = await AsyncStorage.getItem('local_students');
          const a = await AsyncStorage.getItem('local_attendance');
          const p = await AsyncStorage.getItem('local_payments');
          if (!cancelled) {
            setStudents(s ? JSON.parse(s) : []);
            setAttendance(a ? JSON.parse(a) : []);
            setPayments(p ? JSON.parse(p) : []);
            setLoading(false);
          }
        } catch (error) {
          console.warn('[TuitionContext] local load error', error);
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);

    // Data Syncing (Option A): Push any local data up to Firestore after login
    (async () => {
      try {
        const s = await AsyncStorage.getItem('local_students');
        if (s) {
          const localStudents: Student[] = JSON.parse(s);
          const localAttendance: AttendanceRecord[] = JSON.parse(await AsyncStorage.getItem('local_attendance') || '[]');
          const localPayments: PaymentRecord[] = JSON.parse(await AsyncStorage.getItem('local_payments') || '[]');
          
          if (localStudents.length > 0 || localAttendance.length > 0 || localPayments.length > 0) {
            const batch = writeBatch(db);
            const studentsRef = collection(db, 'users', uid, 'students');
            const attendanceRef = collection(db, 'users', uid, 'attendance');
            const paymentsRef = collection(db, 'users', uid, 'payments');
            
            localStudents.forEach(st => batch.set(doc(studentsRef, st.id), st));
            localAttendance.forEach(a => batch.set(doc(attendanceRef, a.id), a));
            localPayments.forEach(p => batch.set(doc(paymentsRef, p.id), p));
            
            await batch.commit();
            
            await AsyncStorage.removeItem('local_students');
            await AsyncStorage.removeItem('local_attendance');
            await AsyncStorage.removeItem('local_payments');
          }
        }
      } catch (err) {
        console.warn("[TuitionContext] Sync failed", err);
      }
    })();

    const studentsRef = collection(db, 'users', uid, 'students');
    const attendanceRef = collection(db, 'users', uid, 'attendance');
    const paymentsRef = collection(db, 'users', uid, 'payments');

    // One-time check, not a listener: brand new account with zero students
    // ever written? Seed demo data. Real accounts that later delete every
    // student stay empty — this only fires once, the very first time.
    (async () => {
      try {
        const existing = await getDocs(studentsRef);
        if (!cancelled && existing.empty) {
          await seedDemoDataForUser(uid);
        }
      } catch (error) {
        console.warn('[TuitionContext] seed check failed', error);
      }
    })();

    // We no longer block the UI waiting for the server to send the first snapshot.
    // The UI will render immediately with local/cached data (or empty) and stream updates live.
    setLoading(false);

    const unsubStudents = onSnapshot(
      studentsRef,
      (snap) => {
        if (cancelled) return;
        setStudents(
          snap.docs.map((d) => ({ id: d.id, scheduleDays: [], ...d.data() }) as Student)
        );
      },
      (error) => {
        console.warn('[TuitionContext] students listener error', error);
      }
    );

    const unsubAttendance = onSnapshot(
      attendanceRef,
      (snap) => {
        if (cancelled) return;
        setAttendance(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AttendanceRecord));
      },
      (error) => {
        console.warn('[TuitionContext] attendance listener error', error);
      }
    );

    const unsubPayments = onSnapshot(
      paymentsRef,
      (snap) => {
        if (cancelled) return;
        setPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRecord));
      },
      (error) => {
        console.warn('[TuitionContext] payments listener error', error);
      }
    );

    return () => {
      cancelled = true;
      unsubStudents();
      unsubAttendance();
      unsubPayments();
    };
  }, [uid]);

  // Firestore rejects `undefined` field values outright (throws at write
  // time), unlike AsyncStorage's JSON.stringify which just silently dropped
  // them. Every optional field has to be written as `null` instead — this
  // helper is the one place that has to remember that.
  const addStudent = useCallback(
    async (data: NewStudentInput) => {
      const newStudent = {
        name: data.name,
        subject: data.subject,
        rateType: data.rateType,
        rate: data.rate,
        daysPerWeek: data.daysPerWeek ?? null,
        daysPerMonth: data.daysPerMonth ?? null,
        scheduleDays: data.scheduleDays ?? [],
        isActive: true,
        color: pickAccentColor(students.length),
        createdAt: new Date().toISOString(),
      };

      if (!uid) {
        const id = Math.random().toString(36).substring(2, 11);
        const updated = [...students, { id, ...newStudent }];
        setStudents(updated);
        await AsyncStorage.setItem('local_students', JSON.stringify(updated));
        return;
      }

      const studentsRef = collection(db, 'users', uid, 'students');
      await addDoc(studentsRef, newStudent);
      // No local setStudents call — the onSnapshot listener above picks up
      // this write automatically once Firestore confirms it.
    },
    [uid, students]
  );

  const updateStudent = useCallback(
    async (id: string, data: Partial<Omit<Student, 'id' | 'createdAt'>>) => {
      if (!uid) {
        const updated = students.map((s) => (s.id === id ? { ...s, ...data } : s));
        setStudents(updated);
        await AsyncStorage.setItem('local_students', JSON.stringify(updated));
        return;
      }
      await updateDoc(doc(db, 'users', uid, 'students', id), data);
    },
    [uid, students]
  );

  const removeStudent = useCallback(
    async (id: string) => {
      if (!uid) {
        const updatedS = students.filter((s) => s.id !== id);
        const updatedA = attendance.filter((a) => a.studentId !== id);
        setStudents(updatedS);
        setAttendance(updatedA);
        await AsyncStorage.setItem('local_students', JSON.stringify(updatedS));
        await AsyncStorage.setItem('local_attendance', JSON.stringify(updatedA));
        return;
      }
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', uid, 'students', id));

      const attendanceQuery = query(
        collection(db, 'users', uid, 'attendance'),
        where('studentId', '==', id)
      );
      const snap = await getDocs(attendanceQuery);
      snap.docs.forEach((d) => batch.delete(d.ref));

      await batch.commit();
    },
    [uid, students, attendance]
  );

  const setAttendanceStatus = useCallback(
    async (studentId: string, date: string, status: AttendanceStatus) => {
      const existing = attendance.find((a) => a.studentId === studentId && a.date === date);
      
      if (!uid) {
        let updated;
        if (existing) {
          updated = attendance.map((a) => a.id === existing.id ? { ...a, status } : a);
        } else {
          updated = [...attendance, { id: Math.random().toString(36).substring(2, 11), studentId, date, status }];
        }
        setAttendance(updated);
        await AsyncStorage.setItem('local_attendance', JSON.stringify(updated));
        return;
      }

      if (existing) {
        await updateDoc(doc(db, 'users', uid, 'attendance', existing.id), { status });
      } else {
        await addDoc(collection(db, 'users', uid, 'attendance'), { studentId, date, status });
      }
    },
    [uid, attendance]
  );

  const clearAttendanceStatus = useCallback(
    async (studentId: string, date: string) => {
      const existing = attendance.find((a) => a.studentId === studentId && a.date === date);
      if (!existing) return;

      if (!uid) {
        const updated = attendance.filter((a) => a.id !== existing.id);
        setAttendance(updated);
        await AsyncStorage.setItem('local_attendance', JSON.stringify(updated));
        return;
      }

      await deleteDoc(doc(db, 'users', uid, 'attendance', existing.id));
    },
    [uid, attendance]
  );

  const markPaid = useCallback(
    async (studentId: string, month: string) => {
      const paymentId = `${studentId}_${month}`;
      const payload = { studentId, month, paidAt: new Date().toISOString() };

      if (!uid) {
        const existingIdx = payments.findIndex(p => p.id === paymentId);
        let updated;
        if (existingIdx >= 0) {
          updated = [...payments];
          updated[existingIdx] = { ...updated[existingIdx], ...payload };
        } else {
          updated = [...payments, { id: paymentId, ...payload }];
        }
        setPayments(updated);
        await AsyncStorage.setItem('local_payments', JSON.stringify(updated));
        return;
      }

      await setDoc(doc(db, 'users', uid, 'payments', paymentId), payload);
    },
    [uid, payments]
  );

  const markPending = useCallback(
    async (studentId: string, month: string) => {
      const paymentId = `${studentId}_${month}`;
      
      if (!uid) {
        const updated = payments.filter((p) => p.id !== paymentId);
        setPayments(updated);
        await AsyncStorage.setItem('local_payments', JSON.stringify(updated));
        return;
      }

      await deleteDoc(doc(db, 'users', uid, 'payments', paymentId));
    },
    [uid, payments]
  );

  const stats = useMemo<TuitionStats>(() => {
    const now = new Date();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const taughtThisMonth = attendance.filter(
      (a) => a.status === 'taught' && isSameMonth(a.date, now.getFullYear(), now.getMonth())
    );

    const earningsThisMonth = computeEarningsForMonth(
      students,
      attendance,
      now.getFullYear(),
      now.getMonth()
    );
    const earningsLastMonth = computeEarningsForMonth(
      students,
      attendance,
      prev.getFullYear(),
      prev.getMonth()
    );

    const earningsDelta =
      earningsLastMonth > 0
        ? Math.round(((earningsThisMonth - earningsLastMonth) / earningsLastMonth) * 100)
        : null;

    return {
      activeTuitions: students.filter((s) => s.isActive).length,
      classesThisMonth: taughtThisMonth.length,
      earningsThisMonth,
      earningsDelta,
    };
  }, [students, attendance]);

  const value = useMemo<TuitionContextValue>(
    () => ({
      loading,
      students,
      attendance,
      payments,
      stats,
      addStudent,
      updateStudent,
      removeStudent,
      setAttendanceStatus,
      clearAttendanceStatus,
      markPaid,
      markPending,
    }),
    [
      loading,
      students,
      attendance,
      payments,
      stats,
      addStudent,
      updateStudent,
      removeStudent,
      setAttendanceStatus,
      clearAttendanceStatus,
      markPaid,
      markPending,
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
