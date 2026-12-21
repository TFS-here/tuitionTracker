import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  Student,
  StudentGroup,
} from '../types';
import { formatMoney, formatRate, formatWeeklySchedule } from './format';
import {
  computeGroupMemberEarningsForMonth,
  computeStudentEarningsForMonth,
  computeStudentEarningsForYear,
  computeStudentEarningsLifetime,
  listActiveGroupMonthKeys,
  listActiveMonthKeys,
} from './earnings';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatAmount(amount: number, currencySymbol: string): string {
  return escapeHtml(formatMoney(amount, currencySymbol));
}

type ReportAttendanceRecord = Pick<AttendanceRecord, 'date' | 'status'>;

function countStatuses(records: ReportAttendanceRecord[]) {
  return records.reduce(
    (counts, record) => {
      counts[record.status] += 1;
      return counts;
    },
    { taught: 0, studentCancelled: 0, teacherCancelled: 0, mutualSkipped: 0 }
  );
}

function reportStyles(): string {
  return `
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #1F1B16;
      margin: 0;
      background: #FFFFFF;
      font-size: 13px;
      line-height: 1.45;
      font-variant-numeric: tabular-nums;
    }
    .page { max-width: 760px; margin: 0 auto; padding: 40px 36px; }
    .letterhead {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 20px;
      margin-bottom: 24px;
      border-bottom: 1px solid #E5DFD3;
    }
    .brand { font-size: 12px; font-weight: 600; color: #7B7266; margin: 0 0 8px; }
    .entity-name { font-family: Georgia, 'Times New Roman', serif; font-size: 26px; font-weight: 600; color: #1F1B16; margin: 0 0 4px; letter-spacing: -0.02em; }
    .entity-meta { font-size: 13px; color: #5E554A; margin: 0; }
    .entity-schedule { font-size: 12px; color: #7B7266; margin: 3px 0 0; }
    .report-meta { text-align: right; flex-shrink: 0; }
    .report-title { font-size: 15px; font-weight: 600; color: #1F1B16; margin: 0; }
    .report-sub { font-size: 12px; color: #7B7266; margin: 3px 0 0; }
    .stats-row { display: flex; gap: 10px; margin-bottom: 24px; }
    .stat-card {
      flex: 1;
      border: 1px solid #E5DFD3;
      border-radius: 8px;
      padding: 14px 12px;
      background: #FDFBF7;
    }
    .stat-label { font-size: 11px; font-weight: 500; color: #7B7266; margin-bottom: 4px; }
    .stat-value { font-size: 20px; font-weight: 600; color: #1F1B16; font-variant-numeric: tabular-nums; }
    .taught-text { color: #2B7E5C; }
    .sc-text { color: #1F8386; }
    .due-text { color: #C24341; }
    .skip-text { color: #B47B22; }
    .section { margin-bottom: 24px; }
    .section-title { font-size: 14px; font-weight: 600; color: #1F1B16; margin: 0 0 10px; }
    .meta-line { font-size: 12px; color: #7B7266; margin: -14px 0 20px; }
    .calendar-wrap { border: 1px solid #E5DFD3; border-radius: 8px; padding: 12px; background: #FDFBF7; }
    table.cal { width: 100%; border-collapse: separate; border-spacing: 4px; }
    table.cal th {
      padding: 6px 4px;
      text-align: center;
      font-size: 11px;
      font-weight: 500;
      color: #7B7266;
    }
    .day-cell {
      border: 1px solid #EFEAE0;
      border-radius: 6px;
      padding: 7px 4px 6px;
      min-width: 34px;
      text-align: center;
      background: #FFFFFF;
    }
    .day-today { border-color: #2C7A5C; }
    .day-num { font-size: 12px; font-weight: 500; color: #1F1B16; font-variant-numeric: tabular-nums; }
    .day-dot { width: 6px; height: 6px; border-radius: 50%; margin: 4px auto 0; }
    .table-wrap { border: 1px solid #E5DFD3; border-radius: 8px; overflow: hidden; }
    table.breakdown { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
    table.breakdown thead th {
      background: #2C7A5C;
      color: #FFFFFF;
      font-size: 11px;
      font-weight: 500;
      text-align: right;
      padding: 10px 12px;
    }
    table.breakdown th:first-child, table.breakdown td:first-child { text-align: left; }
    table.breakdown tbody td {
      text-align: right;
      padding: 10px 12px;
      color: #2D2720;
      border-bottom: 1px solid #EFEAE0;
    }
    table.breakdown tbody tr:nth-child(even) td { background: #F9F7F3; }
    table.breakdown tbody tr:last-child td { border-bottom: 0; }
    table.breakdown tbody tr.total td {
      background: #F3EFE7;
      font-weight: 600;
      color: #1F1B16;
      border-top: 1px solid #E5DFD3;
    }
    .paid { color: #2B7E5C; font-weight: 500; }
    .pending { color: #B47B22; font-weight: 500; }
    .empty { color: #7B7266; }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid #EFEAE0;
    }
    .legend-item { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #5E554A; }
    .legend-dot { width: 8px; height: 8px; border-radius: 50%; }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #7B7266;
      font-size: 11px;
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid #E5DFD3;
    }
  `;
}

