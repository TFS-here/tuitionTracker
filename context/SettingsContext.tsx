import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { updateProfile } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { CURRENCY_SYMBOL as DEFAULT_CURRENCY_SYMBOL } from '../constants/theme';

interface SettingsContextValue {
  currencySymbol: string;
  displayName: string;
  phone: string;
  setCurrencySymbol: (symbol: string) => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
  setPhone: (phone: string) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

function nameKeyFor(uid: string): string {
  return `profile_name:${uid}`;
}

function phoneKeyFor(uid: string): string {
  return `profile_phone:${uid}`;
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const [currencySymbol, setCurrencySymbolState] = useState(DEFAULT_CURRENCY_SYMBOL);
  const [displayName, setDisplayNameState] = useState('');
  const [phone, setPhoneState] = useState('');

  // Load global currency cache immediately to avoid brief reset flash.
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem('currencySymbol').then((cached) => {
      if (active && cached) setCurrencySymbolState(cached);
    });
    return () => {
      active = false;
    };
  }, []);

  // Load uid-scoped profile fields so switching accounts never flashes another user's info.
  useEffect(() => {
    if (!uid) {
      setDisplayNameState('');
      setPhoneState('');
      return;
    }

    let active = true;
    setDisplayNameState(user?.displayName ?? '');
    setPhoneState('');

    AsyncStorage.multiGet([nameKeyFor(uid), phoneKeyFor(uid)])
      .then((entries) => {
        if (!active) return;
        const map = Object.fromEntries(entries);
        if (map[nameKeyFor(uid)]) setDisplayNameState(map[nameKeyFor(uid)]!);
        if (map[phoneKeyFor(uid)] !== null && map[phoneKeyFor(uid)] !== undefined) {
          setPhoneState(map[phoneKeyFor(uid)]!);
        }
      })
      .catch(() => {});

    // Single real-time listener for settings & profile fields (replaces duplicate listeners).
    const unsubscribe = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data();
        if (typeof data?.currencySymbol === 'string' && data.currencySymbol.length > 0) {
          AsyncStorage.setItem('currencySymbol', data.currencySymbol).catch(() => {});
          setCurrencySymbolState(data.currencySymbol);
        }
        if (typeof data?.displayName === 'string') {
          AsyncStorage.setItem(nameKeyFor(uid), data.displayName).catch(() => {});
          setDisplayNameState(data.displayName);
        }
        if (typeof data?.phone === 'string') {
          AsyncStorage.setItem(phoneKeyFor(uid), data.phone).catch(() => {});
          setPhoneState(data.phone);
        }
      },
      (error) => {
        if (!active) return;
        console.warn('[SettingsContext] listener error', error);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [uid, user?.displayName]);

  const setCurrencySymbol = useCallback(
    async (symbol: string) => {
      const trimmed = symbol.trim().slice(0, 10);
      if (!trimmed) return;
      setCurrencySymbolState(trimmed);
      await AsyncStorage.setItem('currencySymbol', trimmed);
      if (!uid) return;
      try {
        await setDoc(doc(db, 'users', uid), { currencySymbol: trimmed }, { merge: true });
      } catch (err) {
        console.warn('[SettingsContext] Failed to save currency to Firestore:', err);
      }
    },
    [uid]
  );

  const setDisplayName = useCallback(
    async (nextName: string) => {
      if (!user || !uid) return;
      const trimmed = nextName.trim().slice(0, 100);
      setDisplayNameState(trimmed);
      await AsyncStorage.setItem(nameKeyFor(uid), trimmed);
      await Promise.all([
        updateProfile(user, { displayName: trimmed || null }),
        setDoc(doc(db, 'users', uid), { displayName: trimmed }, { merge: true }),
      ]);
    },
    [user, uid]
  );

  const setPhone = useCallback(
    async (nextPhone: string) => {
      if (!uid) return;
      const trimmed = nextPhone.trim().slice(0, 30);
      setPhoneState(trimmed);
      await AsyncStorage.setItem(phoneKeyFor(uid), trimmed);
      await setDoc(doc(db, 'users', uid), { phone: trimmed }, { merge: true });
    },
    [uid]
  );

  const value = useMemo<SettingsContextValue>(
    () => ({
      currencySymbol,
      displayName,
      phone,
      setCurrencySymbol,
      setDisplayName,
      setPhone,
    }),
    [currencySymbol, displayName, phone, setCurrencySymbol, setDisplayName, setPhone]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within a <SettingsProvider>');
  }
  return ctx;
}
