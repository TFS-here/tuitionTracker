import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radius, resolveAvatarColor } from '../../constants/theme';

interface AvatarProps {
  name: string;
  color?: string | null;
  size?: number;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  style?: StyleProp<ViewStyle>;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

export default function Avatar({ name, color, size = 40, icon, style }: AvatarProps) {
  const bg = resolveAvatarColor(color);
  // Newsreader optical sizing reads slightly smaller than Inter at the same px,
  // so 0.44 gives balanced, legible serif initials.
  const fontSize = Math.round(size * 0.44);

  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: Radius.full,
          backgroundColor: bg,
        },
        style,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={Math.round(size * 0.48)} color={Colors.textPrimary} />
      ) : (
        <Text style={[styles.initials, { fontSize, lineHeight: Math.round(fontSize * 1.15) }]}>
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  initials: {
    fontFamily: Fonts.serifMedium,
    color: Colors.textPrimary,
  },
});
