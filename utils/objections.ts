import { ObjectionTarget, ViewerGrant } from '../types';
import { STATUS_META } from './attendance';

export function getGrantStudentIds(
  grant: Pick<ViewerGrant, 'studentId' | 'studentIds'>
): string[] {
  const rawIds = [
    ...(grant.studentIds ?? []),
    ...(grant.studentId ? [grant.studentId] : []),
  ];
  return Array.from(
    new Set(rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
  );
}

export function formatObjectionTarget(target: ObjectionTarget): string {
  if (target.type === 'attendance') {
    const date = target.date
      ? new Date(`${target.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : 'Attendance date';
    const status = target.statusAtReport && target.statusAtReport in STATUS_META
      ? `marked ${STATUS_META[target.statusAtReport as keyof typeof STATUS_META].label}`
      : 'no attendance recorded';
    return `${date} - ${status}`;
  }

  const [year, month] = (target.month ?? '').split('-').map(Number);
  const label = year && month
    ? new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : 'Payment month';
  return `${label} - ${target.statusAtReport === 'paid' ? 'marked Paid' : 'marked Due'}`;
}