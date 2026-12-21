import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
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
import { normalizeAttendanceRecord } from '../utils/attendance';
import {
  ACCENT_PALETTE,
  generateDemoAttendance,
  normalizeEmail,
  pickAccentColor,
} from '../utils/tuitionDomain';
import {
  InitialViewerAccess,
  NewGroupInput,
  NewGroupStudentInput,
  TuitionDataSnapshot,
} from './types';

// ---------------------------------------------------------------------------
// First-login demo data. Seeded into Firestore exactly once per account —
// triggered by a one-time "is this user's students collection empty?" check,
// not a separate flag, so it can never re-seed over real data later.
// ---------------------------------------------------------------------------
const DEMO_STUDENT_TEMPLATES: Omit<Student, 'id'>[] = [
  { name: 'Ariana Chen', subject: 'Mathematics', rateType: 'flatMonthly', rate: 120, daysPerWeek: 3, daysPerMonth: null, scheduleDays: [0, 2, 4], scheduleTimes: { '0': '10:00', '2': '17:00', '4': '17:00' }, isActive: true, color: ACCENT_PALETTE[0], createdAt: new Date().toISOString(), viewerEmail: null },
  { name: 'Rohan Mehta', subject: 'Physics', rateType: 'perClass', rate: 180, daysPerWeek: null, daysPerMonth: 12, scheduleDays: [1, 3, 5], scheduleTimes: { '1': '18:30', '3': '18:30', '5': '16:00' }, isActive: true, color: ACCENT_PALETTE[1], createdAt: new Date().toISOString(), viewerEmail: null },
  { name: 'Tanvir Ahmed', subject: 'Chemistry', rateType: 'flatMonthly', rate: 150, daysPerWeek: 4, daysPerMonth: null, scheduleDays: [1, 2, 3, 6], scheduleTimes: { '1': '20:00', '2': '20:00', '3': '20:00', '6': '11:30' }, isActive: true, color: ACCENT_PALETTE[2], createdAt: new Date().toISOString(), viewerEmail: null },
  { name: 'Sofia Martinez', subject: 'English', rateType: 'perClass', rate: 144, daysPerWeek: null, daysPerMonth: 8, scheduleDays: [0], scheduleTimes: { '0': '15:00' }, isActive: false, color: ACCENT_PALETTE[3], createdAt: new Date().toISOString(), viewerEmail: null },
];

export async function syncLocalDataToFirestore(
  uid: string,
  data: TuitionDataSnapshot
): Promise<void> {
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', uid);

  data.students.forEach((student) => batch.set(doc(userRef, 'students', student.id), student));
  data.attendance
    .map(normalizeAttendanceRecord)
    .forEach((record) => batch.set(doc(userRef, 'attendance', record.id), record));
  data.payments.forEach((payment) => batch.set(doc(userRef, 'payments', payment.id), payment));
  data.groups.forEach((group) => batch.set(doc(userRef, 'groups', group.id), group));
  data.groupStudents.forEach((student) =>
    batch.set(doc(userRef, 'groupStudents', student.id), student)
  );
  data.groupAttendance.forEach((record) =>
    batch.set(doc(userRef, 'groupAttendance', record.id), record)
  );

  await batch.commit();
}

export interface TuitionSubscriptionHandlers {
  onStudents: (students: Student[]) => void;
  onGroups: (groups: StudentGroup[]) => void;
  onGroupStudents: (groupStudents: GroupStudent[]) => void;
  onAttendance: (attendance: AttendanceRecord[]) => void;
  onGroupAttendance: (groupAttendance: GroupAttendanceRecord[]) => void;
  onPayments: (payments: PaymentRecord[]) => void;
}