function reportHeader(student: Student, period: string, currencySymbol: string): string {
  const schedule = formatWeeklySchedule(student);
  return `
    <div class="letterhead">
      <div>
        <p class="brand">Tuition Tracker</p>
        <h1 class="entity-name">${escapeHtml(student.name)}</h1>
        <p class="entity-meta">${escapeHtml(student.subject)} · ${escapeHtml(formatRate(student, currencySymbol))}</p>
        ${schedule ? `<p class="entity-schedule">${escapeHtml(schedule)}</p>` : ''}
      </div>
      <div class="report-meta">
        <p class="report-title">${escapeHtml(period)}</p>
        <p class="report-sub">Statement of attendance &amp; fees</p>
      </div>
    </div>`;
}

function statsRow(
  taught: number,
  studentCancelled: number,
  makeupDue: number,
  earned: number,
  currencySymbol: string
): string {
  return `
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Taught</div><div class="stat-value taught-text">${taught}</div></div>
      <div class="stat-card"><div class="stat-label">Student cancel</div><div class="stat-value sc-text">${studentCancelled}</div></div>
      <div class="stat-card"><div class="stat-label">Makeup due</div><div class="stat-value due-text">${makeupDue}</div></div>
      <div class="stat-card"><div class="stat-label">Earned</div><div class="stat-value">${formatAmount(earned, currencySymbol)}</div></div>
    </div>`;
}

function reportFooter(): string {
  const generatedAt = new Date().toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return `<div class="footer"><span>Tuition Tracker</span><span>Generated ${escapeHtml(generatedAt)}</span></div>`;
}

