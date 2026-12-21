import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Sheet, StatusDot } from '../ui';
import {
  GroupAttendanceRecord,
  GroupStudent,
  MemberAttendanceStatus,
} from '../../types';
import { STATUS_META } from '../../utils/attendance';
import { toDateKey, toMonthKey } from '../../utils/date';
import {
  cycleMemberAttendanceStatus,
  getMemberMonthAttendanceCounts,
  getMonthAttendanceRecords,
} from '../../utils/groupSheets';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

const NAME_COL_WIDTH = 128;
const DATE_COL_WIDTH = 44;
const TOTAL_COL_WIDTH = 52;

interface GroupAttendanceSheetProps {
  visible: boolean;
  groupName: string;
  members: readonly GroupStudent[];
  records: readonly GroupAttendanceRecord[];
  month: Date;
  onChangeMonth: (next: Date) => void;
  onToggleMember: (date: string, studentId: string, status: MemberAttendanceStatus | null) => void;
  onAddToday: () => void;
  onClose: () => void;
}

function formatDayShort(dateKey: string): { day: string; weekday: string } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    day: String(d).padStart(2, '0'),
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2),
  };
}

export default function GroupAttendanceSheet({
  visible,
  groupName,
  members,
  records,
  month,
  onChangeMonth,
  onToggleMember,
  onAddToday,
  onClose,
}: GroupAttendanceSheetProps) {
  const monthKey = toMonthKey(month);
  const todayKey = toDateKey(new Date());
  const monthLabel = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthRecords = useMemo(
    () => getMonthAttendanceRecords(records, monthKey),
    [records, monthKey]
  );

  const shiftMonth = (delta: number) => {
    onChangeMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  };

  const todayInThisMonth = todayKey.startsWith(monthKey);
  const hasTodayRecord = monthRecords.some((r) => r.date === todayKey);

  return (
    <Sheet visible={visible} onClose={onClose} style={styles.sheetContainer}>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Attendance sheet</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {groupName} · {monthRecords.length} {monthRecords.length === 1 ? 'session' : 'sessions'}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.monthSwitcher}>
        <Pressable onPress={() => shiftMonth(-1)} hitSlop={8} style={styles.monthArrow}>
          <Ionicons name="chevron-back" size={18} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.monthLabel}>{monthLabel}</Text>
        <Pressable onPress={() => shiftMonth(1)} hitSlop={8} style={styles.monthArrow}>
          <Ionicons name="chevron-forward" size={18} color={Colors.textPrimary} />
        </Pressable>
      </View>

      {members.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="people-outline" size={28} color={Colors.textTertiary} />
          <Text style={styles.emptyTitle}>No students in this group</Text>
          <Text style={styles.emptySub}>Add students first to record attendance.</Text>
        </View>
      ) : monthRecords.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="calendar-outline" size={28} color={Colors.textTertiary} />
          <Text style={styles.emptyTitle}>No class dates in {monthLabel}</Text>
          <Text style={styles.emptySub}>
            Tap dates on the group calendar to mark classes, or start with today.
          </Text>
          {todayInThisMonth && !hasTodayRecord ? (
            <Button
              title="Add today's class"
              variant="secondary"
              fullWidth={false}
              onPress={onAddToday}
              style={styles.emptyBtn}
            />
          ) : null}
        </View>
      ) : (
        <View style={styles.matrixFrame}>
          <ScrollView
            style={styles.verticalScroll}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            <View style={styles.tableWrap}>
              {/* Sticky-feel Name column */}
              <View style={styles.fixedLeft}>
                <View style={[styles.headerCell, styles.nameHeader]}>
                  <Text style={styles.headerText}>Student</Text>
                </View>
                {members.map((member, rowIdx) => (
                  <View
                    key={member.id}
                    style={[
                      styles.nameCell,
                      rowIdx % 2 === 1 && styles.zebraRow,
                      rowIdx < members.length - 1 && styles.rowDivider,
                    ]}
                  >
                    <Text style={styles.memberName} numberOfLines={1}>
                      {member.name}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Horizontally scrollable date columns + totals */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled
              >
                <View>
                  <View style={styles.flexRow}>
                    {monthRecords.map((record) => {
                      const { day, weekday } = formatDayShort(record.date);
                      const meta = STATUS_META[record.status];
                      const isToday = record.date === todayKey;
                      return (
                        <View
                          key={record.date}
                          style={[
                            styles.headerCell,
                            styles.dateHeader,
                            isToday && styles.todayHeaderHighlight,
                          ]}
                        >
                          <Text style={styles.weekdayText}>{weekday}</Text>
                          <Text style={[styles.dayText, isToday && styles.todayText]}>{day}</Text>
                          <StatusDot color={meta.color} size={6} />
                        </View>
                      );
                    })}
                    <View style={[styles.headerCell, styles.totalHeader]}>
                      <Text style={styles.headerText}>P / A</Text>
                    </View>
                  </View>

                  {members.map((member, rowIdx) => {
                    const counts = getMemberMonthAttendanceCounts(monthRecords, member.id);
                    return (
                      <View
                        key={member.id}
                        style={[
                          styles.flexRow,
                          rowIdx % 2 === 1 && styles.zebraRow,
                          rowIdx < members.length - 1 && styles.rowDivider,
                        ]}
                      >
                        {monthRecords.map((record) => {
                          const status = record.memberAttendance?.[member.id];
                          const next = cycleMemberAttendanceStatus(status);
                          const isPresent = status === 'present';
                          const isAbsent = status === 'absent';
                          return (
                            <Pressable
                              key={record.date}
                              onPress={() => onToggleMember(record.date, member.id, next)}
                              accessibilityRole="button"
                              accessibilityLabel={`${member.name} ${record.date} ${status ?? 'not taken'}`}
                              style={({ pressed }) => [
                                styles.statusCellWrap,
                                pressed && styles.cellPressed,
                              ]}
                            >
                              <View
                                style={[
                                  styles.statusPill,
                                  isPresent && styles.presentPill,
                                  isAbsent && styles.absentPill,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.statusChar,
                                    isPresent && styles.presentChar,
                                    isAbsent && styles.absentChar,
                                  ]}
                                >
                                  {isPresent ? 'P' : isAbsent ? 'A' : '–'}
                                </Text>
                              </View>
                            </Pressable>
                          );
                        })}
                        <View style={styles.totalCell}>
                          <Text style={styles.totalText}>
                            <Text style={styles.presentChar}>{counts.present}</Text>
                            <Text style={styles.slashText}>/</Text>
                            <Text style={counts.absent > 0 ? styles.absentChar : styles.mutedNum}>
                              {counts.absent}
                            </Text>
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </ScrollView>
        </View>
      )}

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.miniSwatch, styles.presentPill]}>
            <Text style={[styles.miniSwatchText, styles.presentChar]}>P</Text>
          </View>
          <Text style={styles.legendText}>Present</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.miniSwatch, styles.absentPill]}>
            <Text style={[styles.miniSwatchText, styles.absentChar]}>A</Text>
          </View>
          <Text style={styles.legendText}>Absent</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={styles.miniSwatch}>
            <Text style={styles.miniSwatchText}>–</Text>
          </View>
          <Text style={styles.legendText}>Not taken</Text>
        </View>
      </View>
      <Text style={styles.hint}>Tap any cell to cycle attendance status</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    maxHeight: '88%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...Typography.h1,
    fontFamily: Fonts.serifMedium,
  },
  subtitle: {
    ...Typography.caption,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.xs,
    height: 42,
  },
  monthArrow: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontFamily: Fonts.semibold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  matrixFrame: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
    maxHeight: 380,
  },
  verticalScroll: {
    flexGrow: 0,
  },
  tableWrap: {
    flexDirection: 'row',
  },
  fixedLeft: {
    width: NAME_COL_WIDTH,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    backgroundColor: Colors.surface,
    zIndex: 1,
  },
  flexRow: {
    flexDirection: 'row',
  },
  headerCell: {
    height: 52,
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSunken,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  nameHeader: {
    paddingHorizontal: Spacing.md,
  },
  dateHeader: {
    width: DATE_COL_WIDTH,
    alignItems: 'center',
    gap: 2,
  },
  todayHeaderHighlight: {
    backgroundColor: Colors.primarySurface,
  },
  totalHeader: {
    width: TOTAL_COL_WIDTH,
    alignItems: 'center',
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
  },
  headerText: {
    ...Typography.micro,
    color: Colors.textSecondary,
    fontFamily: Fonts.semibold,
  },
  weekdayText: {
    fontFamily: Fonts.medium,
    fontSize: 10,
    color: Colors.textTertiary,
  },
  dayText: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  todayText: {
    color: Colors.primary,
  },
  nameCell: {
    height: 46,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  memberName: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  zebraRow: {
    backgroundColor: 'rgba(239, 233, 222, 0.025)',
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  statusCellWrap: {
    width: DATE_COL_WIDTH,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellPressed: {
    opacity: 0.7,
  },
  statusPill: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presentPill: {
    backgroundColor: Colors.statusTaughtSurface,
    borderColor: Colors.statusTaught,
  },
  absentPill: {
    backgroundColor: Colors.statusTeacherCancelledSurface,
    borderColor: Colors.statusTeacherCancelled,
  },
  statusChar: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    color: Colors.textTertiary,
  },
  presentChar: {
    color: Colors.statusTaught,
  },
  absentChar: {
    color: Colors.statusTeacherCancelled,
  },
  mutedNum: {
    color: Colors.textTertiary,
  },
  slashText: {
    color: Colors.textTertiary,
    fontSize: 11,
  },
  totalCell: {
    width: TOTAL_COL_WIDTH,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
  },
  totalText: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  emptyTitle: {
    ...Typography.bodyMedium,
    marginTop: Spacing.xs,
  },
  emptySub: {
    ...Typography.caption,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: Spacing.sm,
    height: 40,
    paddingHorizontal: Spacing.lg,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    marginTop: Spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  miniSwatch: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniSwatchText: {
    fontFamily: Fonts.monoMedium,
    fontSize: 10,
    color: Colors.textTertiary,
  },
  legendText: {
    ...Typography.micro,
    color: Colors.textSecondary,
  },
  hint: {
    ...Typography.micro,
    textAlign: 'center',
    color: Colors.textTertiary,
    marginTop: Spacing.xs,
  },
});
