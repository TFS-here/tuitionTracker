import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth } from '../config/firebase';

interface AuthContextValue {
  user: User | null;
  // True until the FIRST onAuthStateChanged callback fires. Firebase's
  // persisted-session restore isn't instant, so rendering "not logged in"
  // before this flips false would flash the login screen at every already
  // logged-in user for a moment on launch.
  initializing: boolean;
  signUp: (email: string, password: string, name?: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  emailVerified: boolean;
  sendVerificationEmail: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function messageFrom(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    // Map Firebase auth error codes to human-readable messages
    const code = (error as any).code as string | undefined;
    if (code === 'auth/email-already-in-use') return 'An account with this email already exists.';
    if (code === 'auth/invalid-email') return 'That email address is not valid.';
    if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
    if (code === 'auth/user-not-found') return 'No account found with that email.';
    if (code === 'auth/wrong-password') return 'Incorrect password — try again.';
    if (code === 'auth/invalid-credential') return 'Incorrect email or password.';
    if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a moment and try again.';
    if (error.message) return error.message;
  }
  return fallback;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);
  // Mirrors user.emailVerified, but it's stable enough for React renders and
  // gets explicitly refreshed after a verification link is clicked.
  const [emailVerified, setEmailVerified] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(nextUser?.emailVerified ?? false);
      setInitializing(false);
    });
    return unsubscribe;
  }, []);

  const signUp = useCallback(async (email: string, password: string, name?: string) => {
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      if (name?.trim()) {
        await updateProfile(credential.user, { displayName: name.trim() });
      }
      // Every new account verifies before it can consume a viewer grant. Tutor
      // accounts can still use the app while unverified; the claim is required
      // only by cross-account viewer reads in Firestore rules.
      await sendEmailVerification(credential.user);
      setUser({ ...credential.user });
      setEmailVerified(false);
    } catch (error) {
      throw new Error(messageFrom(error, 'Could not create your account — try again.'));
    }
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      throw new Error(messageFrom(error, 'Could not sign you in — try again.'));
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error) {
      throw new Error(messageFrom(error, 'Could not send reset email — try again.'));
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Sign in before requesting a verification email.');
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (error) {
      throw new Error(messageFrom(error, 'Could not send the verification email — try again.'));
    }
  }, []);

  const refreshVerification = useCallback(async (): Promise<boolean> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return false;
    try {
      await currentUser.reload();
      // email_verified is embedded in the ID token. Reloading the User object
      // alone leaves Firestore evaluating the stale token and denying access.
      await currentUser.getIdToken(true);
      const verified = currentUser.emailVerified;
      setUser({ ...currentUser });
      setEmailVerified(verified);
      return verified;
    } catch (error) {
      throw new Error(messageFrom(error, 'Could not refresh verification status — try again.'));
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const value: AuthContextValue = {
    user,
    initializing,
    signUp,
    signIn,
    sendPasswordReset,
    signOut,
    emailVerified,
    sendVerificationEmail,
    refreshVerification,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
