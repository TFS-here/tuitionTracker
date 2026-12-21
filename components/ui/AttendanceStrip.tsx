import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { AttendanceStatus } from '../../types';
import { STATUS_META } from '../../utils/attendance';
import { Colors } from '../../constants/theme';

interface AttendanceStripProps {
  /** Recent attendance statuses in chronological order (oldest -> newest). */
  statuses: AttendanceStatus[];
  /** Number of slots rendered so sibling rows align in one neat register column. */
  slots?: number;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Signature teacher's register dot strip — shows recent class consistency at a glance.
 */
export default function AttendanceStrip({
  statuses,
  slots = 5,
  size = 6,
  style,
}: AttendanceStripProps) {
  const recent = statuses.slice(-slots);
  const padCount = Math.max(0, slots - recent.length);
  const padded: Array<AttendanceStatus | null> = [
    ...Array.from({ length: padCount }, () => null),
    ...recent,
  ];

  return (
    <View style={[styles.row, style]}>
      {padded.map((status, index) => (
        <View
          key={index}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: status ? STATUS_META[status].color : Colors.border,
            opacity: status ? 1 : 0.7,
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