function reportDocument(student: Student, period: string, currencySymbol: string, body: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Tuition Report - ${escapeHtml(student.name)}</title><style>${reportStyles()}</style></head><body><div class="page">${reportHeader(student, period, currencySymbol)}${body}${reportFooter()}</div></body></html>`;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'tuition-report';
}

async function shareReport(html: string, dialogTitle: string, fileName?: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      await Print.printAsync({ html });
      return;
    }

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      await Print.printAsync({ html });
      return;
    }

    // PrintModule writes PDFs to the outer app cacheDir/Print/<uuid>.pdf, which
    // Expo Go's scoped FilePermissionService rejects in ExpoSharing.shareAsync.
    // Requesting base64 and writing it into Paths.cache guarantees a readable URI
    // (and a clean filename) in both Expo Go and standalone builds.
    const result = await Print.printToFileAsync({ html, base64: true });
    let shareUri = result?.uri;

    if (result?.base64) {
      const target = new File(Paths.cache, `${sanitizeFileName(fileName ?? dialogTitle)}.pdf`);
      target.create({ intermediates: true, overwrite: true });
      await target.write(result.base64, { encoding: 'base64' });
      shareUri = target.uri;
    }

    if (!shareUri) {
      throw new Error('Could not create the PDF file.');
    }

    await Sharing.shareAsync(shareUri, {
      mimeType: 'application/pdf',
      dialogTitle,
      UTI: 'com.adobe.pdf',
    });
  } catch (error) {
    console.error('Error generating or sharing PDF:', error);
    throw error;
  }
}

function statusLegend(): string {
  return `
    <div class="legend">
      <div class="legend-item"><div class="legend-dot" style="background:#4CC38A;"></div>Taught</div>
      <div class="legend-item"><div class="legend-dot" style="background:#49B5B8;"></div>Student cancel</div>
      <div class="legend-item"><div class="legend-dot" style="background:#E55D5B;"></div>Teacher cancel</div>
      <div class="legend-item"><div class="legend-dot" style="background:#D89F45;"></div>Mutual skip</div>
    </div>`;
}

function buildCalendar(year: number, month: number, records: ReportAttendanceRecord[]): string {
  const statusMap: Record<string, string> = {};
  records.forEach((record) => {
    statusMap[record.date] = record.status;
  });

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayHeaderCells = dayNames.map((day) => `<th>${day}</th>`).join('');

  let rows = '';
  let cells = '';
  const today = new Date();

  for (let index = 0; index < firstDayOfWeek; index += 1) {
    cells += '<td></td>';
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const status = statusMap[dateKey];
    const dotColor =
      status === 'taught'
        ? '#4CC38A'
        : status === 'studentCancelled'
          ? '#49B5B8'
          : status === 'teacherCancelled'
            ? '#E55D5B'
            : status === 'mutualSkipped'
              ? '#D89F45'
              : null;

    const isToday =
      today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
    const dot = dotColor
      ? `<div class="day-dot" style="background:${dotColor};"></div>`
      : '<div class="day-dot" style="background:transparent;"></div>';

    cells += `<td><div class="day-cell${isToday ? ' day-today' : ''}"><div class="day-num">${day}</div>${dot}</div></td>`;

    const weekday = (firstDayOfWeek + day - 1) % 7;
    if (weekday === 6 || day === daysInMonth) {
      if (day === daysInMonth) {
        for (let index = weekday + 1; index <= 6; index += 1) {
          cells += '<td></td>';
        }
      }
      rows += `<tr>${cells}</tr>`;
      cells = '';
    }
  }

  return `
    <div class="section">
      <h2 class="section-title">${MONTH_NAMES[month]} ${year}</h2>
      <div class="calendar-wrap">
        <table class="cal"><thead><tr>${dayHeaderCells}</tr></thead><tbody>${rows}</tbody></table>
        ${statusLegend()}
      </div>
    </div>`;
}

export async function generateAndShareMonthlyReport(
  student: Student,
  monthDate: Date,
  records: AttendanceRecord[],
  amountDue: number,
  currencySymbol: string
): Promise<void> {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthRecords = records.filter(
    (record) => record.studentId === student.id && record.date.startsWith(monthKey)
  );
  const counts = countStatuses(monthRecords);
  const monthName = `${MONTH_NAMES[month]} ${year}`;
  const body = `${statsRow(counts.taught, counts.studentCancelled, counts.teacherCancelled + counts.mutualSkipped, amountDue, currencySymbol)}${buildCalendar(year, month, monthRecords)}`;
  await shareReport(
    reportDocument(student, monthName, currencySymbol, body),
    `Share ${monthName} Report for ${student.name}`
  );
}

export async function generateAndShareYearlyReport(
  student: Student,
  year: number,
  records: AttendanceRecord[],
  payments: PaymentRecord[],
  currencySymbol: string
): Promise<void> {
  const studentRecords = records.filter(
    (record) => record.studentId === student.id && record.date.startsWith(`${year}-`)
  );
  const totals = countStatuses(studentRecords);
  const totalEarned = computeStudentEarningsForYear(student, records, year, payments);
  const rows = MONTH_NAMES.map((monthName, month) => {
    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const monthRecords = studentRecords.filter((record) => record.date.startsWith(monthKey));
    const counts = countStatuses(monthRecords);
    const payment = payments.find((p) => p.studentId === student.id && p.month === monthKey);
    const earned =
      payment?.amountPaid !== undefined
        ? payment.amountPaid
        : computeStudentEarningsForMonth(student, records, year, month);
    const isLegacy = Boolean(payment && payment.amountPaid === undefined);
    const paid = Boolean(payment);
    const paymentLabel =
      earned === 0
        ? '<span class="empty">—</span>'
        : isLegacy
          ? '<span class="paid">Paid (Legacy)</span>'
          : paid
            ? '<span class="paid">Paid</span>'
            : '<span class="pending">Pending</span>';
    return `<tr><td>${monthName}</td><td>${counts.taught}</td><td>${counts.studentCancelled}</td><td>${counts.teacherCancelled + counts.mutualSkipped}</td><td>${formatAmount(earned, currencySymbol)}</td><td>${paymentLabel}</td></tr>`;
  }).join('');

  const body = `${statsRow(totals.taught, totals.studentCancelled, totals.teacherCancelled + totals.mutualSkipped, totalEarned, currencySymbol)}<div class="section"><h2 class="section-title">Monthly breakdown</h2><div class="table-wrap"><table class="breakdown"><thead><tr><th>Month</th><th>Taught</th><th>Student cancel</th><th>Makeup due</th><th>Earned</th><th>Payment</th></tr></thead><tbody>${rows}<tr class="total"><td>Total</td><td>${totals.taught}</td><td>${totals.studentCancelled}</td><td>${totals.teacherCancelled + totals.mutualSkipped}</td><td>${formatAmount(totalEarned, currencySymbol)}</td><td></td></tr></tbody></table></div></div>`;
  await shareReport(
    reportDocument(student, `${year} Yearly Report`, currencySymbol, body),
    `Share ${year} Report for ${student.name}`
  );
}

export async function generateAndShareLifetimeReport(
  student: Student,
  records: AttendanceRecord[],
  payments: PaymentRecord[],
  currencySymbol: string
): Promise<void> {
  const studentRecords = records
    .filter((record) => record.studentId === student.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const totals = countStatuses(studentRecords);
  const totalEarned = computeStudentEarningsLifetime(student, records, payments);
  const activeMonths = listActiveMonthKeys(records, student.id);
  const years = Array.from(
    new Set(studentRecords.map((record) => Number(record.date.slice(0, 4))))
  ).sort();

  const rows = years
    .map((year) => {
      const yearRecords = studentRecords.filter((record) => record.date.startsWith(`${year}-`));
      const counts = countStatuses(yearRecords);
      const earned = computeStudentEarningsForYear(student, records, year, payments);
      const yearMonths = activeMonths.filter((monthKey) => monthKey.startsWith(`${year}-`));
      const paidMonths = yearMonths.filter((monthKey) =>
        payments.some((payment) => payment.studentId === student.id && payment.month === monthKey)
      ).length;
      const paymentLabel =
        yearMonths.length === 0 ? '—' : `${paidMonths}/${yearMonths.length} paid`;
      return `<tr><td>${year}</td><td>${counts.taught}</td><td>${counts.studentCancelled}</td><td>${counts.teacherCancelled + counts.mutualSkipped}</td><td>${formatAmount(earned, currencySymbol)}</td><td>${paymentLabel}</td></tr>`;
    })
    .join('');

  const firstDate = studentRecords[0]?.date;
  const lastDate = studentRecords[studentRecords.length - 1]?.date;
  const span = firstDate && lastDate ? `${firstDate} to ${lastDate}` : 'No attendance recorded yet';

  const body = `${statsRow(totals.taught, totals.studentCancelled, totals.teacherCancelled + totals.mutualSkipped, totalEarned, currencySymbol)}<p class="meta-line">Attendance span: ${escapeHtml(span)}</p><div class="section"><h2 class="section-title">Yearly breakdown</h2><div class="table-wrap"><table class="breakdown"><thead><tr><th>Year</th><th>Taught</th><th>Student cancel</th><th>Makeup due</th><th>Earned</th><th>Payments</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="empty">No records yet</td></tr>'}<tr class="total"><td>Lifetime</td><td>${totals.taught}</td><td>${totals.studentCancelled}</td><td>${totals.teacherCancelled + totals.mutualSkipped}</td><td>${formatAmount(totalEarned, currencySymbol)}</td><td></td></tr></tbody></table></div></div>`;
  await shareReport(
    reportDocument(student, 'Lifetime Report', currencySymbol, body),
    `Share Lifetime Report for ${student.name}`
  );
}