export function subscribeToTuitionData(
  uid: string,
  handlers: TuitionSubscriptionHandlers,
  isCancelled: () => boolean
): () => void {
  const unsubStudents = onSnapshot(
    collection(db, 'users', uid, 'students'),
    (snap) => {
      if (isCancelled()) return;
      handlers.onStudents(
        snap.docs.map((d) => {
          const data = d.data() as Omit<Student, 'id'>;
          return {
            ...data,
            id: d.id,
            scheduleDays: data.scheduleDays ?? [],
            scheduleTimes: data.scheduleTimes ?? {},
          };
        })
      );
    },
    (error) => console.warn('[TuitionRepository] students listener error', error)
  );

  const unsubGroups = onSnapshot(
    collection(db, 'users', uid, 'groups'),
    (snap) => {
      if (isCancelled()) return;
      handlers.onGroups(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StudentGroup));
    },
    (error) => console.warn('[TuitionRepository] groups listener error', error)
  );

  const unsubGroupStudents = onSnapshot(
    collection(db, 'users', uid, 'groupStudents'),
    (snap) => {
      if (isCancelled()) return;
      handlers.onGroupStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as GroupStudent));
    },
    (error) => console.warn('[TuitionRepository] group students listener error', error)
  );

  const unsubAttendance = onSnapshot(
    collection(db, 'users', uid, 'attendance'),
    (snap) => {
      if (isCancelled()) return;
      handlers.onAttendance(
        snap.docs.map((d) => normalizeAttendanceRecord({ id: d.id, ...d.data() } as AttendanceRecord))
      );
    },
    (error) => console.warn('[TuitionRepository] attendance listener error', error)
  );

  const unsubGroupAttendance = onSnapshot(
    collection(db, 'users', uid, 'groupAttendance'),
    (snap) => {
      if (isCancelled()) return;
      handlers.onGroupAttendance(
        snap.docs.map((d) => ({
          id: d.id,
          memberAttendance: {},
          ...d.data(),
        }) as GroupAttendanceRecord)
      );
    },
    (error) => console.warn('[TuitionRepository] group attendance listener error', error)
  );

  const unsubPayments = onSnapshot(
    collection(db, 'users', uid, 'payments'),
    (snap) => {
      if (isCancelled()) return;
      handlers.onPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRecord));
    },
    (error) => console.warn('[TuitionRepository] payments listener error', error)
  );

  return () => {
    unsubStudents();
    unsubGroups();
    unsubGroupStudents();
    unsubAttendance();
    unsubGroupAttendance();
    unsubPayments();
  };
}

export async function seedDemoDataIfEmpty(uid: string, isCancelled: () => boolean): Promise<void> {
  const studentsRef = collection(db, 'users', uid, 'students');
  const existing = await getDocs(studentsRef);
  if (isCancelled() || !existing.empty) return;

  const attendanceRef = collection(db, 'users', uid, 'attendance');
  const batch = writeBatch(db);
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
// Students
// ---------------------------------------------------------------------------
export async function createStudentDoc(params: {
  uid: string;
  tutorName: string;
  newStudent: Omit<Student, 'id'>;
  viewerEmail: string | null;
  viewerAccess?: InitialViewerAccess;
}): Promise<void> {
  const { uid, tutorName, newStudent, viewerEmail, viewerAccess } = params;
  const studentRef = doc(collection(db, 'users', uid, 'students'));
  if (viewerEmail && viewerAccess) {
    // Transactions require a server round trip and fail while offline. That
    // matters for sharing: an offline batch would otherwise update the UI
    // optimistically and wait indefinitely even though no viewer can see it.
    await runTransaction(db, async (transaction) => {
      await transaction.get(studentRef);
      transaction.set(studentRef, newStudent);
      transaction.set(doc(db, 'viewerGrants', viewerEmail, 'tutors', uid), {
        tutorUid: uid,
        tutorName,
        studentId: studentRef.id,
        studentName: newStudent.name,
        sections: viewerAccess.sections,
        createdAt: new Date().toISOString(),
      });
    });
  } else {
    await setDoc(studentRef, newStudent);
  }
}

export async function updateStudentDoc(params: {
  uid: string;
  tutorName: string;
  id: string;
  existing?: Student;
  data: Partial<Omit<Student, 'id' | 'createdAt'>>;
  viewerAccess?: InitialViewerAccess | null;
}): Promise<void> {
  const { uid, tutorName, id, existing, data, viewerAccess } = params;
  if (viewerAccess !== undefined) {
    const studentRef = doc(db, 'users', uid, 'students', id);
    const nextEmail = viewerAccess ? normalizeEmail(viewerAccess.email) : null;

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(studentRef);
      if (!snapshot.exists()) throw new Error('That student no longer exists.');

      const current = snapshot.data() as Omit<Student, 'id'>;
      const previousEmail = current.viewerEmail ?? null;
      if (previousEmail && previousEmail !== nextEmail) {
        transaction.delete(doc(db, 'viewerGrants', previousEmail, 'tutors', uid));
      }
      if (nextEmail && viewerAccess) {
        transaction.set(doc(db, 'viewerGrants', nextEmail, 'tutors', uid), {
          tutorUid: uid,
          tutorName,
          studentId: id,
          studentName: data.name ?? current.name,
          sections: viewerAccess.sections,
          createdAt: new Date().toISOString(),
        });
      }
      transaction.update(studentRef, { ...data, viewerEmail: nextEmail });
    });
  } else if (existing?.viewerEmail && data.name !== undefined) {
    await runTransaction(db, async (transaction) => {
      const studentRef = doc(db, 'users', uid, 'students', id);
      const snapshot = await transaction.get(studentRef);
      if (!snapshot.exists()) throw new Error('That student no longer exists.');
      const current = snapshot.data() as Omit<Student, 'id'>;
      transaction.update(studentRef, data);
      if (current.viewerEmail) {
        transaction.update(doc(db, 'viewerGrants', current.viewerEmail, 'tutors', uid), {
          studentName: data.name,
        });
      }
    });
  } else {
    await updateDoc(doc(db, 'users', uid, 'students', id), data);
  }
}

