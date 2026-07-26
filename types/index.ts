export type AttendanceStatus = 'taught' | 'skipped' | 'cancelled';

// flatMonthly: "Weekly X days" — a fixed fee once a month, regardless of the
//              exact session count that month.
// perClass:    "Monthly X days" — paid per completed class, summed up as
//              sessions happen. This is the model the app already used
//              before rate types existed.
export type RateType = 'flatMonthly' | 'perClass';

export interface Student {
  id: string;
  name: string;
  subject: string;
  rateType: RateType;
  rate: number; // flat amount/month when flatMonthly, amount/class when perClass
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
  isActive: boolean;
  color: string; // accent hex used for avatars + calendar dots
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
export interface PaymentRecord {
  id: string;
  studentId: string;
  month: string; // 'YYYY-MM'
  paidAt: string; // ISO timestamp
}
