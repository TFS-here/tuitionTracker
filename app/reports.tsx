import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Card,
  EmptyState,
  Header,
  Screen,
  SegmentedControl,
} from '../components/ui';
import { useTuition } from '../context/TuitionContext';
import { useSettings } from '../context/SettingsContext';
import { AttendanceRecord, GroupAttendanceRecord, GroupStudent } from '../types';
import {
  computeGroupMemberEarningsForMonth,
  computeStudentEarningsForMonth,
  computeStudentEarningsForYear,
  computeStudentEarningsLifetime,
  listActiveGroupMonthKeys,
  listActiveMonthKeys,
} from '../utils/earnings';
import {
  generateAndShareGroupLifetimeReport,
  generateAndShareGroupYearlyReport,
  generateAndShareLifetimeReport,
  generateAndShareYearlyReport,
} from '../utils/report';
import { formatMoney } from '../utils/format';
import { Colors, Fonts, Radius, Spacing, Typography } from '../constants/theme';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

type ReportView = 'year' | 'lifetime';

const VIEW_OPTIONS = [
  { value: 'year' as ReportView, label: 'Yearly' },
  { value: 'lifetime' as ReportView, label: 'Lifetime' },
];

interface ReportRow {
  label: string;
  taught: number;
  studentCancelled: number;
  teacherCancelled: number;
  mutualSkipped: number;
  earned: number;
  paymentLabel: string;
  paymentColor: string;
}

function countStatuses(records: Pick<AttendanceRecord, 'status'>[]) {
  return records.reduce(
    (counts, record) => {
      counts[record.status] += 1;
      return counts;
    },
    { taught: 0, studentCancelled: 0, teacherCancelled: 0, mutualSkipped: 0 }
  );
}

