import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Calendar } from 'react-native-calendars';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Header,
  ListRow,
  Screen,
  SectionHeader,
  SplitBar,
  StatusDot,
} from '../../components/ui';
import { useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { useObjections } from '../../context/ObjectionsContext';
import { AttendanceRecord, Student } from '../../types';
import {
  WEEKDAY_SHORT_NAMES,
  formatTimeLabel,
  isSameMonth,
  isSameYear,
  toDateKey,
} from '../../utils/date';
import { formatMoney, formatRate, formatSchedule, formatWeeklySchedule } from '../../utils/format';
import { computeStudentEarningsForMonth } from '../../utils/earnings';
import { generateAndShareMonthlyReport } from '../../utils/report';
import { STATUS_CYCLE_ORDER, STATUS_META, getNextStatus } from '../../utils/attendance';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

function summarizeAttendance(records: AttendanceRecord[]) {
  const taught = records.filter((a) => a.status === 'taught').length;
  const studentCancelled = records.filter((a) => a.status === 'studentCancelled').length;
  const teacherCancelled = records.filter((a) => a.status === 'teacherCancelled').length;
  const mutualSkipped = records.filter((a) => a.status === 'mutualSkipped').length;
  return {
    taught,
    studentCancelled,
    teacherCancelled,
    mutualSkipped,
    missing: teacherCancelled + mutualSkipped,
  };
}

function getNextClassLabel(student: Student): string {
  if (!student.isActive || student.scheduleDays.length === 0) return '—';
  const today = new Date();
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const weekday = candidate.getDay();
    if (!student.scheduleDays.includes(weekday)) continue;
    const time = student.scheduleTimes?.[String(weekday)];
    if (offset === 0) return time ? formatTimeLabel(time) : 'Today';
    return WEEKDAY_SHORT_NAMES[weekday];
  }
  return '—';
}

