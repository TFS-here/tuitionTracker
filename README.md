# Tuition Tracker

A mobile app for private tutors to manage students, track attendance, and monitor earnings — built with React Native and Expo.

## Features

- **Optional Authentication** — Use the app immediately without logging in; data is stored locally
- **Email & Password Auth** — Standard sign up and sign in with email + password
- **Forgot Password** — Firebase sends a secure reset link to the user's email inbox
- **Auto Data Sync** — Local data is automatically uploaded to the cloud the first time you log in
- **Student Management** — Add, edit, and organize students with subject, schedule, and rate info
- **Attendance Tracking** — Calendar-based attendance with status cycling (taught / skipped / cancelled)
- **Earnings Dashboard** — Real-time monthly earnings with per-class and flat-monthly billing models
- **Payment Tracking** — Mark students as paid/pending per month
- **Monthly PDF Reports** — Generate a beautifully designed PDF report (with calendar grid) for any month and share it directly via WhatsApp, email, or any other app
- **Profile & Settings** — Editable display name, phone number, and currency symbol — persisted in both Firestore and AsyncStorage for instant offline access
- **Offline-First UX** — All saves are optimistic; Firestore syncs silently in the background
- **Glassmorphism UI** — Dark theme with blur surfaces, neon accents, and smooth Reanimated animations

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | [Expo SDK 54](https://expo.dev) + [Expo Router v4](https://docs.expo.dev/router/introduction/) |
| Language | TypeScript |
| UI | React Native + Reanimated 3 + expo-blur + expo-linear-gradient |
| Backend | Firebase (Auth, Firestore, Cloud Functions) |
| Fonts | Inter, Space Grotesk (via `@expo-google-fonts`) |
| State | React Context (AuthContext, TuitionContext, SettingsContext) |

## Project Structure

```
tuition-tracker/
├── app/                    # Expo Router file-based routes
│   ├── (auth)/             # Login & OTP verification screens
│   ├── (tabs)/             # Bottom tab navigator (Dashboard, Students, Profile)
│   ├── modals/             # Modal screens (student form)
│   ├── student/[id].tsx    # Student detail + calendar
│   └── payments.tsx        # Payment tracking screen
├── components/
│   ├── auth/               # OtpInput
│   ├── dashboard/          # Dashboard, TodayClasses
│   ├── students/           # StudentListItem
│   └── ui/                 # GlassCard, GlassInput
├── config/
│   └── firebase.ts         # Firebase app initialization
├── constants/
│   └── theme.ts            # Colors, Fonts, Spacing, Radius, Blur
├── context/
│   ├── AuthContext.tsx      # Auth state + OTP flow
│   ├── SettingsContext.tsx  # Currency symbol + user preferences
│   └── TuitionContext.tsx   # Students, attendance, payments CRUD
├── functions/              # Firebase Cloud Functions (OTP email)
├── types/
│   └── index.ts            # Student, AttendanceRecord, PaymentRecord
└── utils/
    ├── attendance.ts       # Status cycling logic
    ├── date.ts             # Date key helpers
    ├── earnings.ts         # Monthly earnings computation
    ├── format.ts           # Display formatting
    └── report.ts           # Monthly PDF generation & sharing
```

## Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [Expo CLI](https://docs.expo.dev/get-started/installation/) (`npx expo`)
- A Firebase project with **Authentication**, **Firestore**, and **Cloud Functions** enabled
- [Expo Go](https://expo.dev/go) app on your phone (for physical device testing)

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Firebase

Edit [`config/firebase.ts`](config/firebase.ts) and replace the placeholder values with your Firebase project credentials:

```ts
const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};
```

### 3. Deploy Cloud Functions (for OTP emails)

```bash
cd functions
npm install
firebase deploy --only functions
```

### 4. Set up Firestore rules

```bash
firebase deploy --only firestore:rules
```

## Running the App

```bash
npx expo start
```

| Target | Action |
|--------|--------|
| Android emulator | Press `a` |
| iOS simulator | Press `i` (macOS only) |
| Physical device | Scan QR code with Expo Go |
| Web | Press `w` |

## Data Storage

| Mode | Storage | Behavior |
|------|---------|----------|
| **Logged out** | `AsyncStorage` (local) | All data is stored on-device only. |
| **Logged in** | Firebase Firestore (cloud) + `AsyncStorage` | Data syncs in real-time across devices. AsyncStorage is always written first for instant offline access. |
| **First login** | Both | Any local data is automatically uploaded and merged into your account. |

> **Profile fields** (display name, phone number, currency) are always written to both Firestore and AsyncStorage, so they survive network interruptions and app restarts without disappearing.

## Billing Models

The app supports two rate types per student:

- **Per Class** (`perClass`) — Earnings = sessions taught × rate per class
- **Flat Monthly** (`flatMonthly`) — Fixed monthly fee regardless of session count

## License

Private project.
