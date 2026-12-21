import {
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { QueuedMutation } from './types';

/**
 * Executes a single queued mutation against Firestore using idempotent writes.
 */
export async function executeFirestoreMutation(mutation: QueuedMutation): Promise<void> {
  const { uid, payload } = mutation;

  switch (payload.kind) {
    case 'attendance.upsert': {
      await setDoc(doc(db, 'users', uid, 'attendance', payload.docId), {
        studentId: payload.studentId,
        date: payload.date,
        status: payload.status,
      });
      return;
    }
    case 'attendance.delete': {
      await deleteDoc(doc(db, 'users', uid, 'attendance', payload.docId));
      return;
    }
    case 'groupAttendance.upsert': {
      // merge preserves any existing memberAttendance roster entries.
      await setDoc(
        doc(db, 'users', uid, 'groupAttendance', payload.docId),
        {
          groupId: payload.groupId,
          date: payload.date,
          status: payload.status,
        },
        { merge: true }
      );
      return;
    }
    case 'groupAttendance.delete': {
      await deleteDoc(doc(db, 'users', uid, 'groupAttendance', payload.docId));
      return;
    }
    case 'groupAttendance.setMember': {
      const ref = doc(db, 'users', uid, 'groupAttendance', payload.docId);
      const snapshot = await getDoc(ref);
      if (snapshot.exists()) {
        await updateDoc(ref, {
          [`memberAttendance.${payload.studentId}`]:
            payload.status !== null ? payload.status : deleteField(),
        });
      } else if (payload.status !== null) {
        await setDoc(ref, {
          groupId: payload.groupId,
          date: payload.date,
          status: 'taught',
          memberAttendance: { [payload.studentId]: payload.status },
        });
      }
      return;
    }
    case 'payment.upsert': {
      await setDoc(doc(db, 'users', uid, 'payments', payload.docId), payload.payment);
      return;
    }
    case 'payment.delete': {
      await deleteDoc(doc(db, 'users', uid, 'payments', payload.docId));
      return;
    }
  }
}
