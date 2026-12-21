# Tuition Tracker

[![CI](https://github.com/TFS-here/tuitionTracker/actions/workflows/ci.yml/badge.svg)](https://github.com/TFS-here/tuitionTracker/actions/workflows/ci.yml)

A mobile app for private tutors to manage students, track attendance, and monitor earnings — built with React Native and Expo.

## Features

- **Optional Authentication** — Use the app immediately without logging in; data is stored locally
- **Email & Password Auth** — Standard sign up and sign in with email + password
- **Forgot Password** — Firebase sends a secure reset link to the user's email inbox
- **Auto Data Sync** — Local data is automatically uploaded to the cloud the first time you log in
- **Student Management** — Add, edit, search, and filter students and groups (`All` / `Pending dues`), grouped into `Active` and `Paused` spaced cards with serif avatars, payment status, highlighted today's schedule, and recent 5-class attendance dot strips; groups also include interactive **Attendance sheet** (member × date matrix) and **Payment sheet** (`This month` / `6 months` matrix + `Mark all paid`) modals
- **Attendance Tracking** — Calendar-based attendance with 4-state status cycling (`taught`, `studentCancelled`, `teacherCancelled`, `mutualSkipped`)
- **Earnings Dashboard** — Real-time monthly earnings with per-class and flat-monthly billing models
- **Payment Tracking** — Mark individual students and group members as paid/pending per month with immutable financial snapshots
- **Monthly, Yearly & Lifetime PDF Reports** — Clean letterhead PDF reports with calendar grids, tabular numerals, zebra-striped breakdowns, and distinct status colors, ready to share via WhatsApp, email, or any other app
- **Viewer Portal & Objections** — Share read-only attendance, payment, and report access for both individual students and groups with verified viewer emails, complete with a redesigned Student Dashboard (attendance rate hero, 4-color status mix, interactive 6-month attendance chart, 5-dot teacher cards, group payment status, and live objection threads)
- **Settings, Sync Status & Data Export** — Bottom-sheet editors for display name, phone, and currency (with codes + custom symbol), uid-scoped profile cache via a single `SettingsContext` listener, email verification badge, calm human-language sync status, JSON data export, and app version footer
- **Offline-First UX & Deterministic Sync Queue** — Attendance and payment edits save optimistically via a persistent AsyncStorage queue with idempotent doc IDs, last-write-wins coalescing, exponential backoff retries, AppState resume flushing, and a quiet dashboard sync banner when changes wait or fail
- **Natural-Language Quick Log (Optional AI Proxy)** — Confirm-before-write sheet that parses English, Banglish, or Bengali tutor notes via a Cloudflare Worker Gemini proxy (`responseSchema` JSON, Firebase JWT verification, rate limiting), validates every suggestion deterministically against the real roster, and routes confirmed changes through the offline mutation queue
- **Warm Evening Study Desk UI** — Warm espresso-charcoal surfaces, chalkboard sage-emerald accent, subtle brass highlights, `Newsreader` editorial display titles, `IBM Plex Mono` ledger figures, and `Inter` UI typography
- **Interactive Onboarding Tutorial** — Scroll-linked "Interactive Desk Cards" walkthrough tailored separately for Teachers (including a live tappable 5-day attendance billing demo, group sheets, and read-only parent portal) and Students/Viewers (read-only access pass, shared sections, and anchored thread preview)
- **Monthly Ledger & 6-Month Earnings Chart** — Real-time Collected vs Pending split bar, 3-column ruled register strip, interactive 6-month earnings bar chart, and recent 5-class attendance dot strips across student/group lists

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | [Expo SDK 58](https://expo.dev) + [Expo Router](https://docs.expo.dev/router/introduction/) |
| Language | TypeScript |
| UI | React Native 0.88 + React 19.3 + Reanimated 4.7 |
| Backend | Firebase (Auth, Firestore) |
| Fonts | Inter, Newsreader, IBM Plex Mono (via `@expo-google-fonts`) |
| PDF Export | `expo-print` + `expo-file-system` + `expo-sharing` |
| State | React Context (AuthContext, RoleContext, SettingsContext, TuitionContext, ViewerContext, ObjectionsContext) |

## Project Structure

```
tuition-tracker/
├── app/                    # Expo Router file-based routes
│   ├── (auth)/             # Login, forgot password & email verification screens
│   ├── (tabs)/             # Bottom tab navigator (Dashboard, Students, Profile)
│   ├── group/[id].tsx      # Group detail, batch calendar, member roster & sharing
│   ├── modals/             # Modal forms (student-form, group-form)
│   ├── objections/         # Objection thread list & conversation detail
│   ├── student/[id].tsx    # Student detail + calendar + reports
│   ├── viewer/             # Student/parent read-only portal & shared record detail
│   ├── payments.tsx        # Monthly payment tracking (Individual & Groups)
│   ├── reports.tsx         # Yearly / Lifetime reports & PDF export
│   ├── role-select.tsx     # Teacher / Student role switcher
│   └── tutorial.tsx        # Role-specific onboarding slides
├── components/
│   ├── dashboard/          # Dashboard, EarningsChart, TodayClasses
│   ├── groups/             # GroupAttendanceSheet (matrix), GroupPaymentSheet (month & 6m matrix)
│   ├── objections/         # ObjectionSheet
│   ├── quicklog/           # QuickLogSheet (confirm-before-write natural-language entry)
│   ├── students/           # StudentListItem
│   ├── tutorial/           # Interactive Desk Card onboarding slides & visuals
│   ├── ui/                 # Screen, Header, SectionHeader, Card, ListRow, Button, Input, Badge, SplitBar, AttendanceStrip, SyncStatusBanner, SegmentedControl, Sheet, EmptyState, Avatar, TimeWheelSheet
│   └── viewer/             # ViewerAttendanceChart (6-month stacked bar chart)
├── config/
│   └── firebase.ts         # Firebase app initialization
├── constants/
│   └── theme.ts            # Warm study-desk tokens, Typography (Inter/Newsreader/IBM Plex Mono), Spacing, Radius, Elevation, Motion
├── context/
│   ├── AuthContext.tsx     # Auth state & email verification flow
│   ├── ObjectionsContext.tsx # Objection threads & replies (supports single & chunked group grants)
│   ├── RoleContext.tsx     # Per-session teacher/student role
│   ├── SettingsContext.tsx # Currency symbol + user preferences
│   ├── TuitionContext.tsx  # Thin composition root uniting domain hooks & repositories
│   └── ViewerContext.tsx   # Shared viewer grant listener
├── hooks/
│   └── tuition/            # Domain hooks (data sync, students, groups, attendance, payments, sharing)
├── repositories/
│   ├── localStorage.ts     # Typed AsyncStorage persistence & offline migration helpers
│   ├── tuitionRepository.ts # Pure Firestore CRUD, transactions, batches & live listeners
│   └── types.ts            # Shared repository & domain input interfaces
├── services/
│   └── quickLogClient.ts   # Typed HTTP client for the Quick Log proxy (Firebase ID token auth)
├── sync/
│   ├── mutationExecutor.ts # Idempotent Firestore write executor
│   ├── queueCore.ts        # Pure FIFO queue, coalescing, backoff & optimistic overlay engine
│   ├── queueStorage.ts     # Resilient AsyncStorage persistence for queued mutations
│   ├── types.ts            # Discriminated union mutation & sync status types
│   └── useOfflineMutationQueue.ts # Single-flight flush hook with AppState resume & retry timer
├── tests/                  # Vitest unit tests (earnings, ledger, date, tuitionDomain, syncQueue, quickLog, backup, groupSheets, viewerSummary) & rules/ suite
│   └── rules/              # Real Firestore security rules tests (@firebase/rules-unit-testing)
├── types/
│   └── index.ts            # Domain models & snapshot types
├── utils/
│   ├── attendance.ts       # Status cycling logic & distinct 4-state colors
│   ├── backup.ts           # Versioned JSON backup payload & Expo Go-safe file sharing
│   ├── date.ts             # Local date/time key helpers
│   ├── earnings.ts         # Monthly/yearly/lifetime earnings computation
│   ├── format.ts           # Display formatting
│   ├── groupSheets.ts      # Pure group attendance & multi-month payment matrix helpers
│   ├── ledger.ts           # Shared monthly collected/pending rollups & Firestore `in` query chunking
│   ├── objections.ts       # Objection target formatting & grant student ID extraction
│   ├── quickLog.ts         # Pure Quick Log roster serialization & deterministic response validator
│   ├── report.ts           # Clean HTML-to-PDF generation & sharing
│   ├── tuitionDomain.ts    # Pure validation, payment snapshot builder, stats & demo helpers
│   ├── tutorial.ts         # Onboarding completion flags
│   └── viewerSummary.ts    # Pure viewer attendance rollups, 6m series & payment state helpers
└── workers/
    └── quick-log/          # Free-tier Cloudflare Worker Gemini proxy + 15-case eval suite
```

## Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [Expo CLI](https://docs.expo.dev/get-started/installation/) (`npx expo`)
- A Firebase project with **Authentication** and **Firestore** enabled
- [Expo Go](https://expo.dev/go) app on your phone (for physical device testing)

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Firebase

Copy `.env.example` to `.env` at the project root (same folder as `package.json`), then replace the placeholder values with your actual Firebase credentials:

```env
EXPO_PUBLIC_FIREBASE_API_KEY=YOUR_API_KEY
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=YOUR_PROJECT.appspot.com
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=YOUR_SENDER_ID
EXPO_PUBLIC_FIREBASE_APP_ID=YOUR_APP_ID
EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID=YOUR_MEASUREMENT_ID
# Optional EmailJS configuration
EXPO_PUBLIC_EMAILJS_SERVICE_ID=YOUR_SERVICE_ID
EXPO_PUBLIC_EMAILJS_TEMPLATE_ID=YOUR_TEMPLATE_ID
EXPO_PUBLIC_EMAILJS_PUBLIC_KEY=YOUR_PUBLIC_KEY
```

The `config/firebase.ts` file automatically reads these variables – you do **not** need to edit that file.

### 3. Deploy Firestore rules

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

## Billing Models & Financial Integrity

The app implements the following authoritative business rules:

- **Per Class (`perClass`)**:
  - Linear model: `earnings = payableSessions × ratePerClass`.
  - Payable sessions include both `taught` and `studentCancelled` sessions.
  - No monthly cap.
- **Flat Monthly (`flatMonthly`)**:
  - Fixed retainer model: `earnings = min(monthlyRate, pro-rata payable amount)`.
  - Pro-rata is based on expected sessions (`daysPerWeek × 4` or `daysPerMonth`).
  - Extra classes taught do not increase earnings beyond the agreed monthly retainer.
- **Group Tuition**:
  - Batch-level billing: When a group session is marked `taught`, all active group members are billable.
  - Member fee = `max(0, groupRate - memberDiscount)`.
  - Individual roster attendance (`present`/`absent`) is an attendance record only and does not deduct group tuition.
- **Attendance Billability & Status Colors**:
  - `taught` (`#4CC38A` sage emerald): Billable (No makeup due)
  - `studentCancelled` (`#49B5B8` slate teal): Billable (No makeup due)
  - `teacherCancelled` (`#E55D5B` soft vermilion): Not billable (Increases makeup due)
  - `mutualSkipped` (`#D89F45` warm ochre): Not billable (No makeup due)
- **Immutable Payment Snapshots**:
  - Recording a payment stores a frozen financial snapshot (`amountDue`, `amountPaid`, `rateSnapshot`, `rateTypeSnapshot`, `discountSnapshot`, `groupId`).
  - Historical reports use the stored snapshot to guarantee that changing a student's current rate never alters past payment records.

## Architecture

```mermaid
flowchart TB
    subgraph UI["Presentation Layer (Expo Router & Shared Primitives)"]
        Screens["Teacher Screens (Dashboard, Students, Detail, Payments, Reports)"]
        Portal["Viewer Portal & Objections (Read-Only RBAC)"]
        PDF["PDF Export (utils/report.ts)"]
    end

    subgraph State["Composition & Domain Hooks"]
        Ctx["TuitionContext (Composition Root)"]
        Hooks["hooks/tuition/* (DataSync, Students, Groups, Attendance, Payments, Sharing)"]
        ObjCtx["ObjectionsContext & ViewerContext"]
    end

    subgraph Core["Pure Logic & Offline Sync"]
        Domain["utils/* (earnings, ledger, tuitionDomain, date, objections, quickLog)"]
        Queue["sync/queueCore.ts (Coalescing, FIFO, Backoff, Overlays)"]
        QueueHook["sync/useOfflineMutationQueue.ts (Single-Flight Flush)"]
        QuickProxy["workers/quick-log (Cloudflare Worker + Gemini)"]
    end

    subgraph Data["Persistence & Backend"]
        Repo["repositories/tuitionRepository.ts"]
        Local["repositories/localStorage.ts & sync/queueStorage.ts"]
        AS["AsyncStorage (Offline Cache & Queue)"]
        FB["Firebase Auth & Cloud Firestore (firestore.rules)"]
    end

    Screens --> Ctx
    Screens --> PDF
    Screens --> QuickProxy
    QuickProxy --> Domain
    Portal --> ObjCtx
    Ctx --> Hooks
    Hooks --> Domain
    Hooks --> QueueHook
    Hooks --> Repo
    Hooks --> Local
    ObjCtx --> Domain
    ObjCtx --> FB
    QueueHook --> Queue
    QueueHook --> Local
    QueueHook --> FB
    Repo --> FB
    Local --> AS
```

## Testing & CI

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm test            # Run Vitest unit tests (earnings, ledger, date, tuitionDomain, syncQueue, quickLog, backup, groupSheets, viewerSummary)
npm run test:watch  # Watch mode during development
npm run test:rules  # Run Firestore security rules tests against the local emulator
```

> `npm run test:rules` runs `tests/rules/firestore.rules.test.ts` with `vitest.rules.config.mts` via `firebase emulators:exec --only firestore --project demo-tuition-tracker`. It requires **Java 17+** and the **Firebase CLI** (`firebase-tools`). Unit tests (`npm test`) explicitly exclude `tests/rules/**` so they stay fast without Java.

GitHub Actions (`.github/workflows/ci.yml`) runs two jobs on every push and pull request:
- `verify`: `npm run typecheck`, `npm test`, and an Android production bundle export (`npx expo export --platform android`).
- `rules-test`: installs Temurin Java 17 and runs `tests/rules/firestore.rules.test.ts` against the real Firestore Emulator using `firebase-tools@14.25.0`.

## Engineering Decisions & Trade-offs

- **Immutable Payment Snapshots**: Recording a payment stores frozen `amountDue`, `amountPaid`, `rateSnapshot`, `rateTypeSnapshot`, and `discountSnapshot` values so updating a student's fee never mutates historical statements.
- **Timezone-Safe Date/Time Keys**: Dates (`YYYY-MM-DD`) and class times (`HH:mm`) are stored as local calendar strings rather than UTC `Date`/ISO timestamps to avoid off-by-one-day shifts ahead of UTC.
- **Single Ledger Source of Truth**: `utils/ledger.ts` centralizes monthly `collected`/`pending` rollups across individual and group records so Dashboard, Students, and Payments never drift.
- **Scoped Cache PDF Sharing (Expo Go Compatibility)**: `utils/report.ts` requests `base64: true` from `expo-print` and writes the PDF to `expo-file-system`'s `Paths.cache` so `expo-sharing` always receives a readable URI with a clean filename across both Expo Go and standalone builds.
- **Firestore Query Limit Safety**: Group viewer payment listeners chunk `studentId` arrays via `chunkArray(..., 30)` to stay under Firestore's 30-item `in` query limit.
- **Real Firestore Emulator Security Testing**: Security rules are verified with `@firebase/rules-unit-testing` against the actual Firestore Emulator (`firestore.rules`) rather than a hand-written mock simulator. Moving to the emulator immediately caught status-value drift where `teacherCancelled`, `mutualSkipped`, and group `studentCancelled` writes were rejected by outdated rule whitelists, and also verifies Firestore's query-authorization constraints (`rules are not filters`).
- **Layered Repository & Domain Hook Architecture**: `TuitionContext.tsx` (~1,200 lines originally) is split into pure domain helpers (`utils/tuitionDomain.ts`), typed data access repositories (`repositories/localStorage.ts`, `repositories/tuitionRepository.ts`), and focused React hooks (`hooks/tuition/`). `TuitionContext.tsx` now serves as a thin composition root keeping the `useTuition()` contract stable while isolating business logic for unit testing.
- **Chunked Group Viewer Objections Queries**: `ObjectionsContext.tsx` extracts deduplicated student IDs across both single-student and group grants (`getGrantStudentIds`) and chunks `studentId in [...]` queries to 30 items via `chunkArray`, fixing group-viewer objection visibility while staying aligned with Firestore rules and query limits.
- **Deterministic Offline Mutation Queue (No NetInfo Native Dependency)**: High-frequency attendance, group roster, and payment writes flow through `sync/queueCore.ts` using deterministic document IDs (`${studentId}_${date}`, `${groupId}_${date}`, `${studentId}_${month}`), per-entity coalescing, capped exponential backoff (2s–60s), permanent-vs-transient error classification, single-flight serialized flushing, and optimistic read overlays over Firestore snapshots. Triggering retries via Firestore write outcomes + backoff timers + `AppState` foreground resume avoids requiring a native `NetInfo` module so Expo Go and standalone builds behave identically. Viewer-grant sharing and group creation intentionally remain online-only atomic transactions so tutors are never misled into thinking access was granted while offline.
- **Probabilistic AI Parser + Deterministic Execution Boundary (`Quick Log`)**: Natural-language parsing lives behind a free-tier Cloudflare Worker proxy (`workers/quick-log`) so `GEMINI_API_KEY` never ships in the Expo bundle. The Worker verifies Firebase RS256 ID tokens via Google's public JWKS, enforces per-user rate limits, and requests strict JSON via Gemini `responseSchema` (`gemini-3.5-flash-lite`, `temperature: 0`). Only minimal non-PII roster metadata (`id`, `name`, `subject`, `type`) is sent — never emails, phone numbers, rates, or payment history. Every returned action is re-validated deterministically on-device (`utils/quickLog.ts`), previewed in a checkbox confirmation sheet, and committed exclusively through the existing offline mutation queue (`markPaid`/`markPending` scoped to individual students in v1 to avoid cross-group name collisions). Verified **15/15** on the live evaluation suite (`workers/quick-log/eval.mjs`) covering English, Banglish, Bengali, ambiguity, and prompt-injection cases.

## Build Troubleshooting

If you encounter Gradle build failures due to a missing Android SDK, ensure that a `local.properties` file exists in the `android/` directory with the correct SDK path:

```properties
sdk.dir=C:\\Users\\user\\AppData\\Local\\Android\\Sdk
```

After adding this file, run the following commands to regenerate native projects and build the app:

```bash
npx expo prebuild --clean
./gradlew clean assembleDebug
```

These steps should resolve the `SDK location not found` error.

## License

Private project.
