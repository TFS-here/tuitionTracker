import React, { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Calendar } from 'react-native-calendars';
import Animated, { FadeInDown } from 'react-native-reanimated';
import GlassCard from '../../components/ui/GlassCard';
import { useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { AttendanceRecord } from '../../types';
import { isSameMonth, isSameYear, toDateKey } from '../../utils/date';
import { formatRate, formatSchedule } from '../../utils/format';
import { computeStudentEarningsForMonth } from '../../utils/earnings';
import { generateAndShareMonthlyReport } from '../../utils/report';
import { STATUS_CYCLE_ORDER, STATUS_META, getNextStatus } from '../../utils/attendance';
import { Colors, Fonts, Radius, Spacing } from '../../constants/theme';

function summarizeAttendance(records: AttendanceRecord[]) {
  const taught = records.filter((a) => a.status === 'taught').length;
  const skipped = records.filter((a) => a.status === 'skipped').length;
  const cancelled = records.filter((a) => a.status === 'cancelled').length;
  return { taught, skipped, cancelled, missing: skipped + cancelled };
}

export default function StudentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [viewedMonth, setViewedMonth] = React.useState(() => new Date());
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { students, attendance, loading, setAttendanceStatus, clearAttendanceStatus, removeStudent, updateStudent } =
    useTuition();
  const { currencySymbol } = useSettings();

  const student = students.find((s) => s.id === id);

  const studentAttendance = useMemo(
    () => attendance.filter((a) => a.studentId === id),
    [attendance, id]
  );

  const attendanceByDate = useMemo(() => {
    const map: Record<string, AttendanceRecord> = {};
    studentAttendance.forEach((record) => {
      map[record.date] = record;
    });
    return map;
  }, [studentAttendance]);

  const historyStats = useMemo(() => {
    const now = new Date();
    const thisMonth = studentAttendance.filter((a) =>
      isSameMonth(a.date, now.getFullYear(), now.getMonth())
    );
    const thisYear = studentAttendance.filter((a) => isSameYear(a.date, now.getFullYear()));

    return {
      month: summarizeAttendance(thisMonth),
      year: summarizeAttendance(thisYear),
      lifetime: summarizeAttendance(studentAttendance),
    };
  }, [studentAttendance]);

  const markedDates = useMemo(() => {
    const marks: Record<string, any> = {};
    studentAttendance.forEach((record) => {
      const meta = STATUS_META[record.status];
      marks[record.date] = {
        customStyles: {
          container: {
            backgroundColor: meta.dim,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: meta.color,
          },
          text: {
            color: meta.color,
            fontFamily: Fonts.semibold,
          },
        },
      };
    });
    return marks;
  }, [studentAttendance]);

  if (!loading && !student) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.notFoundText}>Student not found.</Text>
        <Pressable onPress={() => router.back()} style={styles.backLink}>
          <Text style={styles.backLinkText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  if (loading || !student) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  const handleDayPress = (day: { dateString: string }) => {
    const existing = attendanceByDate[day.dateString];
    const nextStatus = getNextStatus(existing?.status);
    setAttendanceStatus(student.id, day.dateString, nextStatus);
  };

  const handleDayLongPress = (day: { dateString: string }) => {
    if (attendanceByDate[day.dateString]) {
      clearAttendanceStatus(student.id, day.dateString);
    }
  };

  const handleTogglePause = () => {
    updateStudent(student.id, { isActive: !student.isActive });
  };

  const handleDelete = () => {
    Alert.alert(
      'Remove this tuition?',
      `This deletes ${student.name} and their full attendance history. This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeStudent(student.id);
            router.back();
          },
        },
      ]
    );
  };

  const handleGenerateReport = async () => {
    if (!student) return;
    try {
      const amountDue = computeStudentEarningsForMonth(
        student,
        studentAttendance,
        viewedMonth.getFullYear(),
        viewedMonth.getMonth()
      );
      await generateAndShareMonthlyReport(student, viewedMonth, studentAttendance, amountDue, currencySymbol);
    } catch (error) {
      console.error('Report error:', error);
      Alert.alert('Error', 'Could not generate report. Please try again.');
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
        <Animated.View entering={FadeInDown.duration(400)} style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.iconButton}>
            <Ionicons name="chevron-back" size={20} color={Colors.textPrimary} />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.headerName} numberOfLines={1}>
              {student.name}
            </Text>
            <Text style={styles.headerMeta}>
              {student.subject} · {formatRate(student, currencySymbol)}
              {formatSchedule(student) ? ` · ${formatSchedule(student)}` : ''}
            </Text>
          </View>

          <Pressable
            onPress={() => router.push({ pathname: '/modals/student-form', params: { id: student.id } })}
            hitSlop={12}
            style={styles.iconButton}
          >
            <Ionicons name="pencil" size={16} color={Colors.textSecondary} />
          </Pressable>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(40).springify().damping(16)}>
          <GlassCard onPress={handleTogglePause} style={styles.statusCard}>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusIconBadge,
                  { backgroundColor: student.isActive ? Colors.successDim : Colors.warningDim },
                ]}
              >
                <Ionicons
                  name={student.isActive ? 'play' : 'pause'}
                  size={16}
                  color={student.isActive ? Colors.success : Colors.warning}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.statusTitle}>{student.isActive ? 'Active Tuition' : 'Paused'}</Text>
                <Text style={styles.statusSubtitle}>
                  {student.isActive ? 'Tap to pause this tuition' : 'Tap to resume this tuition'}
                </Text>
              </View>
            </View>
          </GlassCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(80).springify().damping(16)} style={styles.statPillRow}>
          <StatPill color={Colors.success} label="Taught" value={historyStats.month.taught} />
          <StatPill color={Colors.warning} label="Skipped" value={historyStats.month.skipped} />
          <StatPill color={Colors.danger} label="Cancelled" value={historyStats.month.cancelled} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).springify().damping(16)}>
          <GlassCard style={styles.historyCard}>
            <Text style={styles.historyTitle}>ATTENDANCE HISTORY</Text>
            <HistoryRow label="This Month" taught={historyStats.month.taught} missing={historyStats.month.missing} />
            <View style={styles.historyDivider} />
            <HistoryRow label="This Year" taught={historyStats.year.taught} missing={historyStats.year.missing} />
            <View style={styles.historyDivider} />
            <HistoryRow label="Lifetime" taught={historyStats.lifetime.taught} missing={historyStats.lifetime.missing} />
          </GlassCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(180).springify().damping(16)}>
          <GlassCard padded={false} style={styles.calendarCard}>
            <View style={styles.calendarInner}>
              <Calendar
                current={toDateKey(viewedMonth)}
                onMonthChange={(month) => {
                  setViewedMonth(new Date(month.year, month.month - 1, 1));
                }}
                markingType="custom"
                markedDates={markedDates}
                onDayPress={handleDayPress}
                onDayLongPress={handleDayLongPress}
                theme={{
                  backgroundColor: 'transparent',
                  calendarBackground: 'transparent',
                  textSectionTitleColor: Colors.textMuted,
                  dayTextColor: Colors.textPrimary,
                  textDisabledColor: Colors.textMuted,
                  todayTextColor: Colors.secondary,
                  monthTextColor: Colors.textPrimary,
                  arrowColor: Colors.primary,
                  textDayFontFamily: Fonts.medium,
                  textMonthFontFamily: Fonts.displaySemibold,
                  textDayHeaderFontFamily: Fonts.semibold,
                  textDayFontSize: 14,
                  textMonthFontSize: 16,
                  textDayHeaderFontSize: 11,
                }}
              />
            </View>
          </GlassCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(220)} style={styles.legend}>
          {STATUS_CYCLE_ORDER.map((status) => (
            <View key={status} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: STATUS_META[status].color }]} />
              <Text style={styles.legendText}>{STATUS_META[status].label}</Text>
            </View>
          ))}
        </Animated.View>

        <Text style={styles.hint}>Tap a date to cycle status · long-press to clear</Text>

        <Animated.View entering={FadeInDown.delay(260).springify().damping(16)}>
          <GlassCard onPress={handleGenerateReport} style={styles.reportButtonCard}>
            <View style={styles.reportButtonRow}>
              <View style={styles.reportButtonIconBadge}>
                <Ionicons name="document-text" size={18} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.reportButtonLabel}>Monthly Report</Text>
                <Text style={styles.reportButtonSub}>
                  {viewedMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </Text>
              </View>
              <View style={styles.reportButtonAction}>
                <Text style={styles.reportButtonActionText}>Generate</Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </View>
            </View>
          </GlassCard>
        </Animated.View>

        <Pressable onPress={handleDelete} hitSlop={8} style={styles.deleteLink}>
          <Text style={styles.deleteLinkText}>Remove this tuition</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function StatPill({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <View style={styles.statPill}>
      <View style={[styles.statPillDot, { backgroundColor: color }]} />
      <Text style={styles.statPillValue}>{value}</Text>
      <Text style={styles.statPillLabel}>{label}</Text>
    </View>
  );
}

function HistoryRow({ label, taught, missing }: { label: string; taught: number; missing: number }) {
  return (
    <View style={styles.historyRow}>
      <Text style={styles.historyLabel}>{label}</Text>
      <View style={styles.historyNumbers}>
        <View style={styles.historyStat}>
          <Text style={[styles.historyValue, { color: Colors.success }]}>{taught}</Text>
          <Text style={styles.historyStatLabel}>Taught</Text>
        </View>
        <View style={styles.historyStat}>
          <Text style={[styles.historyValue, { color: Colors.warning }]}>{missing}</Text>
          <Text style={styles.historyStatLabel}>Missing</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  loadingText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.medium,
  },
  notFoundText: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 16,
  },
  backLink: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  backLinkText: {
    color: Colors.primary,
    fontFamily: Fonts.semibold,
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
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
  },
  headerName: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontFamily: Fonts.displayBold,
  },
  headerMeta: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontFamily: Fonts.regular,
    marginTop: 2,
  },
  statusCard: {
    marginBottom: Spacing.md,
    paddingVertical: 14,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  statusIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 14,
  },
  statusSubtitle: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 12,
    marginTop: 1,
  },
  statPillRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  statPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  statPillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statPillValue: {
    color: Colors.textPrimary,
    fontFamily: Fonts.displayBold,
    fontSize: 14,
  },
  statPillLabel: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 11,
  },
  calendarCard: {
    marginBottom: Spacing.md,
  },
  historyCard: {
    marginBottom: Spacing.md,
  },
  historyTitle: {
    color: Colors.textMuted,
    fontFamily: Fonts.semibold,
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  historyLabel: {
    color: Colors.textPrimary,
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
  historyNumbers: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  historyStat: {
    alignItems: 'flex-end',
    minWidth: 52,
  },
  historyValue: {
    fontFamily: Fonts.displayBold,
    fontSize: 16,
  },
  historyStatLabel: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 10,
    marginTop: 1,
  },
  historyDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  calendarInner: {
    padding: 10,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 12,
  },
  hint: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 12,
    textAlign: 'center',
  },
  reportButtonCard: {
    marginTop: Spacing.xl,
  },
  reportButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  reportButtonIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportButtonLabel: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
  },
  reportButtonSub: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 12,
    marginTop: 2,
  },
  reportButtonAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  reportButtonActionText: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 12,
  },
  deleteLink: {
    alignItems: 'center',
    marginTop: Spacing.xl,
    paddingVertical: Spacing.sm,
  },
  deleteLinkText: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
});