export async function deleteStudentDoc(params: {
  uid: string;
  id: string;
  sharedWith?: string | null;
}): Promise<void> {
  const { uid, id, sharedWith } = params;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'students', id));

  const attendanceQuery = query(
    collection(db, 'users', uid, 'attendance'),
    where('studentId', '==', id)
  );
  const snap = await getDocs(attendanceQuery);
  snap.docs.forEach((d) => batch.delete(d.ref));

  if (sharedWith) {
    batch.delete(doc(db, 'viewerGrants', sharedWith, 'tutors', uid));
  }

  await batch.commit();
}

// ---------------------------------------------------------------------------
// Groups & group members
// ---------------------------------------------------------------------------
export async function createGroupDocs(params: {
  uid: string;
  tutorName: string;
  existingGroupCount: number;
  data: NewGroupInput;
  viewerEmail: string | null;
  viewerAccess?: InitialViewerAccess;
}): Promise<void> {
  const { uid, tutorName, existingGroupCount, data, viewerEmail, viewerAccess } = params;
  const memberRefs = data.members.map(() => doc(collection(db, 'users', uid, 'groupStudents')));
  const memberIds = memberRefs.map((ref) => ref.id);
  const createdAt = new Date().toISOString();
  const group: Omit<StudentGroup, 'id'> = {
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
    color: pickAccentColor(existingGroupCount),
    createdAt,
    viewerEmail,
  };

  const groupRef = doc(collection(db, 'users', uid, 'groups'));
  await runTransaction(db, async (transaction) => {
    transaction.set(groupRef, group);
    data.members.forEach((member, index) => {
      const email = member.viewerAccess ? normalizeEmail(member.viewerAccess.email) : null;
      transaction.set(memberRefs[index], {
        groupId: groupRef.id,
        name: member.name.trim(),
        discount: member.discount,
        isActive: true,
        color: pickAccentColor(index),
        createdAt,
        viewerEmail: email,
      });
      if (email && member.viewerAccess) {
        transaction.set(doc(db, 'viewerGrants', email, 'tutors', uid), {
          tutorUid: uid,
          tutorName,
          studentId: memberRefs[index].id,
          studentName: member.name.trim(),
          groupId: groupRef.id,
          groupName: group.name,
          studentIds: [memberRefs[index].id],
          sections: member.viewerAccess.sections,
          createdAt,
        });
      }
    });
    if (viewerEmail && viewerAccess) {
      transaction.set(doc(db, 'viewerGrants', viewerEmail, 'tutors', uid), {
        tutorUid: uid,
        tutorName,
        studentId: null,
        studentName: '',
        groupId: groupRef.id,
        groupName: group.name,
        studentIds: memberIds,
        sections: viewerAccess.sections,
        createdAt,
      });
    }
  });
}

