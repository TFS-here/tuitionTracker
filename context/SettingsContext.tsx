import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { CURRENCY_SYMBOL as DEFAULT_CURRENCY_SYMBOL } from '../constants/theme';

interface SettingsContextValue {
  currencySymbol: string;
  setCurrencySymbol: (symbol: string) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const [currencySymbol, setCurrencySymbolState] = useState(DEFAULT_CURRENCY_SYMBOL);

  // On first mount, immediately load from AsyncStorage so the value is
  // available before Firestore responds (avoids the brief "reset to default" flash).
  useEffect(() => {
    AsyncStorage.getItem('currencySymbol').then((cached) => {
      if (cached) setCurrencySymbolState(cached);
    });
  }, []);

  // When logged in, keep in sync with Firestore in real-time.
  useEffect(() => {
    if (!uid) return;

    let active = true;
    const ref = doc(db, 'users', uid);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!active) return;
        const data = snap.data();
        if (data?.currencySymbol) {
          // Keep local cache in sync too
          AsyncStorage.setItem('currencySymbol', data.currencySymbol).catch(() => {});
          setCurrencySymbolState(data.currencySymbol);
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
  }, [uid]);

  const setCurrencySymbol = useCallback(
    async (symbol: string) => {
      setCurrencySymbolState(symbol); // optimistic update
      // Always write to local cache first so it survives offline / reload
      await AsyncStorage.setItem('currencySymbol', symbol);
      if (!uid) return;
      // Await so Firestore definitely has it on next reload
      try {
        await setDoc(doc(db, 'users', uid), { currencySymbol: symbol }, { merge: true });
      } catch (err) {
        console.warn('[SettingsContext] Failed to save currency to Firestore:', err);
        // AsyncStorage still has it, so it's not lost
      }
    },
    [uid]
  );

  const value: SettingsContextValue = { currencySymbol, setCurrencySymbol };

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within a <SettingsProvider>');
  }
  return ctx;
}
