/// <reference types="node" />
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-tuition-tracker';
const RULES_PATH = resolve(process.cwd(), 'firestore.rules');

const TUTOR_A = { uid: 'tutor_a', email: 'tutora@example.com', email_verified: true };
const TUTOR_B = { uid: 'tutor_b', email: 'tutorb@example.com', email_verified: true };
const VIEWER_A = { uid: 'viewer_a', email: 'Viewer_A@Example.com', email_verified: true };
const VIEWER_UNVERIFIED = {
  uid: 'viewer_unverified',
  email: 'viewer_a@example.com',
  email_verified: false,
};
const VIEWER_ATT_ONLY = {
  uid: 'viewer_att_only',
  email: 'att_only@example.com',
  email_verified: true,
};
const GROUP_VIEWER = {
  uid: 'group_viewer',
  email: 'group_viewer@example.com',
  email_verified: true,
};
const OTHER_VIEWER = {
  uid: 'viewer_other',
  email: 'other@example.com',
  email_verified: true,
};

let testEnv: RulesTestEnvironment;

function authedDb(user: { uid: string; email: string; email_verified: boolean }) {
  return testEnv
    .authenticatedContext(user.uid, {
      email: user.email,
      email_verified: user.email_verified,
    })
    .firestore();
}

async function seedFixtures() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    // Tutor A
    await setDoc(doc(db, 'users/tutor_a'), { displayName: 'Tutor A', currencySymbol: '৳' });
    await setDoc(doc(db, 'users/tutor_a/students/student_a1'), {
      name: 'Student A1',
      rate: 5000,
      rateType: 'flatMonthly',
    });
    await setDoc(doc(db, 'users/tutor_a/students/student_a2'), {
      name: 'Student A2',
      rate: 4000,
      rateType: 'perClass',
    });
    await setDoc(doc(db, 'users/tutor_a/groups/group_a1'), { name: 'Batch Physics' });
    await setDoc(doc(db, 'users/tutor_a/groups/group_a2'), { name: 'Batch Chemistry' });
    await setDoc(doc(db, 'users/tutor_a/groupStudents/student_ga1'), {
      name: 'Group Member A1',
      groupId: 'group_a1',
      discount: 0,
    });
    await setDoc(doc(db, 'users/tutor_a/groupStudents/student_ga2'), {
      name: 'Group Member A2',
      groupId: 'group_a1',
      discount: 200,
    });
    await setDoc(doc(db, 'users/tutor_a/groupStudents/student_ga_other'), {
      name: 'Chem Member',
      groupId: 'group_a2',
      discount: 0,
    });
    await setDoc(doc(db, 'users/tutor_a/attendance/att_a1'), {
      studentId: 'student_a1',
      date: '2026-09-01',
      status: 'taught',
    });
    await setDoc(doc(db, 'users/tutor_a/attendance/att_a2'), {
      studentId: 'student_a2',
      date: '2026-09-01',
      status: 'taught',
    });
    await setDoc(doc(db, 'users/tutor_a/groupAttendance/gatt_a1'), {
      groupId: 'group_a1',
      date: '2026-09-02',
      status: 'taught',
      memberAttendance: {},
    });
    await setDoc(doc(db, 'users/tutor_a/groupAttendance/gatt_a2'), {
      groupId: 'group_a2',
      date: '2026-09-02',
      status: 'taught',
      memberAttendance: {},
    });
    await setDoc(doc(db, 'users/tutor_a/payments/student_a1_2026-09'), {
      studentId: 'student_a1',
      month: '2026-09',
      paidAt: '2026-09-05T10:00:00Z',
      amountDue: 5000,
      amountPaid: 5000,
      rateSnapshot: 5000,
      rateTypeSnapshot: 'flatMonthly',
      discountSnapshot: 0,
      groupId: null,
    });
    await setDoc(doc(db, 'users/tutor_a/payments/student_ga1_2026-09'), {
      studentId: 'student_ga1',
      month: '2026-09',
      paidAt: '2026-09-06T10:00:00Z',
      amountDue: 3000,
      amountPaid: 3000,
      rateSnapshot: 3000,
      rateTypeSnapshot: 'flatMonthly',
      discountSnapshot: 0,
      groupId: 'group_a1',
    });

    // Tutor B
    await setDoc(doc(db, 'users/tutor_b'), { displayName: 'Tutor B', currencySymbol: '$' });
    await setDoc(doc(db, 'users/tutor_b/students/student_b1'), {
      name: 'Student B1',
      rate: 8000,
      rateType: 'perClass',
    });
    await setDoc(doc(db, 'users/tutor_b/groups/group_b1'), { name: 'Tutor B Group' });
    await setDoc(doc(db, 'users/tutor_b/payments/student_b1_2026-09'), {
      studentId: 'student_b1',
      month: '2026-09',
      paidAt: '2026-09-08T10:00:00Z',
      amountDue: 8000,
      amountPaid: 8000,
    });

    // Viewer grants
    await setDoc(doc(db, 'viewerGrants/viewer_a@example.com/tutors/tutor_a'), {
      tutorUid: 'tutor_a',
      tutorName: 'Tutor A',
      studentId: 'student_a1',
      studentName: 'Student A1',
      sections: { attendance: true, payments: true, reports: true },
      createdAt: '2026-09-01T00:00:00Z',
    });
    await setDoc(doc(db, 'viewerGrants/att_only@example.com/tutors/tutor_a'), {
      tutorUid: 'tutor_a',
      tutorName: 'Tutor A',
      studentId: 'student_a1',
      studentName: 'Student A1',
      sections: { attendance: true, payments: false, reports: false },
      createdAt: '2026-09-01T00:00:00Z',
    });
    await setDoc(doc(db, 'viewerGrants/group_viewer@example.com/tutors/tutor_a'), {
      tutorUid: 'tutor_a',
      tutorName: 'Tutor A',
      studentId: null,
      studentName: 'Batch Physics',
      groupId: 'group_a1',
      studentIds: ['student_ga1'],
      sections: { attendance: true, payments: true, reports: true },
      createdAt: '2026-09-01T00:00:00Z',
    });

    // Seeded objection + message
    await setDoc(doc(db, 'objections/obj_1'), {
      tutorUid: 'tutor_a',
      viewerEmail: 'viewer_a@example.com',
      studentId: 'student_a1',
      studentName: 'Student A1',
      target: { type: 'payment', date: null, month: '2026-09', statusAtReport: 'paid' },
      status: 'open',
      createdAt: '2026-09-10T12:00:00Z',
      lastMessageAt: '2026-09-10T12:00:00Z',
      lastMessageBy: 'viewer',
      unreadForTutor: true,
      unreadForViewer: false,
    });
    await setDoc(doc(db, 'objections/obj_1/messages/msg_1'), {
      authorRole: 'viewer',
      body: 'Initial question about September payment.',
      createdAt: '2026-09-10T12:00:00Z',
    });

    // Server-only OTP doc
    await setDoc(doc(db, 'otpRequests/test@example.com'), {
      codeHash: 'abc',
      expiresAt: '2026-09-10T12:10:00Z',
    });
  });
}

