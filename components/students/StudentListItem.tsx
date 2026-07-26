import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GlassCard from '../ui/GlassCard';
import { Student } from '../../types';
import { formatRate } from '../../utils/format';
import { useSettings } from '../../context/SettingsContext';
import { Colors, Fonts, Radius, Spacing } from '../../constants/theme';

interface StudentListItemProps {
  student: Student;
  onPress: () => void;
}

export default function StudentListItem({ student, onPress }: StudentListItemProps) {
  const { currencySymbol } = useSettings();

  return (
    <GlassCard onPress={onPress} style={styles.card}>
      <View style={[styles.row, !student.isActive && styles.rowInactive]}>
        <View style={[styles.avatar, { backgroundColor: student.color + '22', borderColor: student.color }]}>
          <Text style={[styles.avatarText, { color: student.color }]}>
            {student.name.charAt(0).toUpperCase()}
          </Text>
        </View>

        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {student.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {student.subject} · {formatRate(student, currencySymbol)}
          </Text>
        </View>

        {!student.isActive && (
          <View style={styles.pausedBadge}>
            <Text style={styles.pausedText}>PAUSED</Text>
          </View>
        )}

        <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  rowInactive: {
    opacity: 0.6,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts.displayBold,
    fontSize: 17,
  },
  info: {
    flex: 1,
  },
  name: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
    marginBottom: 2,
  },
  meta: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 12,
  },
  pausedBadge: {
    backgroundColor: Colors.warningDim,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pausedText: {
    color: Colors.warning,
    fontFamily: Fonts.semibold,
    fontSize: 9,
    letterSpacing: 0.5,
  },
});