function computeGroupEarningsForMonth(
  group: StudentGroup,
  members: GroupStudent[],
  records: GroupAttendanceRecord[],
  payments: PaymentRecord[],
  year: number,
  month: number
): number {
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  return members.reduce((sum, member) => {
    const payment = payments.find((p) => p.studentId === member.id && p.month === monthKey);
    if (payment?.amountPaid !== undefined) {
      return sum + payment.amountPaid;
    }
    return sum + computeGroupMemberEarningsForMonth(group, member, group.id, records, year, month);
  }, 0);
}

function groupPaymentSummary(
  group: StudentGroup,
  members: GroupStudent[],
  records: GroupAttendanceRecord[],
  payments: PaymentRecord[],
  monthKey: string
): { earned: number; paid: number; due: number } {
  const [year, month] = monthKey.split('-').map(Number);
  const dueMembers = members.filter(
    (member) =>
      computeGroupMemberEarningsForMonth(group, member, group.id, records, year, month - 1) > 0
  );
  const paid = dueMembers.filter((member) =>
    payments.some((payment) => payment.studentId === member.id && payment.month === monthKey)
  ).length;
  return {
    earned: computeGroupEarningsForMonth(group, members, records, payments, year, month - 1),
    paid,
    due: dueMembers.length,
  };
}