describe('Firestore Security Rules (Emulator)', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: readFileSync(RULES_PATH, 'utf8'),
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedFixtures();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  describe('Unauthenticated & server-only paths', () => {
    it('denies unauthenticated access across collections and unknown roots', async () => {
      const db = testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(db, 'users/tutor_a/students/student_a1')));
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/payments/student_a1_2026-10'), {
          studentId: 'student_a1',
          month: '2026-10',
          paidAt: '2026-10-01T00:00:00Z',
        })
      );
      await assertFails(getDoc(doc(db, 'viewerGrants/viewer_a@example.com/tutors/tutor_a')));
      await assertFails(getDoc(doc(db, 'otpRequests/test@example.com')));
      await assertFails(getDoc(doc(db, 'objections/obj_1')));
      await assertFails(setDoc(doc(db, 'randomCollection/doc1'), { hello: 'world' }));
    });

    it('denies authenticated reads and writes to otpRequests', async () => {
      const db = authedDb(TUTOR_A);
      await assertFails(getDoc(doc(db, 'otpRequests/test@example.com')));
      await assertFails(setDoc(doc(db, 'otpRequests/tutora@example.com'), { code: '123456' }));
    });
  });

  describe('Cross-tutor isolation & profile whitelist', () => {
    it('isolates Tutor A from Tutor B data', async () => {
      const db = authedDb(TUTOR_A);
      await assertSucceeds(getDoc(doc(db, 'users/tutor_a/students/student_a1')));
      await assertFails(getDoc(doc(db, 'users/tutor_b/students/student_b1')));
      await assertFails(
        setDoc(doc(db, 'users/tutor_b/students/student_b2'), {
          name: 'Injected',
          rate: 100,
          rateType: 'flatMonthly',
        })
      );
      await assertFails(getDoc(doc(db, 'users/tutor_b/payments/student_b1_2026-09')));
      await assertFails(deleteDoc(doc(db, 'users/tutor_b/payments/student_b1_2026-09')));
      await assertFails(getDoc(doc(db, 'users/tutor_b/groups/group_b1')));
    });

    it('restricts profile writes to whitelisted fields and size limits', async () => {
      const db = authedDb(TUTOR_A);
      await assertSucceeds(updateDoc(doc(db, 'users/tutor_a'), { displayName: 'Tutor One' }));
      await assertSucceeds(updateDoc(doc(db, 'users/tutor_a'), { currencySymbol: 'BDT' }));
      await assertSucceeds(updateDoc(doc(db, 'users/tutor_a'), { phone: '+8801700000000' }));
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a'), { displayName: 'Tutor One', isAdmin: true })
      );
      await assertFails(updateDoc(doc(db, 'users/tutor_a'), { role: 'admin' }));
      await assertFails(updateDoc(doc(db, 'users/tutor_a'), { permissions: ['all'] }));
      await assertFails(updateDoc(doc(db, 'users/tutor_a'), { currencySymbol: '12345678901' }));
    });
  });

  describe('Student, group & groupStudent validation', () => {
    it('validates student fields and groupStudent ownership', async () => {
      const db = authedDb(TUTOR_A);
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/students/bad_rate'), {
          name: 'Zero? No, Negative',
          rate: -1,
          rateType: 'flatMonthly',
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/students/bad_type'), {
          name: 'Bad Type',
          rate: 1000,
          rateType: 'hourly',
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/groupStudents/foreign_member'), {
          name: 'Foreign',
          groupId: 'group_b1',
        })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/groupStudents/student_ga1'), {
          groupId: 'group_a2',
        })
      );
    });
  });

  describe('Attendance & groupAttendance status rules', () => {
    const validStatuses = [
      'taught',
      'studentCancelled',
      'teacherCancelled',
      'mutualSkipped',
      'skipped',
      'cancelled',
    ];

    it('allows all current and legacy attendance statuses for individual and group records', async () => {
      const db = authedDb(TUTOR_A);
      for (const [index, status] of validStatuses.entries()) {
        const day = String(index + 10).padStart(2, '0');
        await assertSucceeds(
          setDoc(doc(db, `users/tutor_a/attendance/att_s_${status}`), {
            studentId: 'student_a1',
            date: `2026-09-${day}`,
            status,
          })
        );
        await assertSucceeds(
          updateDoc(doc(db, 'users/tutor_a/attendance/att_a1'), { status })
        );
        await assertSucceeds(
          setDoc(doc(db, `users/tutor_a/groupAttendance/gatt_s_${status}`), {
            groupId: 'group_a1',
            date: `2026-09-${day}`,
            status,
            memberAttendance: {},
          })
        );
        await assertSucceeds(
          updateDoc(doc(db, 'users/tutor_a/groupAttendance/gatt_a1'), { status })
        );
      }

      // Deterministic idempotent writes used by the offline mutation queue
      await assertSucceeds(
        setDoc(doc(db, 'users/tutor_a/attendance/student_a1_2026-09-25'), {
          studentId: 'student_a1',
          date: '2026-09-25',
          status: 'teacherCancelled',
        })
      );
      await assertSucceeds(
        setDoc(
          doc(db, 'users/tutor_a/groupAttendance/group_a1_2026-09-25'),
          {
            groupId: 'group_a1',
            date: '2026-09-25',
            status: 'mutualSkipped',
          },
          { merge: true }
        )
      );
    });

    it('rejects invalid statuses, foreign targets, and immutable key mutations', async () => {
      const db = authedDb(TUTOR_A);
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/attendance/att_invalid'), {
          studentId: 'student_a1',
          date: '2026-09-20',
          status: 'excused',
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/groupAttendance/gatt_invalid'), {
          groupId: 'group_a1',
          date: '2026-09-20',
          status: 'excused',
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/attendance/att_foreign'), {
          studentId: 'student_b1',
          date: '2026-09-20',
          status: 'taught',
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/groupAttendance/gatt_foreign'), {
          groupId: 'group_b1',
          date: '2026-09-20',
          status: 'taught',
        })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/attendance/att_a1'), { studentId: 'student_a2' })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/attendance/att_a1'), { date: '2026-09-25' })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/groupAttendance/gatt_a1'), { groupId: 'group_a2' })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/groupAttendance/gatt_a1'), { date: '2026-09-25' })
      );
    });
  });

  describe('Payments & financial snapshot integrity', () => {
    it('allows valid payment creation for owned students and group members', async () => {
      const db = authedDb(TUTOR_A);
      await assertSucceeds(
        setDoc(doc(db, 'users/tutor_a/payments/student_a1_2026-10'), {
          studentId: 'student_a1',
          month: '2026-10',
          paidAt: '2026-10-01T10:00:00Z',
          amountDue: 5000,
          amountPaid: 5000,
          rateSnapshot: 5000,
          rateTypeSnapshot: 'flatMonthly',
          discountSnapshot: 0,
          groupId: null,
        })
      );
      await assertSucceeds(
        setDoc(doc(db, 'users/tutor_a/payments/student_ga1_2026-10'), {
          studentId: 'student_ga1',
          month: '2026-10',
          paidAt: '2026-10-01T10:00:00Z',
          amountDue: 3000,
          amountPaid: 3000,
          groupId: 'group_a1',
        })
      );
    });

    it('rejects foreign students, mismatched docId, immutable changes, and invalid snapshots', async () => {
      const db = authedDb(TUTOR_A);
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/payments/student_b1_2026-10'), {
          studentId: 'student_b1',
          month: '2026-10',
          paidAt: '2026-10-01T10:00:00Z',
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/payments/wrong_doc_id'), {
          studentId: 'student_a1',
          month: '2026-10',
          paidAt: '2026-10-01T10:00:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/payments/student_a1_2026-09'), {
          studentId: 'student_a2',
        })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/payments/student_a1_2026-09'), {
          month: '2026-11',
        })
      );
      await assertFails(
        updateDoc(doc(db, 'users/tutor_a/payments/student_a1_2026-09'), {
          amountPaid: -500,
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/payments/student_a1_2026-11'), {
          studentId: 'student_a1',
          month: '2026-11',
          paidAt: '2026-11-01T10:00:00Z',
          rateTypeSnapshot: 'hourly',
        })
      );
      await assertFails(
        setDoc(doc(db, 'users/tutor_a/payments/student_ga1_2026-11'), {
          studentId: 'student_ga1',
          month: '2026-11',
          paidAt: '2026-11-01T10:00:00Z',
          groupId: 'group_b1',
        })
      );
    });
  });

  describe('Viewer grants & section-level RBAC', () => {
    it('enforces grant read/write ownership and case-insensitive email matching', async () => {
      const viewerDb = authedDb(VIEWER_A);
      const unverifiedDb = authedDb(VIEWER_UNVERIFIED);
      const otherDb = authedDb(OTHER_VIEWER);
      const tutorADb = authedDb(TUTOR_A);
      const tutorBDb = authedDb(TUTOR_B);

      await assertSucceeds(getDoc(doc(viewerDb, 'viewerGrants/viewer_a@example.com/tutors/tutor_a')));
      await assertSucceeds(
        getDoc(doc(unverifiedDb, 'viewerGrants/viewer_a@example.com/tutors/tutor_a'))
      );
      await assertFails(getDoc(doc(otherDb, 'viewerGrants/viewer_a@example.com/tutors/tutor_a')));
      await assertFails(
        updateDoc(doc(viewerDb, 'viewerGrants/viewer_a@example.com/tutors/tutor_a'), {
          sections: { attendance: true, payments: true, reports: true, admin: true },
        })
      );
      await assertFails(
        setDoc(doc(tutorADb, 'viewerGrants/victim@example.com/tutors/tutor_a'), {
          tutorUid: 'tutor_b',
          studentId: 'student_a1',
        })
      );
      await assertFails(
        setDoc(doc(tutorADb, 'viewerGrants/Upper@Example.com/tutors/tutor_a'), {
          tutorUid: 'tutor_a',
          studentId: 'student_a1',
        })
      );
      await assertFails(
        setDoc(doc(tutorADb, 'viewerGrants/victim@example.com/tutors/tutor_a'), {
          tutorUid: 'tutor_a',
          studentId: 'student_b1',
        })
      );
      await assertFails(deleteDoc(doc(tutorBDb, 'viewerGrants/viewer_a@example.com/tutors/tutor_a')));
      await assertSucceeds(
        deleteDoc(doc(tutorADb, 'viewerGrants/viewer_a@example.com/tutors/tutor_a'))
      );
    });

    it('enforces verified email, read-only access, and per-section permissions', async () => {
      const viewerDb = authedDb(VIEWER_A);
      const unverifiedDb = authedDb(VIEWER_UNVERIFIED);
      const attOnlyDb = authedDb(VIEWER_ATT_ONLY);

      await assertSucceeds(getDoc(doc(viewerDb, 'users/tutor_a')));
      await assertSucceeds(getDoc(doc(viewerDb, 'users/tutor_a/students/student_a1')));
      await assertSucceeds(
        getDocs(
          query(
            collection(viewerDb, 'users/tutor_a/attendance'),
            where('studentId', '==', 'student_a1')
          )
        )
      );
      await assertSucceeds(getDoc(doc(viewerDb, 'users/tutor_a/payments/student_a1_2026-09')));

      // Unconstrained list query must fail
      await assertFails(getDocs(collection(viewerDb, 'users/tutor_a/attendance')));

      // Unverified viewer denied tutor data
      await assertFails(getDoc(doc(unverifiedDb, 'users/tutor_a')));
      await assertFails(getDoc(doc(unverifiedDb, 'users/tutor_a/students/student_a1')));

      // Viewer cannot write or escape granted student
      await assertFails(
        setDoc(doc(viewerDb, 'users/tutor_a/payments/student_a1_2026-10'), {
          studentId: 'student_a1',
          month: '2026-10',
          paidAt: '2026-10-01T00:00:00Z',
        })
      );
      await assertFails(getDoc(doc(viewerDb, 'users/tutor_a/students/student_a2')));
      await assertFails(getDoc(doc(viewerDb, 'users/tutor_b/students/student_b1')));

      // Section-level RBAC: attendance only cannot read payments
      await assertSucceeds(
        getDocs(
          query(
            collection(attOnlyDb, 'users/tutor_a/attendance'),
            where('studentId', '==', 'student_a1')
          )
        )
      );
      await assertFails(getDoc(doc(attOnlyDb, 'users/tutor_a/payments/student_a1_2026-09')));
    });

    it('isolates group viewers to their granted group and granted members', async () => {
      const groupDb = authedDb(GROUP_VIEWER);
      await assertSucceeds(getDoc(doc(groupDb, 'users/tutor_a/groups/group_a1')));
      await assertSucceeds(getDoc(doc(groupDb, 'users/tutor_a/groupStudents/student_ga1')));
      await assertSucceeds(
        getDocs(
          query(
            collection(groupDb, 'users/tutor_a/groupAttendance'),
            where('groupId', '==', 'group_a1')
          )
        )
      );
      await assertSucceeds(
        getDocs(
          query(
            collection(groupDb, 'users/tutor_a/payments'),
            where('studentId', 'in', ['student_ga1'])
          )
        )
      );

      // Cannot access other groups, non-granted members, or individual students
      await assertFails(getDoc(doc(groupDb, 'users/tutor_a/groups/group_a2')));
      await assertFails(getDoc(doc(groupDb, 'users/tutor_a/groupStudents/student_ga2')));
      await assertFails(getDoc(doc(groupDb, 'users/tutor_a/groupStudents/student_ga_other')));
      await assertFails(getDoc(doc(groupDb, 'users/tutor_a/groupAttendance/gatt_a2')));
      await assertFails(getDoc(doc(groupDb, 'users/tutor_a/students/student_a1')));
    });
  });

  describe('Objections & immutable messages', () => {
    it('allows atomic objection + initial message creation for all current statuses', async () => {
      const groupDb = authedDb(GROUP_VIEWER);
      const createdAt = '2026-09-12T10:00:00Z';

      for (const statusAtReport of [
        'taught',
        'studentCancelled',
        'teacherCancelled',
        'mutualSkipped',
      ]) {
        const batch = writeBatch(groupDb);
        const objRef = doc(groupDb, `objections/obj_group_${statusAtReport}`);
        const msgRef = doc(groupDb, `objections/obj_group_${statusAtReport}/messages/m1`);
        batch.set(objRef, {
          tutorUid: 'tutor_a',
          viewerEmail: 'group_viewer@example.com',
          studentId: 'student_ga1',
          studentName: 'Group Member A1',
          target: { type: 'attendance', date: '2026-09-02', month: null, statusAtReport },
          status: 'open',
          createdAt,
          lastMessageAt: createdAt,
          lastMessageBy: 'viewer',
          unreadForTutor: true,
          unreadForViewer: false,
        });
        batch.set(msgRef, {
          authorRole: 'viewer',
          body: `Please review ${statusAtReport}.`,
          createdAt,
        });
        await assertSucceeds(batch.commit());
      }
    });

    it('enforces objection invariants, list query filters, role rules, and message immutability', async () => {
      const tutorADb = authedDb(TUTOR_A);
      const viewerDb = authedDb(VIEWER_A);
      const otherDb = authedDb(OTHER_VIEWER);

      // Constrained queries matching ObjectionsContext succeed; partial/unconstrained fail
      await assertSucceeds(
        getDocs(query(collection(tutorADb, 'objections'), where('tutorUid', '==', 'tutor_a')))
      );
      await assertSucceeds(
        getDocs(
          query(
            collection(viewerDb, 'objections'),
            where('tutorUid', '==', 'tutor_a'),
            where('viewerEmail', '==', 'viewer_a@example.com'),
            where('studentId', '==', 'student_a1')
          )
        )
      );
      await assertFails(
        getDocs(
          query(
            collection(viewerDb, 'objections'),
            where('viewerEmail', '==', 'viewer_a@example.com')
          )
        )
      );
      await assertFails(getDocs(collection(otherDb, 'objections')));
      await assertFails(getDoc(doc(otherDb, 'objections/obj_1')));

      // Group viewer query using `studentId in [...]` (matches fixed ObjectionsContext)
      const groupDb = authedDb(GROUP_VIEWER);
      const groupBatch = writeBatch(groupDb);
      groupBatch.set(doc(groupDb, 'objections/obj_group_query'), {
        tutorUid: 'tutor_a',
        viewerEmail: 'group_viewer@example.com',
        studentId: 'student_ga1',
        studentName: 'Group Member A1',
        target: { type: 'attendance', date: '2026-09-02', month: null, statusAtReport: 'taught' },
        status: 'open',
        createdAt: '2026-09-12T10:00:00Z',
        lastMessageAt: '2026-09-12T10:00:00Z',
        lastMessageBy: 'viewer',
        unreadForTutor: true,
        unreadForViewer: false,
      });
      groupBatch.set(doc(groupDb, 'objections/obj_group_query/messages/m1'), {
        authorRole: 'viewer',
        body: 'Checking group attendance.',
        createdAt: '2026-09-12T10:00:00Z',
      });
      await assertSucceeds(groupBatch.commit());
      await assertSucceeds(
        getDocs(
          query(
            collection(groupDb, 'objections'),
            where('tutorUid', '==', 'tutor_a'),
            where('viewerEmail', '==', 'group_viewer@example.com'),
            where('studentId', 'in', ['student_ga1'])
          )
        )
      );
      await assertFails(
        getDocs(
          query(
            collection(groupDb, 'objections'),
            where('tutorUid', '==', 'tutor_a'),
            where('viewerEmail', '==', 'group_viewer@example.com'),
            where('studentId', 'in', ['student_ga1', 'student_ga2'])
          )
        )
      );

      // Invalid create invariants
      await assertFails(
        setDoc(doc(viewerDb, 'objections/obj_spoofed'), {
          tutorUid: 'tutor_a',
          viewerEmail: 'viewer_a@example.com',
          studentId: 'student_a1',
          studentName: 'Student A1',
          target: { type: 'attendance', date: '2026-09-01', month: null, statusAtReport: 'taught' },
          status: 'resolved',
          createdAt: '2026-09-12T10:00:00Z',
          lastMessageAt: '2026-09-12T10:00:00Z',
          lastMessageBy: 'viewer',
          unreadForTutor: true,
          unreadForViewer: false,
        })
      );
      await assertFails(
        setDoc(doc(viewerDb, 'objections/obj_bad_target'), {
          tutorUid: 'tutor_a',
          viewerEmail: 'viewer_a@example.com',
          studentId: 'student_a1',
          studentName: 'Student A1',
          target: {
            type: 'attendance',
            date: '2026-09-01',
            month: null,
            statusAtReport: 'bogusStatus',
          },
          status: 'open',
          createdAt: '2026-09-12T10:00:00Z',
          lastMessageAt: '2026-09-12T10:00:00Z',
          lastMessageBy: 'viewer',
          unreadForTutor: true,
          unreadForViewer: false,
        })
      );

      // Viewer cannot resolve or spoof tutor message
      await assertFails(updateDoc(doc(viewerDb, 'objections/obj_1'), { status: 'resolved' }));
      await assertFails(
        setDoc(doc(viewerDb, 'objections/obj_1/messages/m_spoof'), {
          authorRole: 'tutor',
          body: 'Spoofed reply',
          createdAt: '2026-09-12T10:05:00Z',
        })
      );

      // Message body > 1000 rejected
      await assertFails(
        setDoc(doc(viewerDb, 'objections/obj_1/messages/m_long'), {
          authorRole: 'viewer',
          body: 'a'.repeat(1001),
          createdAt: '2026-09-12T10:05:00Z',
        })
      );

      // Tutor resolves and replies; messages are immutable
      await assertSucceeds(
        updateDoc(doc(tutorADb, 'objections/obj_1'), {
          status: 'resolved',
          lastMessageAt: '2026-09-12T10:10:00Z',
          lastMessageBy: 'tutor',
          unreadForTutor: false,
          unreadForViewer: true,
        })
      );
      await assertSucceeds(
        setDoc(doc(tutorADb, 'objections/obj_1/messages/m_tutor'), {
          authorRole: 'tutor',
          body: 'Confirmed and updated.',
          createdAt: '2026-09-12T10:10:00Z',
        })
      );
      await assertFails(
        updateDoc(doc(tutorADb, 'objections/obj_1/messages/msg_1'), { body: 'Edited' })
      );
      await assertFails(deleteDoc(doc(tutorADb, 'objections/obj_1/messages/msg_1')));
    });
  });
});
