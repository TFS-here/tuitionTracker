import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

export type AppRole = 'teacher' | 'student';

interface RoleContextValue {
  role: AppRole | null;
  selectRole: (role: AppRole) => void;
  clearRole: () => void;
}

const RoleContext = createContext<RoleContextValue | undefined>(undefined);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [role, setRole] = useState<AppRole | null>(null);

  // A role belongs to the authenticated session, never to a different account.
  useEffect(() => {
    setRole(null);
  }, [user?.uid]);

  const value = useMemo(() => ({
    role,
    selectRole: setRole,
    clearRole: () => setRole(null),
  }), [role]);

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) throw new Error('useRole must be used within a <RoleProvider>');
  return context;
}