export async function generateAndShareGroupMonthlyReport(
  group: StudentGroup,
  members: GroupStudent[],
  monthDate: Date,
  records: GroupAttendanceRecord[],
  payments: PaymentRecord[],
  currencySymbol: string
): Promise<void> {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthRecords = records.filter(
    (record) => record.groupId === group.id && record.date.startsWith(monthKey)
  );
  const counts = countStatuses(monthRecords);
  const summary = groupPaymentSummary(group, members, records, payments, monthKey);
  const memberRows = members
    .map((member) => {
      const payment = payments.find((p) => p.studentId === member.id && p.month === monthKey);
      const earned =
        payment?.amountPaid !== undefined
          ? payment.amountPaid
          : computeGroupMemberEarningsForMonth(group, member, group.id, records, year, month);
      const paid = Boolean(payment);
      const isLegacy = Boolean(payment && payment.amountPaid === undefined);
      const paymentLabel =
        earned === 0
          ? '<span class="empty">—</span>'
          : isLegacy
            ? '<span class="paid">Paid (Legacy)</span>'
            : paid
              ? '<span class="paid">Paid</span>'
              : '<span class="pending">Pending</span>';
      return `<tr><td>${escapeHtml(member.name)}</td><td>${formatAmount(member.discount ?? 0, currencySymbol)}</td><td>${formatAmount(earned, currencySymbol)}</td><td>${paymentLabel}</td></tr>`;
    })
    .join('');

  const monthName = `${MONTH_NAMES[month]} ${year}`;
  const paymentText = summary.due
    ? `${summary.paid}/${summary.due} member payments received`
    : 'No member payments due';
  const body = `${statsRow(counts.taught, counts.studentCancelled, counts.teacherCancelled + counts.mutualSkipped, summary.earned, currencySymbol)}<p class="meta-line">${members.length} group members · ${escapeHtml(paymentText)}</p>${buildCalendar(year, month, monthRecords)}<div class="section"><h2 class="section-title">Member payments</h2><div class="table-wrap"><table class="breakdown"><thead><tr><th>Student</th><th>Discount</th><th>Earned</th><th>Payment</th></tr></thead><tbody>${memberRows || '<tr><td colspan="4" class="empty">No group members</td></tr>'}</tbody></table></div></div>`;
  await shareReport(
    reportDocument(group, `${monthName} Group Report`, currencySymbol, body),
    `Share ${monthName} Report for ${group.name}`
  );
}

