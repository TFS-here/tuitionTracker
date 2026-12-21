import { initializeApp, getApp, getApps } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import { initializeAuth, getAuth, Auth } from 'firebase/auth';
import { getFunctions } from 'firebase/functions';
import { Platform } from 'react-native';

// NOTE: In Expo-managed React Native apps, environment variables should be provided via app.config.js or expo-constants.
// The .env file is used for local Node scripts, but we avoid importing 'dotenv' in the bundled code.


// Validate required Firebase env vars
const requiredEnv = [
  'EXPO_PUBLIC_FIREBASE_API_KEY',
  'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'EXPO_PUBLIC_FIREBASE_APP_ID',
  'EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID',
];
const missingEnv = requiredEnv.filter((k) => !process.env[k]);
if (missingEnv.length) {
  console.error('❌ Missing Firebase environment variables:', missingEnv.join(', '));
}

// Only import AsyncStorage and React Native persistence on native platforms
let AsyncStorage: any;
let getReactNativePersistence: any;

if (Platform.OS !== 'web') {
  try {
    AsyncStorage = require('@react-native-async-storage/async-storage').default;
    // @ts-ignore - Known TypeScript issue with Firebase v11
    getReactNativePersistence = require('firebase/auth').getReactNativePersistence;
  } catch (e) {
    console.warn('AsyncStorage or React Native persistence not available, falling back to default web auth.', e);
    AsyncStorage = undefined;
    getReactNativePersistence = undefined;
  }
}


const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || '',
};

// ─── EmailJS Configuration ─────────────────────────────────────────────────
export const EMAILJS_CONFIG = {
  serviceId: process.env.EXPO_PUBLIC_EMAILJS_SERVICE_ID || '',
  templateId: process.env.EXPO_PUBLIC_EMAILJS_TEMPLATE_ID || '',
  publicKey: process.env.EXPO_PUBLIC_EMAILJS_PUBLIC_KEY || '',
};

let app;
let auth: Auth;

if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
  if (Platform.OS === 'web') {
    // Web: getAuth uses browser persistence (IndexedDB/localStorage) by default.
    // getReactNativePersistence does not exist in the web build of firebase/auth.
    auth = getAuth(app);
  } else {
    // Native: initializeAuth so we can wire AsyncStorage persistence.
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  }
} else {
  // Hot reload or secondary mount — app and auth already exist, just retrieve them.
  app = getApp();
  auth = getAuth(app);
}

const db = getFirestore(app);
const functions = getFunctions(app);

if (__DEV__) {
  console.log('Firebase + Auth initialized successfully.');
}

export { db, auth, functions };
export default app;
