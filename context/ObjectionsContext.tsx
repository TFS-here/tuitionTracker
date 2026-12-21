import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  Objection,
  ObjectionAuthorRole,
  ObjectionStatus,
  ObjectionTarget,
} from '../types';
import { useAuth } from './AuthContext';
import { useViewer } from './ViewerContext';
import { useRole } from './RoleContext';
import { chunkArray } from '../utils/ledger';
import { getGrantStudentIds } from '../utils/objections';

const CLOUD_ONLY_ERROR = 'Sign in to use objections - this feature needs a cloud account.';

export interface RaiseObjectionInput {
  tutorUid: string;
  studentId: string;
  studentName: string;
  target: ObjectionTarget;
  body: string;
}

interface ObjectionsContextValue {
  objections: Objection[];
  loading: boolean;
  unreadCount: number;
  role: ObjectionAuthorRole;
  raiseObjection: (input: RaiseObjectionInput) => Promise<string>;
  sendMessage: (objectionId: string, body: string) => Promise<void>;
  setObjectionStatus: (objectionId: string, status: ObjectionStatus) => Promise<void>;
  markThreadRead: (objectionId: string) => Promise<void>;
}

const ObjectionsContext = createContext<ObjectionsContextValue | undefined>(undefined);

export function ObjectionsProvider({ children }: { children: React.ReactNode }) {
  const { user, emailVerified, initializing } = useAuth();
  const { grants, loading: viewerLoading } = useViewer();
  const { role } = useRole();
  const [objections, setObjections] = useState<Objection[]>([]);
  const [loading, setLoading] = useState(true);
  const authorRole: ObjectionAuthorRole = role === 'student' ? 'viewer' : 'tutor';
  const emailLower = user?.email?.trim().toLowerCase() ?? '';

  useEffect(() => {
    if (initializing || viewerLoading) return;
    if (!user || !role || (role === 'student' && (!emailVerified || !emailLower))) {
      setObjections([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let active = true;

    if (role === 'teacher') {
      const objectionsQuery = query(
        collection(db, 'objections'),
        where('tutorUid', '==', user.uid)
      );
      const unsubscribe = onSnapshot(
        objectionsQuery,
        (snapshot) => {
          if (!active) return;
          const tutorObjections = snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }) as Objection)
            .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
          setObjections(tutorObjections);
          setLoading(false);
        },
        (error) => {
          if (!active) return;
          console.warn('[ObjectionsContext] listener error', error);
          setObjections([]);
          setLoading(false);
        }
      );
      return () => {
        active = false;
        unsubscribe();
      };
    }

    if (grants.length === 0) {
      setObjections([]);
      setLoading(false);
      return;
    }

    // Security rules authorize viewer reads through one specific tutor grant.
    // Subscribe per grant (and chunk group studentIds under Firestore's 30-item
    // `in` limit) so every query proves access for both single and group grants.
    const subscriptions = grants.flatMap((grant) => {
      const studentIds = getGrantStudentIds(grant);
      return chunkArray(studentIds, 30).map((studentChunk, chunkIndex) => ({
        key: `${grant.tutorUid}:${chunkIndex}`,
        tutorUid: grant.tutorUid,
        studentChunk,
      }));
    });

    if (subscriptions.length === 0) {
      setObjections([]);
      setLoading(false);
      return;
    }

    const objectionsBySubscription = new Map<string, Objection[]>();
    let pendingSnapshots = subscriptions.length;
    const publishMergedObjections = () => {
      if (!active) return;
      const mergedById = new Map<string, Objection>();
      objectionsBySubscription.forEach((items) => {
        items.forEach((item) => mergedById.set(item.id, item));
      });
      const merged = Array.from(mergedById.values()).sort((a, b) =>
        b.lastMessageAt.localeCompare(a.lastMessageAt)
      );
      setObjections(merged);
      setLoading(false);
    };

    const unsubscribes = subscriptions.map(({ key, tutorUid, studentChunk }) => {
      const studentFilter =
        studentChunk.length === 1
          ? where('studentId', '==', studentChunk[0])
          : where('studentId', 'in', studentChunk);
      const objectionsQuery = query(
        collection(db, 'objections'),
        where('tutorUid', '==', tutorUid),
        where('viewerEmail', '==', emailLower),
        studentFilter
      );
      return onSnapshot(
        objectionsQuery,
        (snapshot) => {
          if (!active) return;
          objectionsBySubscription.set(
            key,
            snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Objection)
          );
          pendingSnapshots = Math.max(0, pendingSnapshots - 1);
          if (pendingSnapshots === 0) publishMergedObjections();
        },
        (error) => {
          if (!active) return;
          console.warn('[ObjectionsContext] listener error', error);
          objectionsBySubscription.set(key, []);
          pendingSnapshots = Math.max(0, pendingSnapshots - 1);
          if (pendingSnapshots === 0) publishMergedObjections();
        }
      );
    });

    return () => {
      active = false;
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [user, emailLower, emailVerified, initializing, role, viewerLoading, grants]);

  const requireUser = useCallback(() => {
    if (!user) throw new Error(CLOUD_ONLY_ERROR);
    return user;
  }, [user]);

  const raiseObjection = useCallback(async (input: RaiseObjectionInput) => {
    const currentUser = requireUser();
    if (role !== 'student' || !emailVerified || !currentUser.email) {
      throw new Error('Only a verified viewer can raise an objection.');
    }
    const body = input.body.trim();
    if (!body) throw new Error('Write a message before sending.');
    if (body.length > 1000) throw new Error('Messages cannot exceed 1000 characters.');

    const objectionRef = doc(collection(db, 'objections'));
    const messageRef = doc(collection(objectionRef, 'messages'));
    const createdAt = new Date().toISOString();
    const batch = writeBatch(db);
    batch.set(objectionRef, {
      tutorUid: input.tutorUid,
      viewerEmail: currentUser.email.trim().toLowerCase(),
      studentId: input.studentId,
      studentName: input.studentName,
      target: input.target,
      status: 'open',
      createdAt,
      lastMessageAt: createdAt,
      lastMessageBy: 'viewer',
      unreadForTutor: true,
      unreadForViewer: false,
    });
    batch.set(messageRef, { authorRole: 'viewer', body, createdAt });
    await batch.commit();
    return objectionRef.id;
  }, [emailVerified, role, requireUser]);

  const sendMessage = useCallback(async (objectionId: string, rawBody: string) => {
    requireUser();
    const body = rawBody.trim();
    if (!body) throw new Error('Write a message before sending.');
    if (body.length > 1000) throw new Error('Messages cannot exceed 1000 characters.');

    const objectionRef = doc(db, 'objections', objectionId);
    const createdAt = new Date().toISOString();
    const batch = writeBatch(db);
    batch.set(doc(collection(objectionRef, 'messages')), { authorRole, body, createdAt });
    batch.update(objectionRef, {
      lastMessageAt: createdAt,
      lastMessageBy: authorRole,
      ...(authorRole === 'viewer'
        ? { unreadForTutor: true, unreadForViewer: false }
        : { unreadForTutor: false, unreadForViewer: true }),
    });
    await batch.commit();
  }, [authorRole, requireUser]);

  const setObjectionStatus = useCallback(async (objectionId: string, status: ObjectionStatus) => {
    requireUser();
    if (authorRole !== 'tutor') throw new Error('Only the tutor can change objection status.');
    await updateDoc(doc(db, 'objections', objectionId), { status });
  }, [authorRole, requireUser]);

  const markThreadRead = useCallback(async (objectionId: string) => {
    requireUser();
    await updateDoc(doc(db, 'objections', objectionId), {
      [authorRole === 'viewer' ? 'unreadForViewer' : 'unreadForTutor']: false,
    });
  }, [authorRole, requireUser]);

  const unreadCount = useMemo(
    () => objections.filter((item) => authorRole === 'viewer' ? item.unreadForViewer : item.unreadForTutor).length,
    [objections, authorRole]
  );

  const value = useMemo<ObjectionsContextValue>(() => ({
    objections,
    loading,
    unreadCount,
    role: authorRole,
    raiseObjection,
    sendMessage,
    setObjectionStatus,
    markThreadRead,
  }), [objections, loading, unreadCount, authorRole, raiseObjection, sendMessage, setObjectionStatus, markThreadRead]);

  return <ObjectionsContext.Provider value={value}>{children}</ObjectionsContext.Provider>;
}

export function useObjections() {
  const context = useContext(ObjectionsContext);
  if (!context) throw new Error('useObjections must be used within an <ObjectionsProvider>');
  return context;
}