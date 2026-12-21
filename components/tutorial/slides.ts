export type TutorialVisualKind =
  | 'teacherLedger'
  | 'teacherAttendance'
  | 'teacherGroups'
  | 'teacherShare'
  | 'studentPass'
  | 'studentSections'
  | 'studentObjection';

export interface TutorialSlide {
  id: string;
  eyebrow: string;
  visual: TutorialVisualKind;
  title: string;
  body: string;
}

export const TEACHER_SLIDES: TutorialSlide[] = [
  {
    id: 'teacher-welcome',
    eyebrow: 'Desk register',
    visual: 'teacherLedger',
    title: 'Your whole tuition desk, quiet and clear.',
    body: 'Track individual students, batches, classes, and monthly dues in one calm register—even when you are offline.',
  },
  {
    id: 'teacher-attendance',
    eyebrow: 'Try it now',
    visual: 'teacherAttendance',
    title: 'One tap tracks billing and makeups.',
    body: 'Tap any day above to cycle taught, cancelled, and skipped classes—billable totals update immediately.',
  },
  {
    id: 'teacher-groups',
    eyebrow: 'Group batches',
    visual: 'teacherGroups',
    title: 'Handle whole batches in seconds.',
    body: 'Open full Attendance and Payment sheets for any group, track discounts, and export clean PDF statements.',
  },
  {
    id: 'teacher-share',
    eyebrow: 'Parent portal',
    visual: 'teacherShare',
    title: 'Share safely, read-only.',
    body: 'Choose exactly which sections parents can see. If a date or payment looks off, settle it in one thread.',
  },
];

export const STUDENT_SLIDES: TutorialSlide[] = [
  {
    id: 'student-pass',
    eyebrow: 'Read-only access',
    visual: 'studentPass',
    title: 'Your tuition record, always clear.',
    body: 'Everything your teacher shares appears here for your verified email—no clutter, no accidental edits.',
  },
  {
    id: 'student-sections',
    eyebrow: 'Shared sections',
    visual: 'studentSections',
    title: 'Attendance, dues, and PDFs in one place.',
    body: 'See only the sections your teacher enabled for you, and download clean monthly statements anytime.',
  },
  {
    id: 'student-objections',
    eyebrow: 'Direct feedback',
    visual: 'studentObjection',
    title: 'Spot something off? Flag it in place.',
    body: 'Raise a note on any class date or payment month and hear back from your teacher in the same thread.',
  },
];
