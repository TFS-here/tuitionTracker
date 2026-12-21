import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Colors, Elevation, Radius, Spacing } from '../../constants/theme';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  padded?: boolean;
  /** Optional 2px left accent bar for emphasis without tinted icon chips. */
  accentColor?: string;
  /** Subtle elevated surface (used for hero ledger cards or primary emphasis panels). */
  elevated?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export default function Card({
  children,
  style,
  contentStyle,
  padded = true,
  accentColor,
  elevated = false,
  onPress,
  accessibilityLabel,
}: CardProps) {
  const cardBody = (
    <View style={[styles.card, elevated && styles.cardElevated, style]}>
      {accentColor ? (
        <View pointerEvents="none" style={[styles.accentBar, { backgroundColor: accentColor }]} />
      ) : null}
      <View style={[padded && styles.padded, contentStyle]}>{children}</View>
    </View>
  );

  if (!onPress) return cardBody;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {cardBody}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopColor: Colors.highlightTop,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    ...Elevation.card,
  },
  cardElevated: {
    backgroundColor: Colors.surfaceElevated,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  padded: {
    padding: Spacing.lg,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
});
