import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Spacing } from '../../constants/theme';

interface ListRowProps {
  title: string;
  subtitle?: string;
  meta?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  /** Shows a subtle bottom hairline divider (for rows inside a grouped Card). */
  divider?: boolean;
  titleColor?: string;
  subtitleColor?: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export default function ListRow({
  title,
  subtitle,
  meta,
  leading,
  trailing,
  showChevron = false,
  divider = false,
  titleColor = Colors.textPrimary,
  subtitleColor = Colors.textSecondary,
  onPress,
  disabled = false,
  style,
  accessibilityLabel,
}: ListRowProps) {
  const content = (
    <View style={[styles.row, divider && styles.divider, disabled && styles.disabled, style]}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.textBlock}>
        <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: subtitleColor }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.trailingBlock}>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {trailing}
        {showChevron ? (
          <Ionicons name="chevron-forward" size={16} color={Colors.textTertiary} />
        ) : null}
      </View>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  disabled: {
    opacity: 0.55,
  },
  leading: {
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontFamily: Fonts.medium,
    fontSize: 15,
    lineHeight: 20,
  },
  subtitle: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  trailingBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexShrink: 0,
  },
  meta: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    backgroundColor: Colors.surfaceElevated,
  },
});
