import { initializeApp, getApp, getApps } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import { initializeAuth, getAuth, Auth } from 'firebase/auth';
// @ts-ignore - Known TypeScript issue with Firebase v11
import { getReactNativePersistence } from 'firebase/auth';
import { getFunctions } from 'firebase/functions';
import AsyncStorage from '@react-native-async-storage/async-storage';


const firebaseConfig = {
  apiKey: "AIzaSyDUKu2NtNkvvJO_3ET93vurj0Ky2h-Spls",
  authDomain: "tuitiontracker-47388.firebaseapp.com",
  projectId: "tuitiontracker-47388",
  storageBucket: "tuitiontracker-47388.firebasestorage.app",
  messagingSenderId: "33948239115",
  appId: "1:33948239115:web:1fd29c23dc451ba0a50e0e",
  measurementId: "G-NJQVK6PEYT"
};

// ─── EmailJS Configuration ─────────────────────────────────────────────────
export const EMAILJS_CONFIG = {
  serviceId: 'service_zxlwo5o',
  templateId: 'template_mrq8xnt',
  publicKey: '40xoXi4B6lKoExheE',
};

let app;
let auth: Auth;

if (getApps().length === 0) {
  // First initialization — call initializeAuth so we can set persistence.
  app = initializeApp(firebaseConfig);
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} else {
  // Hot reload or secondary mount — app and auth already exist, just retrieve them.
  app = getApp();
  auth = getAuth(app);
}

const db = getFirestore(app);
const functions = getFunctions(app);

console.log('Firebase + Auth initialized successfully.');

export { db, auth, functions };
export default app;
