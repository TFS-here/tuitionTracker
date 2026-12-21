import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Card, Header, ListRow, Screen, SplitBar, StatusDot, SyncStatusBanner } from '../ui';
import TodayClasses from './TodayClasses';
import EarningsChart, { MonthlyEarningsPoint } from './EarningsChart';
import QuickLogSheet from '../quicklog/QuickLogSheet';
import { useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { useObjections } from '../../context/ObjectionsContext';
import { computeMonthlyLedgerBreakdown } from '../../utils/ledger';
import { formatMoney } from '../../utils/format';
import { toMonthKey } from '../../utils/date';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

export default function Dashboard() {
  const router = useRouter();
  const {
    students,
    groups,
    groupStudents,
    attendance,
    groupAttendance,
    payments,
    stats,
    loading,
    syncStatus,
    flushSyncQueue,
    retryFailedSync,
  } = useTuition();
  const { currencySymbol } = useSettings();
  const { unreadCount } = useObjections();
  const [quickLogOpen, setQuickLogOpen] = useState(false);

  const now = new Date();
  const monthYearLabel = now.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const todayLabel = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const ledgerSummary = useMemo(() => {
    const currentKey = toMonthKey(now);
    const current = computeMonthlyLedgerBreakdown({
      students,
      groups,
      groupStudents,
      attendance,
      groupAttendance,
      payments,
      year: now.getFullYear(),
      month: now.getMonth(),
    });

    const series: MonthlyEarningsPoint[] = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const breakdown = computeMonthlyLedgerBreakdown({
        students,
        groups,
        groupStudents,
        attendance,
        groupAttendance,
        payments,
        year: d.getFullYear(),
        month: d.getMonth(),
      });
      series.push({
        key: breakdown.monthKey,
        shortLabel: d.toLocaleDateString('en-US', { month: 'short' }),
        longLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        total: breakdown.total,
        classes: breakdown.classes,
        isCurrent: breakdown.monthKey === currentKey,
      });
    }

    return { current, series };
  }, [students, groups, groupStudents, attendance, groupAttendance, payments]);

  if (loading) {
    return (
      <Screen animate={false} contentContainerStyle={styles.centered}>
        <ActivityIndicator size="small" color={Colors.textTertiary} />
        <Text style={styles.loadingText}>Opening your register…</Text>
      </Screen>
    );
  }

  const deltaIsPositive = (stats.earningsDelta ?? 0) >= 0;
  const deltaColor = deltaIsPositive ? Colors.statusTaught : Colors.statusTeacherCancelled;
  const { collected, pending, pendingCount, total } = ledgerSummary.current;
  const heroTotal = total > 0 ? total : stats.earningsThisMonth;
  const collectedPct = heroTotal > 0 ? Math.round((collected / heroTotal) * 100) : 0;

  return (
    <Screen scroll bottomPadding={Spacing.xxl}>
      <Header
        title={monthYearLabel}
        serif
        rightAction={
          <View style={styles.datePill}>
            <Text style={styles.datePillText}>{todayLabel}</Text>
          </View>
        }
      />

      <SyncStatusBanner
        status={syncStatus}
        onSyncNow={() => {
          void flushSyncQueue();
        }}
        onRetryFailed={retryFailedSync}
      />

      {/* Hero Moment 1 — Monthly Tuition Ledger */}
      <Card elevated accentColor={Colors.primary} padded={false} style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroTitleRow}>
            <Text style={styles.heroLabel}>Monthly ledger</Text>
            {stats.earningsDelta !== null ? (
              <Text style={[styles.deltaText, { color: deltaColor }]}>
                {deltaIsPositive ? '+' : ''}
                {stats.earningsDelta}% vs last mo
              </Text>
            ) : null}
          </View>

          <Text style={styles.heroValue}>{formatMoney(heroTotal, currencySymbol)}</Text>

          <View style={styles.splitSection}>
            <SplitBar
              height={7}
              segments={[
                { value: collected, color: Colors.statusTaught },
                { value: pending, color: Colors.brass },
              ]}
            />
            <View style={styles.splitLegend}>
              <View style={styles.splitItem}>
                <StatusDot color={Colors.statusTaught} size={7} />
                <Text style={styles.splitCaption}>Collected</Text>
                <Text style={styles.splitAmount}>{formatMoney(collected, currencySymbol)}</Text>
              </View>
              <View style={[styles.splitItem, styles.splitItemRight]}>
                <StatusDot color={Colors.brass} size={7} />
                <Text style={styles.splitCaption}>Pending</Text>
                <Text style={styles.splitAmount}>{formatMoney(pending, currencySymbol)}</Text>
              </View>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/payments')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.heroFooter, pressed && styles.heroFooterPressed]}
        >
          <Text style={styles.heroFooterText}>
            {heroTotal > 0 ? `${collectedPct}% collected · Open payments` : 'Open payments'}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={Colors.textTertiary} />
        </Pressable>
      </Card>

      {/* Varied Rhythm — Single Ruled 3-Column Register Strip */}
      <Card padded={false} style={styles.summaryStrip}>
        <View style={styles.stripRow}>
          <View style={styles.stripCell}>
            <Text style={styles.stripValue}>{stats.activeTuitions}</Text>
            <Text style={styles.stripLabel}>Active</Text>
          </View>
          <View style={[styles.stripCell, styles.stripBorder]}>
            <Text style={styles.stripValue}>{stats.classesThisMonth}</Text>
            <Text style={styles.stripLabel}>Taught</Text>
          </View>
          <View style={[styles.stripCell, styles.stripBorder]}>
            <Text
              style={[
                styles.stripValue,
                pendingCount > 0 && { color: Colors.brass },
              ]}
            >
              {pendingCount}
            </Text>
            <Text style={styles.stripLabel}>Dues left</Text>
          </View>
        </View>
      </Card>

      {unreadCount > 0 ? (
        <Card padded={false} style={styles.objectionsCard}>
          <ListRow
            leading={
              <Ionicons name="chatbubbles-outline" size={20} color={Colors.brass} />
            }
            title="Objections"
            subtitle={
              unreadCount === 1
                ? '1 thread waiting for reply'
                : `${unreadCount} threads waiting for reply`
            }
            trailing={
              <Badge
                label={String(unreadCount)}
                color={Colors.brass}
                backgroundColor={Colors.brassSurface}
              />
            }
            showChevron
            onPress={() => router.push('/objections')}
          />
        </Card>
      ) : null}

      {/* Hero Moment 2 — Interactive 6-Month Earnings Chart */}
      <EarningsChart data={ledgerSummary.series} currencySymbol={currencySymbol} />

      <Card padded={false} style={styles.objectionsCard}>
        <ListRow
          leading={
            <Ionicons name="create-outline" size={20} color={Colors.primary} />
          }
          title="Quick log"
          subtitle="Type a class or payment note to review & save"
          showChevron
          onPress={() => setQuickLogOpen(true)}
        />
      </Card>

      <TodayClasses />

      <QuickLogSheet visible={quickLogOpen} onClose={() => setQuickLogOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  loadingText: {
    ...Typography.caption,
    color: Colors.textTertiary,
  },
  datePill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  datePillText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  heroCard: {
    marginBottom: Spacing.md,
  },
  heroTop: {
    padding: Spacing.lg + 2,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  heroLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  deltaText: {
    fontFamily: Fonts.monoMedium,
    fontSize: 11,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  heroValue: {
    ...Typography.display,
    marginTop: Spacing.xs,
  },
  splitSection: {
    marginTop: Spacing.lg,
    gap: Spacing.sm + 2,
  },
  splitLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  splitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  splitItemRight: {
    justifyContent: 'flex-end',
  },
  splitCaption: {
    ...Typography.micro,
    color: Colors.textTertiary,
  },
  splitAmount: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg + 2,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    backgroundColor: Colors.surface,
  },
  heroFooterPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  heroFooterText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
  },
  summaryStrip: {
    marginBottom: Spacing.xl,
  },
  stripRow: {
    flexDirection: 'row',
  },
  stripCell: {
    flex: 1,
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.md,
    alignItems: 'flex-start',
  },
  stripBorder: {
    borderLeftWidth: 1,
    borderLeftColor: Colors.borderSubtle,
  },
  stripValue: {
    fontFamily: Fonts.monoMedium,
    fontSize: 20,
    lineHeight: 24,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  stripLabel: {
    ...Typography.micro,
    marginTop: 2,
  },
  objectionsCard: {
    marginBottom: Spacing.xl,
  },
});