export default function StudentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [viewedMonth, setViewedMonth] = useState(() => new Date());
  const [exportingMonthlyReport, setExportingMonthlyReport] = useState(false);
  const router = useRouter();
  const {
    students,
    attendance,
    loading,
    setAttendanceStatus,
    clearAttendanceStatus,
    removeStudent,
    updateStudent,
    revokeViewerAccess,
  } = useTuition();
  const { currencySymbol } = useSettings();
  const { objections } = useObjections();

  const student = students.find((s) => s.id === id);

  const studentAttendance = useMemo(
    () => attendance.filter((a) => a.studentId === id),
    [attendance, id]
  );

  const studentObjectionCount = useMemo(
    () => objections.filter((item) => item.studentId === id).length,
    [objections, id]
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

  const todayKey = toDateKey(new Date());

  const markedDates = useMemo(() => {
    const marks: Record<string, any> = {};
    studentAttendance.forEach((record) => {
      const meta = STATUS_META[record.status];
      const isToday = record.date === todayKey;
      marks[record.date] = {
        marked: true,
        dotColor: meta.color,
        customStyles: {
          container: {
            borderRadius: Radius.sm,
            borderWidth: isToday ? 1 : 0,
            borderColor: isToday ? Colors.primary : 'transparent',
            backgroundColor: 'transparent',
          },
          text: {
            color: Colors.textPrimary,
            fontFamily: Fonts.medium,
          },
        },
      };
    });

    if (!marks[todayKey]) {
      marks[todayKey] = {
        customStyles: {
          container: {
            borderRadius: Radius.sm,
            borderWidth: 1,
            borderColor: Colors.primary,
            backgroundColor: 'transparent',
          },
          text: {
            color: Colors.textPrimary,
            fontFamily: Fonts.semibold,
          },
        },
      };
    }

    return marks;
  }, [studentAttendance, todayKey]);

  const thisMonthEarnings = useMemo(() => {
    if (!student) return 0;
    const now = new Date();
    return computeStudentEarningsForMonth(student, studentAttendance, now.getFullYear(), now.getMonth());
  }, [student, studentAttendance]);

  const attendancePercent = useMemo(() => {
    const m = historyStats.month;
    const total = m.taught + m.studentCancelled + m.teacherCancelled + m.mutualSkipped;
    if (total === 0) return '—';
    return `${Math.round(((m.taught + m.studentCancelled) / total) * 100)}%`;
  }, [historyStats.month]);

  if (!loading && !student) {
    return (
      <Screen safeBottom>
        <Header title="Student" onBack={() => router.back()} />
        <Card padded={false}>
          <EmptyState
            icon="person-outline"
            title="Student not found"
            subtitle="This student record may have been removed."
            actionLabel="Go back"
            onActionPress={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (loading || !student) {
    return (
      <Screen animate={false} contentContainerStyle={styles.centered}>
        <ActivityIndicator size="small" color={Colors.textTertiary} />
        <Text style={styles.loadingText}>Loading…</Text>
      </Screen>
    );
  }

  const handleDayPress = (day: { dateString: string }) => {
    const existing = attendanceByDate[day.dateString];
    setAttendanceStatus(student.id, day.dateString, getNextStatus(existing?.status));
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
    if (exportingMonthlyReport) return;
    setExportingMonthlyReport(true);
    try {
      const amountDue = computeStudentEarningsForMonth(
        student,
        studentAttendance,
        viewedMonth.getFullYear(),
        viewedMonth.getMonth()
      );
      await generateAndShareMonthlyReport(
        student,
        viewedMonth,
        studentAttendance,
        amountDue,
        currencySymbol
      );
    } catch (error) {
      console.error('Report error:', error);
      Alert.alert(
        'Export failed',
        error instanceof Error && error.message
          ? error.message
          : 'Could not generate report. Please try again.'
      );
    } finally {
      setExportingMonthlyReport(false);
    }
  };

  const handleRevokeShare = () => {
    if (!student.viewerEmail) return;
    Alert.alert(
      'Stop sharing?',
      `${student.viewerEmail} will immediately lose access to ${student.name}'s record.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop sharing',
          style: 'destructive',
          onPress: async () => {
            try {
              await revokeViewerAccess(student.id);
            } catch (error) {
              Alert.alert(
                'Could not revoke',
                error instanceof Error ? error.message : 'Please try again.'
              );
            }
          },
        },
      ]
    );
  };

  const scheduleMeta = [
    student.subject,
    formatRate(student, currencySymbol),
    formatSchedule(student) || null,
  ]
    .filter(Boolean)
    .join(' · ');

  const weeklySchedule = formatWeeklySchedule(student);

  return (
    <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
      <Header
        title={student.name}
        subtitle={scheduleMeta}
        serif
        onBack={() => router.back()}
        rightAction={
          <Pressable
            onPress={() =>
              router.push({ pathname: '/modals/student-form', params: { id: student.id } })
            }
            accessibilityRole="button"
            accessibilityLabel="Edit student"
            hitSlop={6}
            style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
          >
            <Ionicons name="pencil-outline" size={18} color={Colors.textPrimary} />
          </Pressable>
        }
      />

      {weeklySchedule ? <Text style={styles.scheduleLine}>{weeklySchedule}</Text> : null}

      <Card padded={false} style={styles.sectionGap}>
        <View style={styles.stripRow}>
          <View style={styles.stripCell}>
            <Text style={styles.statValue}>{formatMoney(thisMonthEarnings, currencySymbol)}</Text>
            <Text style={styles.statLabel}>This month</Text>
          </View>
          <View style={[styles.stripCell, styles.stripBorder]}>
            <Text style={styles.statValue}>{attendancePercent}</Text>
            <Text style={styles.statLabel}>Attendance</Text>
          </View>
          <View style={[styles.stripCell, styles.stripBorder]}>
            <Text style={styles.statValue} numberOfLines={1}>
              {getNextClassLabel(student)}
            </Text>
            <Text style={styles.statLabel}>Next class</Text>
          </View>
        </View>
        <View style={styles.mixBarWrap}>
          <SplitBar
            height={5}
            segments={[
              { value: historyStats.month.taught, color: Colors.statusTaught },
              { value: historyStats.month.studentCancelled, color: Colors.statusStudentCancelled },
              { value: historyStats.month.teacherCancelled, color: Colors.statusTeacherCancelled },
              { value: historyStats.month.mutualSkipped, color: Colors.statusMutualSkipped },
            ]}
          />
        </View>
      </Card>

      <Card padded={false} style={styles.sectionGap}>
        <Calendar
          current={toDateKey(viewedMonth)}
          onMonthChange={(month) => {
            setViewedMonth(new Date(month.year, month.month - 1, 1));
          }}
          markingType="custom"
          markedDates={markedDates}
          onDayPress={handleDayPress}
          onDayLongPress={handleDayLongPress}
          style={styles.calendar}
          theme={{
            backgroundColor: 'transparent',
            calendarBackground: 'transparent',
            textSectionTitleColor: Colors.textTertiary,
            dayTextColor: Colors.textPrimary,
            textDisabledColor: Colors.textTertiary,
            todayTextColor: Colors.primary,
            monthTextColor: Colors.textPrimary,
            arrowColor: Colors.textSecondary,
            textDayFontFamily: Fonts.regular,
            textMonthFontFamily: Fonts.semibold,
            textDayHeaderFontFamily: Fonts.medium,
            textDayFontSize: 14,
            textMonthFontSize: 15,
            textDayHeaderFontSize: 12,
          }}
        />
        <View style={styles.legend}>
          {STATUS_CYCLE_ORDER.map((status) => (
            <View key={status} style={styles.legendItem}>
              <StatusDot color={STATUS_META[status].color} size={8} />
              <Text style={styles.legendText}>{STATUS_META[status].label}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.calendarHint}>Tap a date to cycle status · long-press to clear</Text>
      </Card>

      <SectionHeader title="Attendance history" />
      <Card padded={false} style={styles.sectionGap}>
        <HistoryRow
          label="This month"
          taught={historyStats.month.taught}
          studentCancelled={historyStats.month.studentCancelled}
          missing={historyStats.month.missing}
          divider
        />
        <HistoryRow
          label="This year"
          taught={historyStats.year.taught}
          studentCancelled={historyStats.year.studentCancelled}
          missing={historyStats.year.missing}
          divider
        />
        <HistoryRow
          label="Lifetime"
          taught={historyStats.lifetime.taught}
          studentCancelled={historyStats.lifetime.studentCancelled}
          missing={historyStats.lifetime.missing}
        />
      </Card>

      <SectionHeader title="Reports" />
      <Card padded={false} style={styles.sectionGap}>
        <ListRow
          leading={<Ionicons name="download-outline" size={18} color={Colors.textSecondary} />}
          title={exportingMonthlyReport ? 'Preparing monthly PDF…' : 'Download monthly PDF'}
          subtitle={viewedMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          showChevron={!exportingMonthlyReport}
          divider
          disabled={exportingMonthlyReport}
          onPress={handleGenerateReport}
        />
        <ListRow
          leading={<Ionicons name="document-text-outline" size={18} color={Colors.textSecondary} />}
          title="Yearly report"
          showChevron
          divider
          onPress={() =>
            router.push({ pathname: '/reports', params: { studentId: student.id, view: 'year' } })
          }
        />
        <ListRow
          leading={<Ionicons name="time-outline" size={18} color={Colors.textSecondary} />}
          title="Lifetime report"
          showChevron
          onPress={() =>
            router.push({
              pathname: '/reports',
              params: { studentId: student.id, view: 'lifetime' },
            })
          }
        />
      </Card>

      <SectionHeader title="Status & access" />
      <Card padded={false} style={styles.sectionGap}>
        <ListRow
          leading={
            <Ionicons
              name={student.isActive ? 'pause-circle-outline' : 'play-circle-outline'}
              size={18}
              color={Colors.textSecondary}
            />
          }
          title={student.isActive ? 'Active tuition' : 'Paused tuition'}
          subtitle={student.isActive ? 'Tap to pause this tuition' : 'Tap to resume this tuition'}
          trailing={
            <Badge
              label={student.isActive ? 'Active' : 'Paused'}
              color={student.isActive ? Colors.statusTaught : Colors.statusMutualSkipped}
            />
          }
          divider={Boolean(student.viewerEmail || studentObjectionCount > 0)}
          onPress={handleTogglePause}
        />
        {student.viewerEmail ? (
          <ListRow
            leading={<Ionicons name="share-outline" size={18} color={Colors.textSecondary} />}
            title="Shared access"
            subtitle={student.viewerEmail}
            trailing={
              <Pressable onPress={handleRevokeShare} hitSlop={8}>
                <Text style={styles.stopShareText}>Stop</Text>
              </Pressable>
            }
            divider={studentObjectionCount > 0}
          />
        ) : null}
        {studentObjectionCount > 0 ? (
          <ListRow
            leading={<Ionicons name="chatbubbles-outline" size={18} color={Colors.textSecondary} />}
            title="Objections"
            subtitle={`${studentObjectionCount} ${studentObjectionCount === 1 ? 'thread' : 'threads'} for this student`}
            showChevron
            onPress={() =>
              router.push({ pathname: '/objections', params: { studentId: student.id } })
            }
          />
        ) : null}
      </Card>

      <Button title="Remove this tuition" variant="danger" onPress={handleDelete} />
    </Screen>
  );
}

function HistoryRow({
  label,
  taught,
  studentCancelled,
  missing,
  divider = false,
}: {
  label: string;
  taught: number;
  studentCancelled: number;
  missing: number;
  divider?: boolean;
}) {
  return (
    <View style={[styles.historyRow, divider && styles.historyDivider]}>
      <Text style={styles.historyLabel}>{label}</Text>
      <View style={styles.historyMetrics}>
        <View style={styles.historyMetric}>
          <Text style={[styles.historyValue, { color: Colors.statusTaught }]}>{taught}</Text>
          <Text style={styles.historyMeta}>Taught</Text>
        </View>
        <View style={styles.historyMetric}>
          <Text style={[styles.historyValue, { color: Colors.statusStudentCancelled }]}>
            {studentCancelled}
          </Text>
          <Text style={styles.historyMeta}>SC</Text>
        </View>
        <View style={styles.historyMetric}>
          <Text style={[styles.historyValue, { color: Colors.statusTeacherCancelled }]}>
            {missing}
          </Text>
          <Text style={styles.historyMeta}>Due</Text>
        </View>
      </View>
    </View>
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
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  scheduleLine: {
    ...Typography.caption,
    color: Colors.textTertiary,
    marginTop: -Spacing.sm,
    marginBottom: Spacing.md,
  },
  stripRow: {
    flexDirection: 'row',
  },
  stripCell: {
    flex: 1,
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.md,
  },
  stripBorder: {
    borderLeftWidth: 1,
    borderLeftColor: Colors.borderSubtle,
  },
  mixBarWrap: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
  statValue: {
    fontFamily: Fonts.monoMedium,
    fontSize: 15,
    lineHeight: 20,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    ...Typography.micro,
    marginTop: 2,
  },
  sectionGap: {
    marginBottom: Spacing.xl,
  },
  calendar: {
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  legendText: {
    ...Typography.micro,
    color: Colors.textSecondary,
  },
  calendarHint: {
    ...Typography.micro,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
  },
  historyDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  historyLabel: {
    ...Typography.bodyMedium,
    fontSize: 14,
  },
  historyMetrics: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  historyMetric: {
    alignItems: 'flex-end',
    minWidth: 36,
  },
  historyValue: {
    fontFamily: Fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  historyMeta: {
    ...Typography.micro,
  },
  stopShareText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.statusTeacherCancelled,
  },
});
