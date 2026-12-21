import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Colors, Fonts, Radius, Spacing } from '../../constants/theme';

function withOpacity(hexColor: string, opacity: number): string {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return Colors.primarySurface;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

interface BadgeProps {
  label: string;
  color?: string;
  backgroundColor?: string;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function Badge({
  label,
  color = Colors.textSecondary,
  backgroundColor,
  dot = false,
  style,
}: BadgeProps) {
  const resolvedBg = backgroundColor ?? (color.startsWith('#') ? withOpacity(color, 0.15) : Colors.surfaceElevated);

  return (
    <View style={[styles.badge, { backgroundColor: resolvedBg }, style]}>
      {dot ? <View style={[styles.inlineDot, { backgroundColor: color }]} /> : null}
      <Text style={[styles.text, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function StatusDot({
  color,
  size = 8,
  style,
}: {
  color: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
  },
  inlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
});
