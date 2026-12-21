import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Colors, Radius } from '../../constants/theme';

export interface SplitBarSegment {
  value: number;
  color: string;
}

interface SplitBarProps {
  segments: SplitBarSegment[];
  height?: number;
  trackColor?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Thin proportional stacked bar for Collected vs Pending or 4-state Attendance mixes.
 */
export default function SplitBar({
  segments,
  height = 6,
  trackColor = Colors.surfaceSunken,
  style,
}: SplitBarProps) {
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0);

  return (
    <View style={[styles.track, { height, backgroundColor: trackColor }, style]}>
      {total > 0
        ? segments
            .filter((seg) => seg.value > 0)
            .map((seg, index) => (
              <View
                key={`${seg.color}-${index}`}
                style={{
                  flex: seg.value / total,
                  height: '100%',
                  backgroundColor: seg.color,
                }}
              />
            ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    flexDirection: 'row',
    borderRadius: Radius.full,
    overflow: 'hidden',
    gap: 2,
  },
});
