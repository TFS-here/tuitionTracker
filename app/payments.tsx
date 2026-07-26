import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import GlassCard from '../components/ui/GlassCard';
import { useTuition } from '../context/TuitionContext';
import { useSettings } from '../context/SettingsContext';
import { Student } from '../types';
import { computeStudentEarningsForMonth } from '../utils/earnings';
import { toMonthKey } from '../utils/date';
import { Colors, Fonts, Radius, Spacing } from '../constants/theme';

export default function PaymentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { students, attendance, payments, markPaid, markPending } = useTuition();
  const { currencySymbol } = useSettings();

  const [viewedMonth, setViewedMonth] = useState(() => new Date());

  const monthLabel = viewedMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthKey = toMonthKey(viewedMonth);

  const now = new Date();
  const isCurrentMonth =
    viewedMonth.getFullYear() === now.getFullYear() && viewedMonth.getMonth() === now.getMonth();

  const goToPrevMonth = () => setViewedMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const goToNextMonth = () => {
    if (isCurrentMonth) return;
    setViewedMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  };

  const entries = useMemo(() => {
    const paidSet = new Set(payments.filter((p) => p.month === monthKey).map((p) => p.studentId));
    return students
      .map((student) => ({
        student,
        amount: computeStudentEarningsForMonth(
          student,
          attendance,
          viewedMonth.getFullYear(),
          viewedMonth.getMonth()
        ),
        paid: paidSet.has(student.id),
      }))
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => Number(a.paid) - Number(b.paid)); // pending first — needs attention
  }, [students, attendance, payments, monthKey, viewedMonth]);

  const totalCollected = entries.filter((e) => e.paid).reduce((sum, e) => sum + e.amount, 0);
  const totalPending = entries.filter((e) => !e.paid).reduce((sum, e) => sum + e.amount, 0);

  const handleToggle = (studentId: string, currentlyPaid: boolean) => {
    if (currentlyPaid) {
      markPending(studentId, monthKey);
    } else {
      markPaid(studentId, monthKey);
    }
  };

  return (
    <View style={styles.container}>
      <View pointerEvents="none" style={[styles.glow, styles.glowPurple]} />
      <View pointerEvents="none" style={[styles.glow, styles.glowBlue]} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + Spacing.sm, paddingBottom: 140 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconButton}>
            <Ionicons name="chevron-back" size={20} color={Colors.textPrimary} />
          </Pressable>
          <Text style={styles.title}>Payments</Text>
        </View>

        <View style={styles.monthNav}>
          <Pressable onPress={goToPrevMonth} hitSlop={12} style={styles.monthArrow}>
            <Ionicons name="chevron-back" size={16} color={Colors.textSecondary} />
          </Pressable>
          <Text style={styles.monthLabel}>{monthLabel}</Text>
          <Pressable onPress={goToNextMonth} disabled={isCurrentMonth} hitSlop={12} style={styles.monthArrow}>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={isCurrentMonth ? Colors.textMuted : Colors.textSecondary}
            />
          </Pressable>
        </View>

        <View style={styles.summaryRow}>
          <SummaryPill label="Collected" value={totalCollected} color={Colors.success} currencySymbol={currencySymbol} />
          <SummaryPill label="Pending" value={totalPending} color={Colors.warning} currencySymbol={currencySymbol} />
        </View>

        {entries.length === 0 ? (
          <GlassCard style={styles.emptyCard}>
            <Ionicons name="cash-outline" size={20} color={Colors.primary} />
            <Text style={styles.emptyTitle}>Nothing to collect</Text>
            <Text style={styles.emptyText}>No classes were taught in {monthLabel}.</Text>
          </GlassCard>
        ) : (
          entries.map((entry, index) => (
            <Animated.View key={entry.student.id} entering={FadeInDown.delay(index * 50)}>
              <PaymentRow
                student={entry.student}
                amount={entry.amount}
                paid={entry.paid}
                currencySymbol={currencySymbol}
                onPress={() => handleToggle(entry.student.id, entry.paid)}
              />
            </Animated.View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function SummaryPill({
  label,
  value,
  color,
  currencySymbol,
}: {
  label: string;
  value: number;
  color: string;
  currencySymbol: string;
}) {
  return (
    <View style={styles.summaryPill}>
      <View style={[styles.summaryDot, { backgroundColor: color }]} />
      <View>
        <Text style={styles.summaryValue}>
          {currencySymbol}
          {value}
        </Text>
        <Text style={styles.summaryLabel}>{label}</Text>
      </View>
    </View>
  );
}

function PaymentRow({
  student,
  amount,
  paid,
  currencySymbol,
  onPress,
}: {
  student: Student;
  amount: number;
  paid: boolean;
  currencySymbol: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={[styles.avatar, { backgroundColor: student.color + '22', borderColor: student.color }]}>
        <Text style={[styles.avatarText, { color: student.color }]}>
          {student.name.charAt(0).toUpperCase()}
        </Text>
      </View>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {student.name}
        </Text>
        <Text style={styles.amount}>
          {currencySymbol}
          {amount}
        </Text>
      </View>

      <View style={[styles.statusBadge, { backgroundColor: paid ? Colors.successDim : Colors.warningDim }]}>
        <Ionicons
          name={paid ? 'checkmark-circle' : 'time-outline'}
          size={13}
          color={paid ? Colors.success : Colors.warning}
        />
        <Text style={[styles.statusBadgeText, { color: paid ? Colors.success : Colors.warning }]}>
          {paid ? 'Paid' : 'Pending'}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  glow: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    opacity: 0.14,
  },
  glowPurple: {
    backgroundColor: Colors.primary,
    top: -60,
    right: -90,
  },
  glowBlue: {
    backgroundColor: Colors.secondary,
    top: 340,
    left: -100,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontFamily: Fonts.displayBold,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  monthArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 14,
    minWidth: 140,
    textAlign: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  summaryPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  summaryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  summaryValue: {
    color: Colors.textPrimary,
    fontFamily: Fonts.displayBold,
    fontSize: 15,
  },
  summaryLabel: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 11,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: 6,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
    marginTop: 4,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 13,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: Spacing.sm,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts.displayBold,
    fontSize: 15,
  },
  info: {
    flex: 1,
  },
  name: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 14,
  },
  amount: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 12,
    marginTop: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusBadgeText: {
    fontFamily: Fonts.semibold,
    fontSize: 11,
  },
});