export async function generateAndShareGroupMemberMonthlyReport(
  group: StudentGroup,
  member: GroupStudent,
  monthDate: Date,
  records: GroupAttendanceRecord[],
  paid: boolean,
  currencySymbol: string
): Promise<void> {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthRecords = records.filter(
    (record) => record.groupId === group.id && record.date.startsWith(monthKey)
  );
  const counts = countStatuses(monthRecords);
  const earned = computeGroupMemberEarningsForMonth(group, member, group.id, records, year, month);
  const reportStudent: Student = {
    id: member.id,
    name: member.name,
    subject: `${group.subject} · ${group.name}`,
    rateType: group.rateType,
    rate: group.rate,
    daysPerWeek: group.daysPerWeek,
    daysPerMonth: group.daysPerMonth,
    scheduleDays: group.scheduleDays,
    scheduleTimes: group.scheduleTimes,
    isActive: member.isActive,
    color: member.color,
    createdAt: member.createdAt,
    viewerEmail: member.viewerEmail,
  };
  const paymentLabel = earned === 0 ? 'No payment due' : paid ? 'Paid' : 'Pending';
  const paymentClass = earned === 0 ? 'empty' : paid ? 'paid' : 'pending';
  const monthName = `${MONTH_NAMES[month]} ${year}`;
  const body = `${statsRow(counts.taught, counts.studentCancelled, counts.teacherCancelled + counts.mutualSkipped, earned, currencySymbol)}<p class="meta-line">Group: ${escapeHtml(group.name)} · Member discount: ${formatAmount(member.discount ?? 0, currencySymbol)} · Payment: <span class="${paymentClass}">${paymentLabel}</span></p>${buildCalendar(year, month, monthRecords)}`;
  await shareReport(
    reportDocument(reportStudent, `${monthName} Group Student Report`, currencySymbol, body),
    `Share ${monthName} Report for ${member.name}`
  );
}

export async function generateAndShareGroupYearlyReport(
  group: StudentGroup,
  members: GroupStudent[],
  year: number,
  records: GroupAttendanceRecord[],
  payments: PaymentRecord[],
  currencySymbol: string
): Promise<void> {
  const groupRecords = records.filter(
    (record) => record.groupId === group.id && record.date.startsWith(`${year}-`)
  );
  const totals = countStatuses(groupRecords);
  const rows = MONTH_NAMES.map((monthName, month) => {
    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const counts = countStatuses(groupRecords.filter((record) => record.date.startsWith(monthKey)));
    const summary = groupPaymentSummary(group, members, records, payments, monthKey);
    const paymentLabel =
      summary.due === 0
        ? '<span class="empty">—</span>'
        : summary.paid === summary.due
          ? `<span class="paid">${summary.paid}/${summary.due} paid</span>`
          : `<span class="pending">${summary.paid}/${summary.due} paid</span>`;
    return `<tr><td>${monthName}</td><td>${counts.taught}</td><td>${counts.studentCancelled}</td><td>${counts.teacherCancelled + counts.mutualSkipped}</td><td>${formatAmount(summary.earned, currencySymbol)}</td><td>${paymentLabel}</td></tr>`;
  }).join('');

  const totalEarned = Array.from({ length: 12 }, (_, month) =>
    computeGroupEarningsForMonth(group, members, records, payments, year, month)
  ).reduce((sum, amount) => sum + amount, 0);

  const body = `${statsRow(totals.taught, totals.studentCancelled, totals.teacherCancelled + totals.mutualSkipped, totalEarned, currencySymbol)}<p class="meta-line">${members.length} group members · shared attendance</p><div class="section"><h2 class="section-title">Monthly breakdown</h2><div class="table-wrap"><table class="breakdown"><thead><tr><th>Month</th><th>Taught</th><th>Student cancel</th><th>Makeup due</th><th>Earned</th><th>Payments</th></tr></thead><tbody>${rows}<tr class="total"><td>Total</td><td>${totals.taught}</td><td>${totals.studentCancelled}</td><td>${totals.teacherCancelled + totals.mutualSkipped}</td><td>${formatAmount(totalEarned, currencySymbol)}</td><td></td></tr></tbody></table></div></div>`;
  await shareReport(
    reportDocument(group, `${year} Group Report`, currencySymbol, body),
    `Share ${year} Report for ${group.name}`
  );
}

