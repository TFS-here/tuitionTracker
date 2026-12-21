import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Card, EmptyState, ListRow, SectionHeader, StatusDot } from '../ui';
import { useTuition } from '../../context/TuitionContext';
import { AttendanceStatus } from '../../types';
import { STATUS_META, getNextStatus } from '../../utils/attendance';
import { formatTimeLabel, toDateKey } from '../../utils/date';
import { Colors, Fonts, Spacing } from '../../constants/theme';

interface TodayItem {
  key: string;
  kind: 'student' | 'group';
  id: string;
  name: string;
  subtitle: string;
  sortTime: string;
  status: AttendanceStatus | undefined;
}

export default function TodayClasses() {
  const {
    students,
    groups,
    attendance,
    groupAttendance,
    setAttendanceStatus,
    setGroupAttendanceStatus,
  } = useTuition();

  const todayKey = toDateKey(new Date());
  const todayWeekday = new Date().getDay();
  const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  const hasAnySchedule =
    students.some((s) => s.scheduleDays.length > 0) ||
    groups.some((group) => group.scheduleDays.length > 0);

  const items: TodayItem[] = [
    ...students
      .filter((s) => s.isActive && s.scheduleDays.includes(todayWeekday))
      .map((student) => {
        const record = attendance.find(
          (a) => a.studentId === student.id && a.date === todayKey
        );
        const time = student.scheduleTimes?.[String(todayWeekday)];
        return {
          key: `student-${student.id}`,
          kind: 'student' as const,
          id: student.id,
          name: student.name,
          subtitle: [time ? formatTimeLabel(time) : null, student.subject]
            .filter(Boolean)
            .join(' · '),
          sortTime: time ?? '99:99',
          status: record?.status,
        };
      }),
    ...groups
      .filter((group) => group.isActive && group.scheduleDays.includes(todayWeekday))
      .map((group) => {
        const record = groupAttendance.find(
          (item) => item.groupId === group.id && item.date === todayKey
        );
        const time = group.scheduleTimes?.[String(todayWeekday)];
        return {
          key: `group-${group.id}`,
          kind: 'group' as const,
          id: group.id,
          name: group.name,
          subtitle: [
            time ? formatTimeLabel(time) : null,
            group.subject,
            `${group.memberIds.length} students`,
          ]
            .filter(Boolean)
            .join(' · '),
          sortTime: time ?? '99:99',
          status: record?.status,
        };
      }),
  ].sort((a, b) => {
    if (a.sortTime !== b.sortTime) return a.sortTime < b.sortTime ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  // Highlight the earliest unmarked class today with a subtle left sage bar.
  const nextUnmarkedKey = items.find((item) => !item.status)?.key ?? null;

  const handleCycle = (item: TodayItem) => {
    const next = getNextStatus(item.status);
    if (item.kind === 'student') {
      setAttendanceStatus(item.id, todayKey, next);
    } else {
      setGroupAttendanceStatus(item.id, todayKey, next);
    }
  };

  return (
    <View>
      <View style={styles.headerRow}>
        <SectionHeader title="Today's classes" style={styles.sectionHeader} />
        <Text style={styles.weekday}>{todayLabel}</Text>
      </View>

      <Card padded={false}>
        {!hasAnySchedule ? (
          <EmptyState
            icon="calendar-outline"
            title="No schedule yet"
            subtitle="Add class days to your students to see today's register here."
            style={styles.emptyState}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon="checkmark-circle-outline"
            title="No classes today"
            subtitle="Nothing scheduled on your register for today."
            style={styles.emptyState}
          />
        ) : (
          <View>
            {items.map((item, index) => {
              const meta = item.status ? STATUS_META[item.status] : null;
              const isNext = item.key === nextUnmarkedKey;
              return (
                <View key={item.key} style={styles.rowWrap}>
                  {isNext ? <View pointerEvents="none" style={styles.nextBar} /> : null}
                  <ListRow
                    leading={
                      <StatusDot
                        color={meta ? meta.color : isNext ? Colors.primary : Colors.border}
                        size={8}
                      />
                    }
                    title={item.name}
                    subtitle={isNext ? `${item.subtitle} · Up next` : item.subtitle}
                    trailing={
                      <Badge
                        label={meta ? meta.label : 'Mark'}
                        color={meta ? meta.color : isNext ? Colors.primary : Colors.textSecondary}
                        backgroundColor={
                          meta
                            ? meta.dim
                            : isNext
                              ? Colors.primarySurface
                              : Colors.surfaceElevated
                        }
                      />
                    }
                    divider={index < items.length - 1}
                    onPress={() => handleCycle(item)}
                  />
                </View>
              );
            })}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  sectionHeader: {
    marginBottom: 0,
  },
  weekday: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textTertiary,
  },
  rowWrap: {
    position: 'relative',
  },
  nextBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 2.5,
    backgroundColor: Colors.primary,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
    zIndex: 1,
  },
  emptyState: {
    paddingVertical: Spacing.xl,
  },
});
