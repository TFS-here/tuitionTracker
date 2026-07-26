import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Student, AttendanceRecord } from '../types';
import { formatRate } from './format';
import { computeStudentEarningsForMonth } from './earnings';

export async function generateAndShareMonthlyReport(
  student: Student,
  monthDate: Date,
  records: AttendanceRecord[],
  amountDue: number,
  currencySymbol: string
) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth(); // 0-indexed
  const monthName = monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const reportDate = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  // Build a map of date -> status for this month
  const monthKeyPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const statusMap: Record<string, string> = {};
  records
    .filter(r => r.studentId === student.id && r.date.startsWith(monthKeyPrefix))
    .forEach(r => { statusMap[r.date] = r.status; });

  const taught = Object.values(statusMap).filter(s => s === 'taught').length;
  const skipped = Object.values(statusMap).filter(s => s === 'skipped').length;
  const cancelled = Object.values(statusMap).filter(s => s === 'cancelled').length;

  // Build calendar grid
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Day of week the 1st falls on (0=Sun)
  const firstDayOfWeek = new Date(year, month, 1).getDay();

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const dayHeaderCells = dayNames.map(d =>
    `<th style="padding:10px 4px;text-align:center;font-size:12px;font-weight:600;color:#6B7280;letter-spacing:0.05em;">${d}</th>`
  ).join('');

  // Build calendar rows
  let calendarRows = '';
  let cells = '';

  // Leading empty cells
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells += `<td style="padding:6px;"></td>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const status = statusMap[dateKey];

    let bg = 'transparent';
    let textColor = '#374151';
    let dot = '';
    let borderStyle = '1px solid #E5E7EB';

    if (status === 'taught') {
      bg = '#ECFDF5';
      textColor = '#065F46';
      borderStyle = '1px solid #6EE7B7';
      dot = `<div style="width:6px;height:6px;border-radius:50%;background:#10B981;margin:2px auto 0;"></div>`;
    } else if (status === 'skipped') {
      bg = '#FFFBEB';
      textColor = '#92400E';
      borderStyle = '1px solid #FCD34D';
      dot = `<div style="width:6px;height:6px;border-radius:50%;background:#F59E0B;margin:2px auto 0;"></div>`;
    } else if (status === 'cancelled') {
      bg = '#FEF2F2';
      textColor = '#991B1B';
      borderStyle = '1px solid #FCA5A5';
      dot = `<div style="width:6px;height:6px;border-radius:50%;background:#EF4444;margin:2px auto 0;"></div>`;
    }

    // Highlight today
    const today = new Date();
    const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
    const todayRing = isToday ? 'box-shadow: 0 0 0 2px #3B82F6;' : '';

    cells += `
      <td style="padding:4px;text-align:center;vertical-align:top;">
        <div style="
          background:${bg};
          border:${borderStyle};
          border-radius:10px;
          padding:8px 4px 6px;
          min-width:36px;
          ${todayRing}
        ">
          <div style="font-size:14px;font-weight:${status ? '700' : '400'};color:${textColor};">${day}</div>
          ${dot}
        </div>
      </td>
    `;

    const currentDayOfWeek = (firstDayOfWeek + day - 1) % 7;
    if (currentDayOfWeek === 6 || day === daysInMonth) {
      // End of week or end of month, close the row
      if (day === daysInMonth && currentDayOfWeek !== 6) {
        // Fill trailing empty cells
        for (let i = currentDayOfWeek + 1; i <= 6; i++) {
          cells += `<td style="padding:6px;"></td>`;
        }
      }
      calendarRows += `<tr>${cells}</tr>`;
      cells = '';
    }
  }

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Tuition Report - ${student.name}</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
        * { box-sizing: border-box; }
        body {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          color: #1F2937;
          margin: 0;
          padding: 0;
          background: #F8FAFC;
        }
        .page {
          max-width: 680px;
          margin: 0 auto;
          padding: 40px 32px;
        }
        /* ── Header ── */
        .header-bar {
          background: linear-gradient(135deg, #4F46E5 0%, #7C3AED 50%, #A855F7 100%);
          border-radius: 20px;
          padding: 32px;
          margin-bottom: 24px;
          position: relative;
          overflow: hidden;
        }
        .header-bar::before {
          content: '';
          position: absolute;
          width: 200px; height: 200px;
          background: rgba(255,255,255,0.07);
          border-radius: 50%;
          top: -60px; right: -60px;
        }
        .header-bar::after {
          content: '';
          position: absolute;
          width: 120px; height: 120px;
          background: rgba(255,255,255,0.05);
          border-radius: 50%;
          bottom: -30px; left: 20px;
        }
        .header-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
        }
        .student-name {
          font-size: 30px;
          font-weight: 800;
          color: #fff;
          margin: 0 0 6px;
          letter-spacing: -0.5px;
        }
        .student-subject {
          font-size: 15px;
          color: rgba(255,255,255,0.75);
          margin: 0;
        }
        .report-badge {
          background: rgba(255,255,255,0.18);
          border: 1px solid rgba(255,255,255,0.25);
          border-radius: 12px;
          padding: 8px 14px;
          text-align: right;
        }
        .report-badge-month {
          font-size: 14px;
          font-weight: 700;
          color: #fff;
        }
        .report-badge-date {
          font-size: 11px;
          color: rgba(255,255,255,0.6);
          margin-top: 2px;
        }
        /* ── Stats Row ── */
        .stats-row {
          display: flex;
          gap: 12px;
          margin-bottom: 24px;
        }
        .stat-card {
          flex: 1;
          background: #fff;
          border-radius: 16px;
          padding: 20px 16px;
          text-align: center;
          border: 1px solid #E5E7EB;
          box-shadow: 0 1px 4px rgba(0,0,0,0.04);
        }
        .stat-label {
          font-size: 11px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.07em;
          color: #9CA3AF;
          margin-bottom: 8px;
        }
        .stat-value {
          font-size: 26px;
          font-weight: 800;
          color: #111827;
        }
        .stat-value.green { color: #059669; }
        .stat-value.amber { color: #D97706; }
        .stat-value.red   { color: #DC2626; }
        .stat-value.blue  { color: #2563EB; }
        /* ── Calendar ── */
        .section-title {
          font-size: 13px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #6B7280;
          margin: 0 0 12px;
        }
        .calendar-card {
          background: #fff;
          border-radius: 20px;
          padding: 24px;
          border: 1px solid #E5E7EB;
          box-shadow: 0 1px 4px rgba(0,0,0,0.04);
          margin-bottom: 24px;
        }
        .calendar-title {
          font-size: 18px;
          font-weight: 700;
          color: #111827;
          text-align: center;
          margin-bottom: 16px;
        }
        table.cal {
          width: 100%;
          border-collapse: separate;
          border-spacing: 4px;
        }
        /* ── Legend ── */
        .legend {
          display: flex;
          gap: 20px;
          justify-content: center;
          margin-bottom: 24px;
        }
        .legend-item {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: #6B7280;
          font-weight: 500;
        }
        .legend-dot {
          width: 10px; height: 10px;
          border-radius: 50%;
        }
        /* ── Footer ── */
        .footer {
          text-align: center;
          color: #D1D5DB;
          font-size: 12px;
          margin-top: 16px;
          padding-top: 16px;
          border-top: 1px solid #F3F4F6;
        }
      </style>
    </head>
    <body>
      <div class="page">

        <!-- Header -->
        <div class="header-bar">
          <div class="header-top">
            <div>
              <h1 class="student-name">${student.name}</h1>
              <p class="student-subject">${student.subject} · ${formatRate(student, currencySymbol)}</p>
            </div>
            <div class="report-badge">
              <div class="report-badge-month">${monthName}</div>
              <div class="report-badge-date">Generated ${reportDate}</div>
            </div>
          </div>
        </div>

        <!-- Stats -->
        <div class="stats-row">
          <div class="stat-card">
            <div class="stat-label">Taught</div>
            <div class="stat-value green">${taught}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Skipped</div>
            <div class="stat-value amber">${skipped}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Cancelled</div>
            <div class="stat-value red">${cancelled}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Amount Due</div>
            <div class="stat-value blue">${currencySymbol}${amountDue.toLocaleString()}</div>
          </div>
        </div>

        <!-- Calendar -->
        <div class="calendar-card">
          <div class="calendar-title">${monthName}</div>
          <table class="cal">
            <thead><tr>${dayHeaderCells}</tr></thead>
            <tbody>${calendarRows}</tbody>
          </table>
        </div>

        <!-- Legend -->
        <div class="legend">
          <div class="legend-item">
            <div class="legend-dot" style="background:#10B981;"></div> Taught
          </div>
          <div class="legend-item">
            <div class="legend-dot" style="background:#F59E0B;"></div> Skipped
          </div>
          <div class="legend-item">
            <div class="legend-dot" style="background:#EF4444;"></div> Cancelled
          </div>
          <div class="legend-item">
            <div class="legend-dot" style="background:#E5E7EB;"></div> No class
          </div>
        </div>

        <div class="footer">Generated by Tuition Tracker</div>
      </div>
    </body>
    </html>
  `;

  try {
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Share ${monthName} Report for ${student.name}`,
      UTI: 'com.adobe.pdf'
    });
  } catch (error) {
    console.error('Error generating or sharing PDF:', error);
    throw error;
  }
}