export async function createGroupStudentDoc(params: {
  uid: string;
  tutorName: string;
  group: StudentGroup;
  data: NewGroupStudentInput;
  email: string | null;
  viewerAccess?: InitialViewerAccess;
}): Promise<void> {
  const { uid, tutorName, group, data, email, viewerAccess } = params;
  const memberRef = doc(collection(db, 'users', uid, 'groupStudents'));
  const groupRef = doc(db, 'users', uid, 'groups', group.id);
  const trimmedName = data.name.trim();
  const createdAt = new Date().toISOString();

  await runTransaction(db, async (transaction) => {
    transaction.set(memberRef, {
      groupId: group.id,
      name: trimmedName,
      discount: data.discount,
      isActive: true,
      color: pickAccentColor(group.memberIds.length),
      createdAt,
      viewerEmail: email,
    });
    const memberIds = [...group.memberIds, memberRef.id];
    transaction.update(groupRef, { memberIds });
    if (group.viewerEmail) {
      transaction.update(doc(db, 'viewerGrants', group.viewerEmail, 'tutors', uid), {
        studentIds: memberIds,
      });
    }
    if (email && viewerAccess) {
      transaction.set(doc(db, 'viewerGrants', email, 'tutors', uid), {
        tutorUid: uid,
        tutorName,
        studentId: memberRef.id,
        studentName: trimmedName,
        groupId: group.id,
        groupName: group.name,
        studentIds: [memberRef.id],
        sections: viewerAccess.sections,
        createdAt,
      });
    }
  });
}

export async function updateGroupDoc(params: {
  uid: string;
  group: StudentGroup;
  data: Partial<Omit<StudentGroup, 'id' | 'createdAt'>>;
}): Promise<void> {
  const { uid, group, data } = params;
  const next = { ...group, ...data };
  await runTransaction(db, async (transaction) => {
    transaction.update(doc(db, 'users', uid, 'groups', group.id), data);
    if (group.viewerEmail) {
      transaction.update(doc(db, 'viewerGrants', group.viewerEmail, 'tutors', uid), {
        groupName: next.name,
        studentIds: next.memberIds,
      });
    }
  });
}

export async function deleteGroupDocs(params: {
  uid: string;
  id: string;
  group?: StudentGroup;
  members: GroupStudent[];
}): Promise<void> {
  const { uid, id, group, members } = params;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'groups', id));
  const attendanceSnap = await getDocs(
    query(collection(db, 'users', uid, 'groupAttendance'), where('groupId', '==', id))
  );
  attendanceSnap.docs.forEach((item) => batch.delete(item.ref));
  if (group?.viewerEmail) {
    batch.delete(doc(db, 'viewerGrants', group.viewerEmail, 'tutors', uid));
  }
  members.forEach((member) => {
    batch.delete(doc(db, 'users', uid, 'groupStudents', member.id));
    if (member.viewerEmail) {
      batch.delete(doc(db, 'viewerGrants', member.viewerEmail, 'tutors', uid));
    }
  });
  await batch.commit();
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------
export async function upsertAttendanceDoc(params: {
  uid: string;
  existingId?: string;
  studentId: string;
  date: string;
  status: AttendanceStatus;
}): Promise<void> {
  const { uid, existingId, studentId, date, status } = params;
  if (existingId) {
    await updateDoc(doc(db, 'users', uid, 'attendance', existingId), { status });
  } else {
    await addDoc(collection(db, 'users', uid, 'attendance'), { studentId, date, status });
  }
}

export async function deleteAttendanceDoc(uid: string, docId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'attendance', docId));
}

export async function upsertGroupAttendanceDoc(params: {
  uid: string;
  existingId?: string;
  groupId: string;
  date: string;
  status: AttendanceStatus;
}): Promise<void> {
  const { uid, existingId, groupId, date, status } = params;
  if (existingId) {
    await updateDoc(doc(db, 'users', uid, 'groupAttendance', existingId), { status });
  } else {
    await addDoc(collection(db, 'users', uid, 'groupAttendance'), {
      groupId,
      date,
      status,
      memberAttendance: {},
    });
  }
}

