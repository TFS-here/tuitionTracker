import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { ViewerGrant } from '../types';
import { useAuth } from './AuthContext';

interface ViewerContextValue {
  grants: ViewerGrant[];
  loading: boolean;
  isViewer: boolean;
}

const ViewerContext = createContext<ViewerContextValue | undefined>(undefined);

export function ViewerProvider({ children }: { children: React.ReactNode }) {
  const { user, emailVerified, initializing } = useAuth();
  const [grants, setGrants] = useState<ViewerGrant[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // The grant index itself is readable before verification so we can identify
    // that this account is a viewer and route it to verification. Actual tutor
    // data remains protected by email_verified in firestore.rules.
    const email = user?.email?.trim().toLowerCase();
    if (initializing) return;
    if (!email) {
      setGrants([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    return onSnapshot(
      collection(db, 'viewerGrants', email, 'tutors'),
      (snapshot) => {
        setGrants(
          snapshot.docs.map((grantDoc) => ({
            ...(grantDoc.data() as ViewerGrant),
            tutorUid: grantDoc.id,
          }))
        );
        setLoading(false);
      },
      (error) => {
        console.warn('[ViewerContext] grant listener error', error);
        setGrants([]);
        setLoading(false);
      }
    );
  }, [user?.email, initializing, emailVerified]);

  const value = useMemo<ViewerContextValue>(
    () => ({ grants, loading, isViewer: grants.length > 0 }),
    [grants, loading]
  );

  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>;
}

export function useViewer() {
  const context = useContext(ViewerContext);
  if (!context) throw new Error('useViewer must be used within a <ViewerProvider>');
  return context;
}