export async function generateAndShareGroupLifetimeReport(
  group: StudentGroup,
  members: GroupStudent[],
  records: GroupAttendanceRecord[],
  payments: PaymentRecord[],
  currencySymbol: string
): Promise<void> {
  const groupRecords = records
    .filter((record) => record.groupId === group.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const totals = countStatuses(groupRecords);
  const activeMonths = listActiveGroupMonthKeys(records, group.id);
  const years = Array.from(
    new Set(groupRecords.map((record) => Number(record.date.slice(0, 4))))
  ).sort();
  let lifetimeEarned = 0;
  const rows = years
    .map((year) => {
      const yearRecords = groupRecords.filter((record) => record.date.startsWith(`${year}-`));
      const counts = countStatuses(yearRecords);
      const yearMonths = activeMonths.filter((monthKey) => monthKey.startsWith(`${year}-`));
      const summaries = yearMonths.map((monthKey) =>
        groupPaymentSummary(group, members, records, payments, monthKey)
      );
      const earned = summaries.reduce((sum, summary) => sum + summary.earned, 0);
      const paid = summaries.reduce((sum, summary) => sum + summary.paid, 0);
      const due = summaries.reduce((sum, summary) => sum + summary.due, 0);
      lifetimeEarned += earned;
      return `<tr><td>${year}</td><td>${counts.taught}</td><td>${counts.studentCancelled}</td><td>${counts.teacherCancelled + counts.mutualSkipped}</td><td>${formatAmount(earned, currencySymbol)}</td><td>${due ? `${paid}/${due} paid` : '—'}</td></tr>`;
    })
    .join('');

  const firstDate = groupRecords[0]?.date;
  const lastDate = groupRecords[groupRecords.length - 1]?.date;
  const span = firstDate && lastDate ? `${firstDate} to ${lastDate}` : 'No attendance recorded yet';
  const body = `${statsRow(totals.taught, totals.studentCancelled, totals.teacherCancelled + totals.mutualSkipped, lifetimeEarned, currencySymbol)}<p class="meta-line">Attendance span: ${escapeHtml(span)} · ${members.length} group members</p><div class="section"><h2 class="section-title">Yearly breakdown</h2><div class="table-wrap"><table class="breakdown"><thead><tr><th>Year</th><th>Taught</th><th>Student cancel</th><th>Makeup due</th><th>Earned</th><th>Payments</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="empty">No records yet</td></tr>'}<tr class="total"><td>Lifetime</td><td>${totals.taught}</td><td>${totals.studentCancelled}</td><td>${totals.teacherCancelled + totals.mutualSkipped}</td><td>${formatAmount(lifetimeEarned, currencySymbol)}</td><td></td></tr></tbody></table></div></div>`;
  await shareReport(
    reportDocument(group, 'Lifetime Group Report', currencySymbol, body),
    `Share Lifetime Report for ${group.name}`
  );
}
