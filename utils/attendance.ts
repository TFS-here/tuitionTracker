import { Colors } from '../constants/theme';
import { AttendanceStatus } from '../types';

export const STATUS_CYCLE_ORDER: AttendanceStatus[] = ['taught', 'skipped', 'cancelled'];

export function getNextStatus(current: AttendanceStatus | null | undefined): AttendanceStatus {
  const index = current ? STATUS_CYCLE_ORDER.indexOf(current) : -1;
  return STATUS_CYCLE_ORDER[(index + 1) % STATUS_CYCLE_ORDER.length];
}

export const STATUS_META: Record<AttendanceStatus, { label: string; color: string; dim: string }> = {
  taught: { label: 'Taught', color: Colors.success, dim: Colors.successDim },
  skipped: { label: 'Skipped', color: Colors.warning, dim: Colors.warningDim },
  cancelled: { label: 'Cancelled', color: Colors.danger, dim: Colors.dangerDim },
};