export async function deleteGroupAttendanceDoc(uid: string, docId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'groupAttendance', docId));
}

export async function upsertGroupMemberAttendanceDoc(params: {
  uid: string;
  existingId?: string;
  groupId: string;
  date: string;
  memberAttendance: Record<string, MemberAttendanceStatus>;
}): Promise<void> {
  const { uid, existingId, groupId, date, memberAttendance } = params;
  if (existingId) {
    await updateDoc(doc(db, 'users', uid, 'groupAttendance', existingId), { memberAttendance });
  } else {
    await addDoc(collection(db, 'users', uid, 'groupAttendance'), {
      groupId,
      date,
      status: 'taught',
      memberAttendance,
    });
  }
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
export async function upsertPaymentDoc(
  uid: string,
  paymentId: string,
  payload: Omit<PaymentRecord, 'id'>
): Promise<void> {
  await setDoc(doc(db, 'users', uid, 'payments', paymentId), payload);
}

export async function deletePaymentDoc(uid: string, paymentId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'payments', paymentId));
}

// ---------------------------------------------------------------------------
// Viewer grants
// ---------------------------------------------------------------------------
export async function writeStudentGrantTx(params: {
  uid: string;
  tutorName: string;
  studentId: string;
  email: string | null;
  sections: GrantSections | null;
}): Promise<void> {
  const { uid, tutorName, studentId, email, sections } = params;
  const studentRef = doc(db, 'users', uid, 'students', studentId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(studentRef);
    if (!snapshot.exists()) throw new Error('That student no longer exists.');
    const current = snapshot.data() as Omit<Student, 'id'>;
    const previousEmail = current.viewerEmail ?? null;

    if (previousEmail && previousEmail !== email) {
      transaction.delete(doc(db, 'viewerGrants', previousEmail, 'tutors', uid));
    }

    if (email && sections) {
      transaction.set(doc(db, 'viewerGrants', email, 'tutors', uid), {
        tutorUid: uid,
        tutorName,
        studentId,
        studentName: current.name,
        sections,
        createdAt: new Date().toISOString(),
      });
    }

    transaction.update(studentRef, { viewerEmail: email });
  });
}

export async function readViewerGrantDoc(
  uid: string,
  viewerEmail: string
): Promise<ViewerGrant | null> {
  const snap = await getDoc(doc(db, 'viewerGrants', viewerEmail, 'tutors', uid));
  return snap.exists() ? (snap.data() as ViewerGrant) : null;
}

export async function writeGroupGrantTx(params: {
  uid: string;
  tutorName: string;
  groupId: string;
  email: string;
  sections: GrantSections;
}): Promise<void> {
  const { uid, tutorName, groupId, email, sections } = params;
  await runTransaction(db, async (transaction) => {
    const groupRef = doc(db, 'users', uid, 'groups', groupId);
    const snapshot = await transaction.get(groupRef);
    if (!snapshot.exists()) throw new Error('That group no longer exists.');
    const current = snapshot.data() as Omit<StudentGroup, 'id'>;
    if (current.viewerEmail && current.viewerEmail !== email) {
      transaction.delete(doc(db, 'viewerGrants', current.viewerEmail, 'tutors', uid));
    }
    transaction.set(doc(db, 'viewerGrants', email, 'tutors', uid), {
      tutorUid: uid,
      tutorName,
      studentId: null,
      studentName: '',
      groupId,
      groupName: current.name,
      studentIds: current.memberIds,
      sections,
      createdAt: new Date().toISOString(),
    });
    transaction.update(groupRef, { viewerEmail: email });
  });
}

export async function revokeGroupGrantBatch(params: {
  uid: string;
  groupId: string;
  viewerEmail: string | null;
}): Promise<void> {
  const { uid, groupId, viewerEmail } = params;
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid, 'groups', groupId), { viewerEmail: null });
  if (viewerEmail) {
    batch.delete(doc(db, 'viewerGrants', viewerEmail, 'tutors', uid));
  }
  await batch.commit();
}
