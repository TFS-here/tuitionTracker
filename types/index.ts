export type AttendanceStatus = 'taught' | 'studentCancelled' | 'teacherCancelled' | 'mutualSkipped';

// Both structures are paid monthly. The stored names are retained for
// compatibility with existing records:
// flatMonthly: a fixed number of class days each week.
// perClass:    a fixed number of class days for the whole month.
export type RateType = 'flatMonthly' | 'perClass';

export interface Student {
  id: string;
  name: string;
  subject: string;
  rateType: RateType;
  rate: number; // agreed monthly fee for either payment structure
  // Firestore rejects `undefined` field values, so exactly one of these is
  // always a real number and the other is always explicitly null — never
  // just "missing" the way a plain optional field would suggest.
  daysPerWeek: number | null; // set when rateType === 'flatMonthly'
  daysPerMonth: number | null; // set when rateType === 'perClass'
  // Which weekdays this student actually has class (0 = Sunday ... 6 =
  // Saturday). Deliberately separate from daysPerWeek/daysPerMonth above —
  // those are payment-reference counts, this is the real recurring
  // schedule used for the "today's classes" dashboard card. They aren't
  // required to match (billing cadence and actual meeting days often don't
  // line up exactly in practice), and this can be empty for students added
  // before this existed.
  scheduleDays: number[];
  // Optional class start time per weekday, as 'HH:mm' in 24-hour form. Keys
  // are weekday indices stringified ('0'–'6') because Firestore map keys are
  // always strings. Sparse on purpose: a day can be in scheduleDays with no
  // time here, which is the state every student added before this existed is
  // in. Only ever holds keys that are also in scheduleDays.
  scheduleTimes: Record<string, string>;
  isActive: boolean;
  color: string; // accent hex used for avatars + calendar dots
  createdAt: string; // ISO timestamp
  // Email this student's record is shared with, lowercased. Convenience copy
  // for the tutor UI only — the grant doc under viewerGrants is what the
  // security rules actually enforce, so never treat this as authoritative.
  viewerEmail: string | null;
}

// A group is one subject, schedule, and standard monthly fee with private
// GroupStudent members. Members can receive individual discounts and keep
// individual payment records, while attendance is recorded once per group.
export interface StudentGroup {
  id: string;
  name: string;
  subject: string;
  rateType: RateType;
  rate: number;
  daysPerWeek: number | null;
  daysPerMonth: number | null;
  // IDs in the groupStudents collection. Older records may still reference
  // global students and are supported as a read-only compatibility path.
  memberIds: string[];
  scheduleDays: number[];
  scheduleTimes: Record<string, string>;
  isActive: boolean;
  color: string;
  createdAt: string;
  viewerEmail: string | null;
}

export interface GroupStudent {
  id: string;
  groupId: string;
  name: string;
  discount: number;
  isActive: boolean;
  color: string;
  createdAt: string;
  viewerEmail: string | null;
  // Present only on groups created by the previous implementation.
  subject?: string;
  rateType?: RateType;
  rate?: number;
  daysPerWeek?: number | null;
  daysPerMonth?: number | null;
  scheduleDays?: number[];
  scheduleTimes?: Record<string, string>;
}

export type MemberAttendanceStatus = 'present' | 'absent';

export interface GroupAttendanceRecord {
  id: string;
  groupId: string;
  date: string;
  status: AttendanceStatus;
  // Optional roster. Missing keys mean attendance was not taken for that
  // member and never affect whether the group class counts for billing.
  memberAttendance: Record<string, MemberAttendanceStatus>;
}

// Which parts of a student's record the granted viewer may see. The Firestore
// rules read these flags directly, so turning one off revokes access at the
// database level, not just in the UI.
export interface GrantSections {
  attendance: boolean;
  payments: boolean;
  reports: boolean;
}

// Lives at viewerGrants/{emailLower}/tutors/{tutorUid}. Doubles as the
// permission record the rules consult and the index a signed-in viewer reads
// to discover which tutors have shared a record with them.
export interface ViewerGrant {
  tutorUid: string;
  tutorName: string; // denormalised so the viewer screen has a label to show
  // Legacy single-student grants use studentId. Group grants use groupId and
  // studentIds. Nullable fields keep both grant shapes explicit in Firestore.
  studentId: string | null;
  studentName: string;
  groupId?: string | null;
  groupName?: string | null;
  studentIds?: string[];
  sections: GrantSections;
  createdAt: string; // ISO timestamp
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  date: string; // 'YYYY-MM-DD' — see utils/date.ts for why we use plain strings
  status: AttendanceStatus;
}

// Existence = paid. There's no separate "pending" record — pending is just
// the absence of a paid record for that student+month, for any student who
// has some computed earnings that month. id is always `${studentId}_${month}`,
// so marking paid/pending is a single doc write/delete, never a query.
// Immutable financial snapshot fields ensure historical reports preserve the
// exact fee, rate, and amount charged even if student rates are modified later.
export interface PaymentRecord {
  id: string;
  studentId: string;
  month: string; // 'YYYY-MM'
  paidAt: string; // ISO timestamp
  amountDue?: number;
  amountPaid?: number;
  rateSnapshot?: number;
  rateTypeSnapshot?: RateType;
  discountSnapshot?: number;
  groupId?: string | null;
}

export type ObjectionStatus = 'open' | 'resolved' | 'dismissed';
export type ObjectionTargetType = 'attendance' | 'payment';
export type ObjectionAuthorRole = 'viewer' | 'tutor';

export interface ObjectionTarget {
  type: ObjectionTargetType;
  date: string | null; // 'YYYY-MM-DD' for attendance objections
  month: string | null; // 'YYYY-MM' for payment objections
  statusAtReport: AttendanceStatus | 'paid' | 'due' | null;
}

export interface Objection {
  id: string;
  tutorUid: string;
  viewerEmail: string;
  studentId: string;
  studentName: string;
  target: ObjectionTarget;
  status: ObjectionStatus;
  createdAt: string;
  lastMessageAt: string;
  lastMessageBy: ObjectionAuthorRole;
  unreadForTutor: boolean;
  unreadForViewer: boolean;
}

export interface ObjectionMessage {
  id: string;
  authorRole: ObjectionAuthorRole;
  body: string;
  createdAt: string;
}
