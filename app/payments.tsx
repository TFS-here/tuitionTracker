import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  Header,
  ListRow,
  Screen,
  SectionHeader,
  SegmentedControl,
  SplitBar,
  StatusDot,
} from '../components/ui';
import { useTuition } from '../context/TuitionContext';
import { useSettings } from '../context/SettingsContext';
import { getGroupMonthlySummary, getStudentMonthPayment } from '../utils/ledger';
import { formatMoney } from '../utils/format';
import { toMonthKey } from '../utils/date';
import { Colors, Fonts, Radius, Spacing, Typography } from '../constants/theme';

type PaymentsTab = 'individual' | 'groups';

const TAB_OPTIONS = [
  { value: 'individual' as PaymentsTab, label: 'Individual' },
  { value: 'groups' as PaymentsTab, label: 'Groups' },
];

export default function PaymentsScreen() {
  const router = useRouter();
  const {
    students,
    groups,
    groupStudents,
    attendance,
    groupAttendance,
    payments,
    markPaid,
    markPending,
  } = useTuition();
  const { currencySymbol } = useSettings();

  const [tab, setTab] = useState<PaymentsTab>('individual');
  const [viewedMonth, setViewedMonth] = useState(() => new Date());

  const monthLabel = viewedMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const monthKey = toMonthKey(viewedMonth);

  const now = new Date();
  const isCurrentMonth =
    viewedMonth.getFullYear() === now.getFullYear() &&
    viewedMonth.getMonth() === now.getMonth();

  const goToPrevMonth = () =>
    setViewedMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const goToNextMonth = () => {
    if (isCurrentMonth) return;
    setViewedMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  };

  const individualEntries = useMemo(() => {
    return students
      .map((student) => {
        const { amount, isPaid, isLegacy } = getStudentMonthPayment(
          student,
          attendance,
          payments,
          viewedMonth.getFullYear(),
          viewedMonth.getMonth()
        );
        return { student, amount, paid: isPaid, isLegacy };
      })
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => Number(a.paid) - Number(b.paid));
  }, [students, attendance, payments, viewedMonth]);

  const groupSections = useMemo(() => {
    return groups
      .map((group) => {
        const summary = getGroupMonthlySummary(
          group,
          groupStudents,
          groupAttendance,
          payments,
          viewedMonth.getFullYear(),
          viewedMonth.getMonth()
        );
        return { group, entries: summary.entries };
      })
      .filter((section) => section.entries.length > 0);
  }, [groups, groupStudents, groupAttendance, payments, viewedMonth]);

  const activeList =
    tab === 'individual'
      ? individualEntries.map((e) => ({ amount: e.amount, paid: e.paid }))
      : groupSections.flatMap((section) =>
          section.entries.map((e) => ({ amount: e.amount, paid: e.paid }))
        );

  const totalCollected = activeList
    .filter((e) => e.paid)
    .reduce((sum, e) => sum + e.amount, 0);
  const totalPending = activeList
    .filter((e) => !e.paid)
    .reduce((sum, e) => sum + e.amount, 0);

  const handleToggle = (studentId: string, currentlyPaid: boolean) => {
    if (currentlyPaid) {
      markPending(studentId, monthKey);
    } else {
      markPaid(studentId, monthKey);
    }
  };

  return (
    <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
      <Header title="Payments" serif onBack={() => router.back()} />

      <View style={styles.monthNav}>
        <Pressable
          onPress={goToPrevMonth}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          hitSlop={8}
          style={({ pressed }) => [styles.monthArrow, pressed && styles.monthArrowPressed]}
        >
          <Ionicons name="chevron-back" size={18} color={Colors.textSecondary} />
        </Pressable>
        <Text style={styles.monthLabel}>{monthLabel}</Text>
        <Pressable
          onPress={goToNextMonth}
          disabled={isCurrentMonth}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          hitSlop={8}
          style={({ pressed }) => [
            styles.monthArrow,
            pressed && !isCurrentMonth && styles.monthArrowPressed,
            isCurrentMonth && styles.monthArrowDisabled,
          ]}
        >
          <Ionicons name="chevron-forward" size={18} color={Colors.textSecondary} />
        </Pressable>
      </View>

      <SegmentedControl
        options={TAB_OPTIONS}
        value={tab}
        onChange={setTab}
        style={styles.segment}
      />

      <Card elevated style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <Text style={styles.summaryTitle}>Collection progress</Text>
          <Text style={styles.summaryPct}>
            {totalCollected + totalPending > 0
              ? `${Math.round((totalCollected / (totalCollected + totalPending)) * 100)}%`
              : '0%'}
          </Text>
        </View>
        <SplitBar
          height={7}
          segments={[
            { value: totalCollected, color: Colors.statusTaught },
            { value: totalPending, color: Colors.brass },
          ]}
          style={styles.splitBar}
        />
        <View style={styles.summaryRow}>
          <View style={styles.summaryCol}>
            <View style={styles.summaryHead}>
              <StatusDot color={Colors.statusTaught} size={7} />
              <Text style={styles.summaryLabel}>Collected</Text>
            </View>
            <Text style={styles.summaryValue}>{formatMoney(totalCollected, currencySymbol)}</Text>
          </View>
          <View style={[styles.summaryCol, styles.summaryColRight]}>
            <View style={styles.summaryHead}>
              <StatusDot color={Colors.brass} size={7} />
              <Text style={styles.summaryLabel}>Pending</Text>
            </View>
            <Text style={styles.summaryValue}>{formatMoney(totalPending, currencySymbol)}</Text>
          </View>
        </View>
      </Card>

      {tab === 'individual' ? (
        individualEntries.length === 0 ? (
          <Card padded={false}>
            <EmptyState
              icon="wallet-outline"
              title="Nothing to collect"
              subtitle={`No billable individual classes recorded in ${monthLabel}.`}
            />
          </Card>
        ) : (
          <Card padded={false}>
            {individualEntries.map((entry, index) => (
              <ListRow
                key={entry.student.id}
                leading={<Avatar name={entry.student.name} color={entry.student.color} size={36} />}
                title={entry.student.name}
                subtitle={`${formatMoney(entry.amount, currencySymbol)}${entry.isLegacy ? ' · Legacy' : ''}`}
                trailing={
                  <Badge
                    label={entry.paid ? (entry.isLegacy ? 'Paid · Legacy' : 'Paid') : 'Pending'}
                    color={entry.paid ? Colors.statusTaught : Colors.statusMutualSkipped}
                  />
                }
                divider={index < individualEntries.length - 1}
                onPress={() => handleToggle(entry.student.id, entry.paid)}
              />
            ))}
          </Card>
        )
      ) : groupSections.length === 0 ? (
        <Card padded={false}>
          <EmptyState
            icon="people-outline"
            title="Nothing to collect"
            subtitle={`No billable group classes recorded in ${monthLabel}.`}
          />
        </Card>
      ) : (
        groupSections.map(({ group, entries }) => {
          const paidCount = entries.filter((e) => e.paid).length;
          return (
            <View key={group.id} style={styles.groupBlock}>
              <SectionHeader
                title={`${group.name} (${paidCount}/${entries.length})`}
                actionLabel="Open"
                onActionPress={() => router.push(`/group/${group.id}`)}
              />
              <Card padded={false}>
                {entries.map((entry, index) => (
                  <ListRow
                    key={entry.member.id}
                    leading={
                      <Avatar name={entry.member.name} color={entry.member.color} size={36} />
                    }
                    title={entry.member.name}
                    subtitle={
                      entry.member.discount > 0
                        ? `${formatMoney(entry.amount, currencySymbol)} · ${formatMoney(entry.member.discount, currencySymbol)} discount`
                        : `${formatMoney(entry.amount, currencySymbol)}${entry.isLegacy ? ' · Legacy' : ''}`
                    }
                    trailing={
                      <Badge
                        label={entry.paid ? (entry.isLegacy ? 'Paid · Legacy' : 'Paid') : 'Pending'}
                        color={entry.paid ? Colors.statusTaught : Colors.statusMutualSkipped}
                      />
                    }
                    divider={index < entries.length - 1}
                    onPress={() => handleToggle(entry.member.id, entry.paid)}
                  />
                ))}
              </Card>
            </View>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  monthArrow: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthArrowPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  monthArrowDisabled: {
    opacity: 0.35,
  },
  monthLabel: {
    fontFamily: Fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  segment: {
    marginBottom: Spacing.lg,
  },
  summaryCard: {
    marginBottom: Spacing.xl,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  summaryTitle: {
    ...Typography.caption,
  },
  summaryPct: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  splitBar: {
    marginBottom: Spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  summaryCol: {
    flex: 1,
  },
  summaryColRight: {
    alignItems: 'flex-end',
  },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  summaryLabel: {
    ...Typography.micro,
  },
  summaryValue: {
    fontFamily: Fonts.monoMedium,
    fontSize: 18,
    lineHeight: 24,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  groupBlock: {
    marginBottom: Spacing.xl,
  },
});
