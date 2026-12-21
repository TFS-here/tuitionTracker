import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AttendanceStrip,
  Avatar,
  Badge,
  Card,
  EmptyState,
  Header,
  Input,
  Screen,
  SectionHeader,
  SegmentedControl,
  StatusDot,
} from '../../components/ui';
import StudentListItem from '../../components/students/StudentListItem';
import { useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { getGroupMonthlySummary, getStudentMonthPayment } from '../../utils/ledger';
import { formatMoney, formatSchedule } from '../../utils/format';
import { WEEKDAY_SHORT_NAMES } from '../../utils/date';
import { AttendanceStatus, StudentGroup } from '../../types';
import { Colors, Elevation, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

type ListMode = 'individual' | 'group';
type DuesFilter = 'all' | 'pending';

const MODE_OPTIONS = [
  { value: 'individual' as ListMode, label: 'Individual' },
  { value: 'group' as ListMode, label: 'Groups' },
];

export default function StudentsScreen() {
  const router = useRouter();
  const {
    students,
    groups,
    groupStudents,
    attendance,
    groupAttendance,
    payments,
    loading,
  } = useTuition();
  const { currencySymbol } = useSettings();

  const [mode, setMode] = useState<ListMode>('individual');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<DuesFilter>('all');

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const openAddStudent = () => router.push('/modals/student-form');
  const openAddGroup = () => router.push('/modals/group-form');
  const openStudent = (id: string) => router.push(`/student/${id}`);
  const openGroup = (id: string) => router.push(`/group/${id}`);

  const studentRecentMap = useMemo(() => {
    const map: Record<string, AttendanceStatus[]> = {};
    [...attendance]
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((record) => {
        if (!map[record.studentId]) map[record.studentId] = [];
        map[record.studentId].push(record.status);
      });
    return map;
  }, [attendance]);

  const groupRecentMap = useMemo(() => {
    const map: Record<string, AttendanceStatus[]> = {};
    [...groupAttendance]
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((record) => {
        if (!map[record.groupId]) map[record.groupId] = [];
        map[record.groupId].push(record.status);
      });
    return map;
  }, [groupAttendance]);

  const studentPaymentStatusMap = useMemo(() => {
    const map: Record<string, 'paid' | 'pending' | null> = {};
    students.forEach((student) => {
      const { amount, isPaid } = getStudentMonthPayment(
        student,
        attendance,
        payments,
        currentYear,
        currentMonth
      );
      if (amount <= 0) map[student.id] = null;
      else map[student.id] = isPaid ? 'paid' : 'pending';
    });
    return map;
  }, [students, attendance, payments, currentYear, currentMonth]);

  const groupSummaryMap = useMemo(() => {
    const map: Record<
      string,
      { monthlyTotal: number; paidCount: number; dueCount: number; hasPending: boolean }
    > = {};
    groups.forEach((group) => {
      const summary = getGroupMonthlySummary(
        group,
        groupStudents,
        groupAttendance,
        payments,
        currentYear,
        currentMonth
      );
      map[group.id] = {
        monthlyTotal: summary.monthlyTotal,
        paidCount: summary.paidCount,
        dueCount: summary.dueCount,
        hasPending: summary.hasPending,
      };
    });
    return map;
  }, [groups, groupStudents, groupAttendance, payments, currentYear, currentMonth]);

  const normalizedSearch = search.trim().toLowerCase();

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      if (filter === 'pending' && studentPaymentStatusMap[student.id] !== 'pending') {
        return false;
      }
      if (!normalizedSearch) return true;
      return (
        student.name.toLowerCase().includes(normalizedSearch) ||
        student.subject.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [students, filter, studentPaymentStatusMap, normalizedSearch]);

  const activeStudents = filteredStudents.filter((s) => s.isActive);
  const pausedStudents = filteredStudents.filter((s) => !s.isActive);

  const filteredGroups = useMemo(() => {
    return groups.filter((group) => {
      if (filter === 'pending' && !groupSummaryMap[group.id]?.hasPending) {
        return false;
      }
      if (!normalizedSearch) return true;
      return (
        group.name.toLowerCase().includes(normalizedSearch) ||
        group.subject.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [groups, filter, groupSummaryMap, normalizedSearch]);

  const activeGroups = filteredGroups.filter((g) => g.isActive);
  const pausedGroups = filteredGroups.filter((g) => !g.isActive);

  const pendingCount =
    mode === 'individual'
      ? students.filter((s) => studentPaymentStatusMap[s.id] === 'pending').length
      : groups.filter((g) => groupSummaryMap[g.id]?.hasPending).length;

  const hasSourceItems = mode === 'individual' ? students.length > 0 : groups.length > 0;
  const hasActiveFilters = normalizedSearch.length > 0 || filter !== 'all';

  const countLabel = loading
    ? undefined
    : mode === 'individual'
      ? `${students.length} ${students.length === 1 ? 'student' : 'students'}`
      : `${groups.length} ${groups.length === 1 ? 'group' : 'groups'}`;

  return (
    <View style={styles.root}>
      <Screen scroll bottomPadding={96}>
        <Header title="Students" subtitle={countLabel} serif />

        <SegmentedControl
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          style={styles.segment}
        />

        {hasSourceItems ? (
          <View style={styles.controls}>
            <Input
              value={search}
              onChangeText={setSearch}
              placeholder={
                mode === 'individual' ? 'Search by name or subject' : 'Search groups or subject'
              }
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              rightSlot={
                search.length > 0 ? (
                  <Pressable onPress={() => setSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color={Colors.textTertiary} />
                  </Pressable>
                ) : (
                  <Ionicons name="search-outline" size={17} color={Colors.textTertiary} />
                )
              }
            />

            <View style={styles.filterRow}>
              <Pressable
                onPress={() => setFilter('all')}
                style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
                  All
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setFilter('pending')}
                style={[styles.filterChip, filter === 'pending' && styles.filterChipPending]}
              >
                <StatusDot
                  color={pendingCount > 0 ? Colors.brass : Colors.textTertiary}
                  size={6}
                />
                <Text
                  style={[
                    styles.filterText,
                    filter === 'pending' && styles.filterTextPending,
                  ]}
                >
                  Pending dues{pendingCount > 0 ? ` (${pendingCount})` : ''}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {mode === 'individual' ? (
          !loading && students.length === 0 ? (
            <Card padded={false}>
              <EmptyState
                icon="person-add-outline"
                title="No students yet"
                subtitle="Add your first student with their subject, rate, and schedule."
                actionLabel="Add student"
                onActionPress={openAddStudent}
              />
            </Card>
          ) : filteredStudents.length === 0 && hasActiveFilters ? (
            <Card padded={false}>
              <EmptyState
                icon="search-outline"
                title="No matching students"
                subtitle="Try a different search or clear your filter."
                actionLabel="Clear filters"
                onActionPress={() => {
                  setSearch('');
                  setFilter('all');
                }}
              />
            </Card>
          ) : (
            <>
              {activeStudents.length > 0 ? (
                <View style={styles.groupBlock}>
                  <SectionHeader title={`Active (${activeStudents.length})`} />
                  {activeStudents.map((student) => (
                    <StudentListItem
                      key={student.id}
                      student={student}
                      recentStatuses={studentRecentMap[student.id]}
                      paymentStatus={studentPaymentStatusMap[student.id]}
                      onPress={() => openStudent(student.id)}
                    />
                  ))}
                </View>
              ) : null}

              {pausedStudents.length > 0 ? (
                <View style={styles.groupBlock}>
                  <SectionHeader title={`Paused (${pausedStudents.length})`} />
                  {pausedStudents.map((student) => (
                    <StudentListItem
                      key={student.id}
                      student={student}
                      recentStatuses={studentRecentMap[student.id]}
                      paymentStatus={studentPaymentStatusMap[student.id]}
                      onPress={() => openStudent(student.id)}
                    />
                  ))}
                </View>
              ) : null}
            </>
          )
        ) : !loading && groups.length === 0 ? (
          <Card padded={false}>
            <EmptyState
              icon="people-outline"
              title="No groups yet"
              subtitle="Create a group batch with a shared schedule and monthly fee."
              actionLabel="Create group"
              onActionPress={openAddGroup}
            />
          </Card>
        ) : filteredGroups.length === 0 && hasActiveFilters ? (
          <Card padded={false}>
            <EmptyState
              icon="search-outline"
              title="No matching groups"
              subtitle="Try a different search or clear your filter."
              actionLabel="Clear filters"
              onActionPress={() => {
                setSearch('');
                setFilter('all');
              }}
            />
          </Card>
        ) : (
          <>
            {activeGroups.length > 0 ? (
              <View style={styles.groupBlock}>
                <SectionHeader title={`Active (${activeGroups.length})`} />
                {activeGroups.map((group) => (
                  <GroupCard
                    key={group.id}
                    group={group}
                    summary={groupSummaryMap[group.id]}
                    recentStatuses={groupRecentMap[group.id] ?? []}
                    currencySymbol={currencySymbol}
                    onPress={() => openGroup(group.id)}
                  />
                ))}
              </View>
            ) : null}

            {pausedGroups.length > 0 ? (
              <View style={styles.groupBlock}>
                <SectionHeader title={`Paused (${pausedGroups.length})`} />
                {pausedGroups.map((group) => (
                  <GroupCard
                    key={group.id}
                    group={group}
                    summary={groupSummaryMap[group.id]}
                    recentStatuses={groupRecentMap[group.id] ?? []}
                    currencySymbol={currencySymbol}
                    onPress={() => openGroup(group.id)}
                  />
                ))}
              </View>
            ) : null}
          </>
        )}
      </Screen>

      <Pressable
        onPress={mode === 'individual' ? openAddStudent : openAddGroup}
        accessibilityRole="button"
        accessibilityLabel={mode === 'individual' ? 'Add student' : 'Create group'}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
      >
        <Ionicons name="add" size={24} color={Colors.textPrimary} />
      </Pressable>
    </View>
  );
}

function GroupCard({
  group,
  summary,
  recentStatuses,
  currencySymbol,
  onPress,
}: {
  group: StudentGroup;
  summary?: { monthlyTotal: number; paidCount: number; dueCount: number; hasPending: boolean };
  recentStatuses: AttendanceStatus[];
  currencySymbol: string;
  onPress: () => void;
}) {
  const todayWeekday = new Date().getDay();
  const sortedDays = [...group.scheduleDays].sort((a, b) => a - b);
  const fallbackSchedule = formatSchedule(group);
  const monthlyTotal = summary?.monthlyTotal ?? 0;
  const dueCount = summary?.dueCount ?? 0;
  const paidCount = summary?.paidCount ?? 0;

  return (
    <Card
      onPress={onPress}
      padded={false}
      style={[styles.groupCard, !group.isActive && styles.cardInactive]}
    >
      <View style={styles.topSection}>
        <Avatar name={group.name} color={group.color} size={40} icon="people-outline" />

        <View style={styles.mainCopy}>
          <View style={styles.nameRow}>
            <Text style={styles.groupName} numberOfLines={1}>
              {group.name}
            </Text>
            <View style={styles.rateWrap}>
              <Text style={styles.rate}>
                {formatMoney(monthlyTotal, currencySymbol)}
                <Text style={styles.rateSuffix}>/mo</Text>
              </Text>
              <Ionicons name="chevron-forward" size={15} color={Colors.textTertiary} />
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.groupMeta} numberOfLines={1}>
              {group.subject} · {group.memberIds.length}{' '}
              {group.memberIds.length === 1 ? 'member' : 'members'}
            </Text>
            {!group.isActive ? (
              <Badge
                label="Paused"
                color={Colors.statusMutualSkipped}
                backgroundColor={Colors.statusMutualSkippedSurface}
                style={styles.pausedBadge}
              />
            ) : dueCount > 0 ? (
              <View style={styles.paymentChip}>
                <StatusDot
                  color={paidCount === dueCount ? Colors.statusTaught : Colors.brass}
                  size={6}
                />
                <Text
                  style={[
                    styles.paymentText,
                    { color: paidCount === dueCount ? Colors.statusTaught : Colors.brass },
                  ]}
                >
                  {paidCount}/{dueCount} paid
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.bottomRow}>
        <View style={styles.daysRow}>
          {sortedDays.length > 0 ? (
            sortedDays.map((day, idx) => {
              const isToday = day === todayWeekday && group.isActive;
              return (
                <React.Fragment key={day}>
                  {idx > 0 ? <Text style={styles.dayDot}>·</Text> : null}
                  <Text style={[styles.dayText, isToday && styles.dayToday]}>
                    {WEEKDAY_SHORT_NAMES[day]}
                  </Text>
                </React.Fragment>
              );
            })
          ) : (
            <Text style={styles.dayText}>{fallbackSchedule ?? 'No schedule'}</Text>
          )}
        </View>

        {recentStatuses.length > 0 ? (
          <AttendanceStrip statuses={recentStatuses} slots={5} size={6} />
        ) : (
          <Text style={styles.noClasses}>No records</Text>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  segment: {
    marginBottom: Spacing.md,
  },
  controls: {
    gap: Spacing.sm + 2,
    marginBottom: Spacing.xl,
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primarySurface,
    borderColor: Colors.primary,
  },
  filterChipPending: {
    backgroundColor: Colors.brassSurface,
    borderColor: Colors.brass,
  },
  filterText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  filterTextActive: {
    color: Colors.primary,
  },
  filterTextPending: {
    color: Colors.brass,
  },
  groupBlock: {
    marginBottom: Spacing.md,
  },
  groupCard: {
    marginBottom: Spacing.md,
  },
  cardInactive: {
    opacity: 0.72,
  },
  topSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  mainCopy: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  groupName: {
    flex: 1,
    fontFamily: Fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textPrimary,
  },
  rateWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  rate: {
    fontFamily: Fonts.monoMedium,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  rateSuffix: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  groupMeta: {
    flex: 1,
    ...Typography.caption,
  },
  pausedBadge: {
    paddingVertical: 2,
    paddingHorizontal: Spacing.sm,
  },
  paymentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  paymentText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  daysRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    flex: 1,
  },
  dayText: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textTertiary,
  },
  dayToday: {
    fontFamily: Fonts.monoMedium,
    color: Colors.primary,
  },
  dayDot: {
    fontSize: 11,
    color: Colors.border,
  },
  noClasses: {
    ...Typography.micro,
    fontSize: 11,
  },
  fab: {
    position: 'absolute',
    right: Spacing.page,
    bottom: Spacing.page,
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    ...Elevation.card,
  },
  fabPressed: {
    backgroundColor: Colors.primaryPressed,
    transform: [{ scale: 0.96 }],
  },
});
