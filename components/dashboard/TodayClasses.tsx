import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GlassCard from '../ui/GlassCard';
import { useTuition } from '../../context/TuitionContext';
import { AttendanceStatus, Student } from '../../types';
import { STATUS_META, getNextStatus } from '../../utils/attendance';
import { toDateKey } from '../../utils/date';
import { Colors, Fonts, Radius, Spacing } from '../../constants/theme';

export default function TodayClasses() {
  const { students, attendance, setAttendanceStatus } = useTuition();

  const todayKey = toDateKey(new Date());
  const todayWeekday = new Date().getDay();
  const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  const hasAnySchedule = students.some((s) => s.scheduleDays.length > 0);
  const todaysStudents = students.filter((s) => s.isActive && s.scheduleDays.includes(todayWeekday));

  const handlePress = (studentId: string, currentStatus: AttendanceStatus | undefined) => {
    setAttendanceStatus(studentId, todayKey, getNextStatus(currentStatus));
  };

  return (
    <GlassCard style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Today&apos;s Classes</Text>
        <Text style={styles.subtitle}>{todayLabel}</Text>
      </View>

      {!hasAnySchedule ? (
        <View style={styles.emptyState}>
          <Ionicons name="calendar-outline" size={18} color={Colors.textMuted} />
          <Text style={styles.emptyText}>
            Add class days to your students to see today&apos;s schedule here.
          </Text>
        </View>
      ) : todaysStudents.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="checkmark-circle-outline" size={18} color={Colors.textMuted} />
          <Text style={styles.emptyText}>No classes scheduled today — enjoy the break.</Text>
        </View>
      ) : (
        <View style={styles.rows}>
          {todaysStudents.map((student) => {
            const record = attendance.find((a) => a.studentId === student.id && a.date === todayKey);
            return (
              <ClassRow
                key={student.id}
                student={student}
                status={record?.status}
                onPress={() => handlePress(student.id, record?.status)}
              />
            );
          })}
        </View>
      )}
    </GlassCard>
  );
}

function ClassRow({
  student,
  status,
  onPress,
}: {
  student: Student;
  status: AttendanceStatus | undefined;
  onPress: () => void;
}) {
  const meta = status ? STATUS_META[status] : null;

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
        <Text style={styles.subject} numberOfLines={1}>
          {student.subject}
        </Text>
      </View>

      <View
        style={[
          styles.statusBadge,
          { backgroundColor: meta ? meta.dim : Colors.surface, borderColor: meta ? meta.color : Colors.border },
        ]}
      >
        <Text style={[styles.statusBadgeText, { color: meta ? meta.color : Colors.textMuted }]}>
          {meta ? meta.label : 'Mark'}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: Spacing.sm,
  },
  title: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
  },
  subtitle: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 12,
  },
  rows: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts.displayBold,
    fontSize: 14,
  },
  info: {
    flex: 1,
  },
  name: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 13,
  },
  subject: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 11,
    marginTop: 1,
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusBadgeText: {
    fontFamily: Fonts.semibold,
    fontSize: 11,
  },
  emptyState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  emptyText: {
    flex: 1,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
  },
});