export default function ReportsScreen() {
  const { studentId, groupId, view: initialView } = useLocalSearchParams<{
    studentId?: string;
    groupId?: string;
    view?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { students, groups, groupStudents, attendance, groupAttendance, payments, loading } =
    useTuition();
  const { currencySymbol } = useSettings();

  const [view, setView] = useState<ReportView>(initialView === 'lifetime' ? 'lifetime' : 'year');
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [exporting, setExporting] = useState(false);

  const student = students.find((item) => item.id === studentId);
  const group = groups.find((item) => item.id === groupId);
  const isGroupReport = Boolean(groupId);

  const groupMembers = useMemo<GroupStudent[]>(() => {
    if (!group) return [];
    return group.memberIds
      .map((memberId) => {
        const member = groupStudents.find((item) => item.id === memberId);
        if (member) return member;
        const legacy = students.find((item) => item.id === memberId);
        return legacy
          ? {
              id: legacy.id,
              groupId: group.id,
              name: legacy.name,
              discount: 0,
              isActive: legacy.isActive,
              color: legacy.color,
              createdAt: legacy.createdAt,
              viewerEmail: legacy.viewerEmail,
              rateType: legacy.rateType,
              rate: legacy.rate,
              daysPerWeek: legacy.daysPerWeek,
              daysPerMonth: legacy.daysPerMonth,
            }
          : null;
      })
      .filter((member): member is GroupStudent => Boolean(member));
  }, [group, groupStudents, students]);

  const studentAttendance = useMemo(
    () => attendance.filter((record) => record.studentId === studentId),
    [attendance, studentId]
  );

  const selectedAttendance = useMemo<(AttendanceRecord | GroupAttendanceRecord)[]>(
    () =>
      group
        ? groupAttendance.filter((record) => record.groupId === group.id)
        : studentAttendance,
    [group, groupAttendance, studentAttendance]
  );

  const groupEarningsForMonth = (rowYear: number, month: number) => {
    if (!group) return 0;
    const monthKey = `${rowYear}-${String(month + 1).padStart(2, '0')}`;
    return groupMembers.reduce((sum, member) => {
      const payment = payments.find((p) => p.studentId === member.id && p.month === monthKey);
      if (payment?.amountPaid !== undefined) {
        return sum + payment.amountPaid;
      }
      return (
        sum +
        computeGroupMemberEarningsForMonth(
          group,
          member,
          group.id,
          groupAttendance,
          rowYear,
          month
        )
      );
    }, 0);
  };

  const yearRows = useMemo<ReportRow[]>(() => {
    if (!student && !group) return [];
    return MONTH_NAMES.map((monthName, month) => {
      const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
      const records = selectedAttendance.filter((record) => record.date.startsWith(monthKey));
      const payment = student
        ? payments.find((p) => p.studentId === student.id && p.month === monthKey)
        : undefined;
      const isLegacy = Boolean(payment && payment.amountPaid === undefined);
      const computedEarned = group
        ? groupEarningsForMonth(year, month)
        : computeStudentEarningsForMonth(student!, attendance, year, month);
      const earned = payment?.amountPaid !== undefined ? payment.amountPaid : computedEarned;
      const dueMemberIds = group
        ? groupMembers
            .filter(
              (member) =>
                computeGroupMemberEarningsForMonth(
                  group,
                  member,
                  group.id,
                  groupAttendance,
                  year,
                  month
                ) > 0
            )
            .map((member) => member.id)
        : student
          ? [student.id]
          : [];
      const paidCount = dueMemberIds.filter((id) =>
        payments.some((p) => p.studentId === id && p.month === monthKey)
      ).length;

      return {
        label: monthName,
        ...countStatuses(records),
        earned,
        paymentLabel:
          earned === 0
            ? '—'
            : group
              ? `${paidCount}/${dueMemberIds.length}`
              : isLegacy
                ? 'Legacy'
                : paidCount
                  ? 'Paid'
                  : 'Due',
        paymentColor:
          earned === 0
            ? Colors.textTertiary
            : paidCount === dueMemberIds.length
              ? Colors.statusTaught
              : Colors.statusMutualSkipped,
      };
    });
  }, [student, group, groupMembers, selectedAttendance, attendance, groupAttendance, payments, year]);

  const lifetimeRows = useMemo<ReportRow[]>(() => {
    if (!student && !group) return [];
    const activeMonths = group
      ? listActiveGroupMonthKeys(groupAttendance, group.id)
      : listActiveMonthKeys(attendance, student!.id);
    const years = Array.from(
      new Set(selectedAttendance.map((record) => Number(record.date.slice(0, 4))))
    ).sort((a, b) => b - a);

    return years.map((rowYear) => {
      const records = selectedAttendance.filter((record) => record.date.startsWith(`${rowYear}-`));
      const yearMonths = activeMonths.filter((monthKey) => monthKey.startsWith(`${rowYear}-`));
      const paymentSummary = yearMonths.reduce(
        (summary, monthKey) => {
          const [monthYear, monthNumber] = monthKey.split('-').map(Number);
          const dueIds = group
            ? groupMembers
                .filter(
                  (member) =>
                    computeGroupMemberEarningsForMonth(
                      group,
                      member,
                      group.id,
                      groupAttendance,
                      monthYear,
                      monthNumber - 1
                    ) > 0
                )
                .map((member) => member.id)
            : student
              ? [student.id]
              : [];
          return {
            due: summary.due + dueIds.length,
            paid:
              summary.paid +
              dueIds.filter((id) =>
                payments.some((payment) => payment.studentId === id && payment.month === monthKey)
              ).length,
          };
        },
        { due: 0, paid: 0 }
      );
      return {
        label: String(rowYear),
        ...countStatuses(records),
        earned: group
          ? Array.from({ length: 12 }, (_, month) => groupEarningsForMonth(rowYear, month)).reduce(
              (sum, amount) => sum + amount,
              0
            )
          : computeStudentEarningsForYear(student!, attendance, rowYear, payments),
        paymentLabel: paymentSummary.due ? `${paymentSummary.paid}/${paymentSummary.due}` : '—',
        paymentColor:
          paymentSummary.due === 0
            ? Colors.textTertiary
            : paymentSummary.paid === paymentSummary.due
              ? Colors.statusTaught
              : Colors.statusMutualSkipped,
      };
    });
  }, [student, group, groupMembers, selectedAttendance, attendance, groupAttendance, payments]);

  if (!loading && ((isGroupReport && !group) || (!isGroupReport && !student))) {
    return (
      <Screen safeBottom>
        <Header title="Reports" onBack={() => router.back()} />
        <Card padded={false}>
          <EmptyState
            icon="document-text-outline"
            title={`${isGroupReport ? 'Group' : 'Student'} not found`}
            actionLabel="Go back"
            onActionPress={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (loading || (isGroupReport ? !group : !student)) {
    return (
      <Screen animate={false} contentContainerStyle={styles.centered}>
        <ActivityIndicator size="small" color={Colors.textTertiary} />
        <Text style={styles.loadingText}>Loading…</Text>
      </Screen>
    );
  }

  const visibleRows = view === 'year' ? yearRows : lifetimeRows;
  const totals = countStatuses(
    view === 'year'
      ? selectedAttendance.filter((record) => record.date.startsWith(`${year}-`))
      : selectedAttendance
  );
  const totalEarned =
    view === 'year'
      ? group
        ? Array.from({ length: 12 }, (_, month) => groupEarningsForMonth(year, month)).reduce(
            (sum, amount) => sum + amount,
            0
          )
        : computeStudentEarningsForYear(student!, attendance, year, payments)
      : group
        ? listActiveGroupMonthKeys(groupAttendance, group.id).reduce((sum, monthKey) => {
            const [rowYear, month] = monthKey.split('-').map(Number);
            return sum + groupEarningsForMonth(rowYear, month - 1);
          }, 0)
        : computeStudentEarningsLifetime(student!, attendance, payments);

  const handleExport = async () => {
    setExporting(true);
    try {
      if (group && view === 'year') {
        await generateAndShareGroupYearlyReport(
          group,
          groupMembers,
          year,
          groupAttendance,
          payments,
          currencySymbol
        );
      } else if (group) {
        await generateAndShareGroupLifetimeReport(
          group,
          groupMembers,
          groupAttendance,
          payments,
          currencySymbol
        );
      } else if (student && view === 'year') {
        await generateAndShareYearlyReport(student, year, attendance, payments, currencySymbol);
      } else if (student) {
        await generateAndShareLifetimeReport(student, attendance, payments, currencySymbol);
      }
    } catch (error) {
      console.error('Report export error:', error);
      Alert.alert(
        'Export failed',
        error instanceof Error && error.message
          ? error.message
          : 'Could not generate the PDF. Please try again.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={styles.root}>
      <Screen scroll bottomPadding={96 + Math.max(insets.bottom, Spacing.md)}>
        <Header
          title="Reports"
          subtitle={group?.name ?? student?.name}
          serif
          onBack={() => router.back()}
        />

        <SegmentedControl
          options={VIEW_OPTIONS}
          value={view}
          onChange={setView}
          style={styles.segment}
        />

        {view === 'year' ? (
          <View style={styles.yearNav}>
            <Pressable
              onPress={() => setYear((value) => value - 1)}
              hitSlop={8}
              style={({ pressed }) => [styles.yearArrow, pressed && styles.yearArrowPressed]}
            >
              <Ionicons name="chevron-back" size={18} color={Colors.textSecondary} />
            </Pressable>
            <Text style={styles.yearLabel}>{year}</Text>
            <Pressable
              onPress={() => setYear((value) => value + 1)}
              hitSlop={8}
              style={({ pressed }) => [styles.yearArrow, pressed && styles.yearArrowPressed]}
            >
              <Ionicons name="chevron-forward" size={18} color={Colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        <View style={styles.statsRow}>
          <Card style={styles.statCard} contentStyle={styles.statContent}>
            <Text style={[styles.statValue, { color: Colors.statusTaught }]}>{totals.taught}</Text>
            <Text style={styles.statLabel}>Taught</Text>
          </Card>
          <Card style={styles.statCard} contentStyle={styles.statContent}>
            <Text style={[styles.statValue, { color: Colors.statusStudentCancelled }]}>
              {totals.studentCancelled}
            </Text>
            <Text style={styles.statLabel}>Student cancel</Text>
          </Card>
          <Card style={styles.statCard} contentStyle={styles.statContent}>
            <Text style={[styles.statValue, { color: Colors.statusTeacherCancelled }]}>
              {totals.teacherCancelled + totals.mutualSkipped}
            </Text>
            <Text style={styles.statLabel}>Makeup due</Text>
          </Card>
        </View>

        <Card accentColor={Colors.primary} style={styles.totalCard}>
          <Text style={styles.totalLabel}>
            {view === 'year' ? `${year} earnings` : 'Lifetime earnings'}
          </Text>
          <Text style={styles.totalValue}>{formatMoney(totalEarned, currencySymbol)}</Text>
        </Card>

        <Card padded={false}>
          <View style={styles.tableHeader}>
            <Text style={[styles.columnHeader, styles.labelColumn]}>
              {view === 'year' ? 'Month' : 'Year'}
            </Text>
            <Text style={styles.columnHeader}>T</Text>
            <Text style={styles.columnHeader}>SC</Text>
            <Text style={styles.columnHeader}>Due</Text>
            <Text style={[styles.columnHeader, styles.amountColumn]}>Earned</Text>
            <Text style={[styles.columnHeader, styles.paymentColumn]}>
              {view === 'year' ? 'Status' : 'Paid'}
            </Text>
          </View>
          {visibleRows.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="No attendance recorded yet"
              style={styles.emptyTable}
            />
          ) : (
            visibleRows.map((row, index) => (
              <View
                key={row.label}
                style={[
                  styles.tableRow,
                  index % 2 === 1 && styles.tableRowAlt,
                  index === visibleRows.length - 1 && styles.lastRow,
                ]}
              >
                <Text style={[styles.cell, styles.labelColumn, styles.labelCell]}>{row.label}</Text>
                <Text style={styles.cell}>{row.taught}</Text>
                <Text style={styles.cell}>{row.studentCancelled}</Text>
                <Text style={styles.cell}>{row.teacherCancelled + row.mutualSkipped}</Text>
                <Text style={[styles.cell, styles.amountColumn]}>
                  {formatMoney(row.earned, currencySymbol)}
                </Text>
                <Text style={[styles.cell, styles.paymentColumn, { color: row.paymentColor }]}>
                  {row.paymentLabel}
                </Text>
              </View>
            ))
          )}
        </Card>
      </Screen>

      <View
        style={[
          styles.footerBar,
          { paddingBottom: Math.max(insets.bottom, Spacing.lg) },
        ]}
      >
        <Button
          title={exporting ? 'Generating PDF…' : 'Export PDF'}
          variant="secondary"
          loading={exporting}
          onPress={handleExport}
          icon={<Ionicons name="share-outline" size={18} color={Colors.textPrimary} />}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  loadingText: {
    ...Typography.caption,
    color: Colors.textTertiary,
  },
  segment: {
    marginBottom: Spacing.lg,
  },
  yearNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  yearArrow: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearArrowPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  yearLabel: {
    fontFamily: Fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  statCard: {
    flex: 1,
  },
  statContent: {
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.md,
  },
  statValue: {
    fontFamily: Fonts.semibold,
    fontSize: 20,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    ...Typography.micro,
    marginTop: 2,
  },
  totalCard: {
    marginBottom: Spacing.lg,
  },
  totalLabel: {
    ...Typography.caption,
  },
  totalValue: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 30,
    lineHeight: 36,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: Spacing.xs,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  tableRowAlt: {
    backgroundColor: Colors.surfaceSunken,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  columnHeader: {
    flex: 0.55,
    textAlign: 'right',
    fontFamily: Fonts.monoMedium,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textTertiary,
  },
  cell: {
    flex: 0.55,
    textAlign: 'right',
    fontFamily: Fonts.mono,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  labelCell: {
    fontFamily: Fonts.medium,
    color: Colors.textPrimary,
  },
  labelColumn: {
    flex: 0.85,
    textAlign: 'left',
  },
  amountColumn: {
    flex: 1.25,
  },
  paymentColumn: {
    flex: 0.9,
  },
  emptyTable: {
    paddingVertical: Spacing.xl,
  },
  footerBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    paddingHorizontal: Spacing.page,
    paddingTop: Spacing.md,
  },
});
