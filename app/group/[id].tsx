import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Calendar } from 'react-native-calendars';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Card,
  EmptyState,
  Header,
  Input,
  ListRow,
  Screen,
  SectionHeader,
  SplitBar,
  StatusDot,
} from '../../components/ui';
import GroupAttendanceSheet from '../../components/groups/GroupAttendanceSheet';
import GroupPaymentSheet from '../../components/groups/GroupPaymentSheet';
import { DEFAULT_GRANT_SECTIONS, useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { computeGroupMemberEarningsForMonth } from '../../utils/earnings';
import { STATUS_CYCLE_ORDER, STATUS_META, getNextStatus } from '../../utils/attendance';
import { toDateKey, toMonthKey } from '../../utils/date';
import {
  generateAndShareGroupMemberMonthlyReport,
  generateAndShareGroupMonthlyReport,
} from '../../utils/report';
import { formatMoney } from '../../utils/format';
import { GrantSections } from '../../types';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const {
    groups,
    students,
    groupStudents,
    groupAttendance,
    payments,
    setGroupAttendanceStatus,
    clearGroupAttendanceStatus,
    setGroupMemberAttendance,
    markPaid,
    markPending,
    grantGroupViewerAccess,
    readGroupViewerGrant,
    revokeGroupViewerAccess,
  } = useTuition();
  const { currencySymbol } = useSettings();

  const group = groups.find((item) => item.id === id);
  const [month, setMonth] = useState(() => new Date());
  const [exporting, setExporting] = useState(false);
  const [exportingMemberId, setExportingMemberId] = useState<string | null>(null);
  const [attendanceSheetOpen, setAttendanceSheetOpen] = useState(false);
  const [paymentSheetOpen, setPaymentSheetOpen] = useState(false);
  const [viewerEmail, setViewerEmail] = useState(group?.viewerEmail ?? '');
  const [viewerSections, setViewerSections] = useState<GrantSections>(DEFAULT_GRANT_SECTIONS);
  const [savingShare, setSavingShare] = useState(false);

  const monthKey = toMonthKey(month);
  const todayKey = toDateKey(new Date());

  const members = useMemo(() => {
    return (group?.memberIds ?? [])
      .map((memberId) => {
        const member = groupStudents.find((s) => s.id === memberId);
        if (member) return member;
        const legacy = students.find((s) => s.id === memberId);
        return legacy
          ? {
              id: legacy.id,
              groupId: id,
              name: legacy.name,
              discount: 0,
              isActive: legacy.isActive,
              color: legacy.color,
              createdAt: legacy.createdAt,
              viewerEmail: legacy.viewerEmail,
              subject: legacy.subject,
              rateType: legacy.rateType,
              rate: legacy.rate,
              daysPerWeek: legacy.daysPerWeek,
              daysPerMonth: legacy.daysPerMonth,
            }
          : null;
      })
      .filter((student): student is NonNullable<typeof student> => Boolean(student));
  }, [group?.memberIds, groupStudents, students, id]);

  useEffect(() => {
    setViewerEmail(group?.viewerEmail ?? '');
    if (!group?.viewerEmail) {
      setViewerSections(DEFAULT_GRANT_SECTIONS);
      return;
    }
    readGroupViewerGrant(id)
      .then((grant) => {
        if (grant?.sections) setViewerSections(grant.sections);
      })
      .catch(() => undefined);
  }, [group?.viewerEmail, id, readGroupViewerGrant]);

  const records = useMemo(
    () => groupAttendance.filter((r) => r.groupId === id),
    [groupAttendance, id]
  );

  const memberRows = useMemo(() => {
    if (!group) return [];
    return members.map((student) => {
      const payment = payments.find((p) => p.studentId === student.id && p.month === monthKey);
      const isPaid = Boolean(payment);
      const computed = computeGroupMemberEarningsForMonth(
        group,
        student,
        id,
        records,
        month.getFullYear(),
        month.getMonth()
      );
      const amount = isPaid && payment?.amountPaid !== undefined ? payment.amountPaid : computed;
      return {
        student,
        amount,
        paid: isPaid,
        isLegacy: isPaid && payment?.amountPaid === undefined,
      };
    });
  }, [members, group, id, records, month, payments, monthKey]);

  const totalForMonth = useMemo(
    () => memberRows.reduce((sum, row) => sum + row.amount, 0),
    [memberRows]
  );

  const markedDates = useMemo(() => {
    const marks: Record<string, any> = {};
    records.forEach((r) => {
      const meta = STATUS_META[r.status];
      const isToday = r.date === todayKey;
      marks[r.date] = {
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
  }, [records, todayKey]);

  if (!group) {
    return (
      <Screen safeBottom>
        <Header title="Group" onBack={() => router.back()} />
        <Card padded={false}>
          <EmptyState
            icon="people-outline"
            title="Group not found"
            subtitle="This group batch may have been removed."
            actionLabel="Go back"
            onActionPress={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  const cycle = async (date: string) => {
    const record = records.find((r) => r.date === date);
    if (!record) return setGroupAttendanceStatus(id, date, 'taught');
    return setGroupAttendanceStatus(id, date, getNextStatus(record.status));
  };

  const exportMonthlyReport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await generateAndShareGroupMonthlyReport(
        group,
        members,
        month,
        groupAttendance,
        payments,
        currencySymbol
      );
    } catch (error) {
      console.error('Group monthly report error:', error);
      Alert.alert(
        'Export failed',
        error instanceof Error && error.message
          ? error.message
          : 'Could not generate the monthly PDF. Please try again.'
      );
    } finally {
      setExporting(false);
    }
  };

  const exportMemberMonthlyReport = async (member: (typeof members)[number]) => {
    if (exportingMemberId) return;
    setExportingMemberId(member.id);
    try {
      const paid = payments.some(
        (payment) => payment.studentId === member.id && payment.month === monthKey
      );
      await generateAndShareGroupMemberMonthlyReport(
        group,
        member,
        month,
        groupAttendance,
        paid,
        currencySymbol
      );
    } catch (error) {
      console.error('Member monthly report error:', error);
      Alert.alert(
        'Export failed',
        error instanceof Error && error.message
          ? error.message
          : 'Could not generate this student report. Please try again.'
      );
    } finally {
      setExportingMemberId(null);
    }
  };

  const saveGroupShare = async () => {
    const email = viewerEmail.trim();
    if (!email) return Alert.alert('Email required', 'Enter the viewer email address.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Alert.alert('Invalid email', 'Enter a valid viewer email address.');
    }
    setSavingShare(true);
    try {
      await grantGroupViewerAccess(id, email, viewerSections);
      Alert.alert('Group shared', 'This viewer can now see all students in the group.');
    } catch (error) {
      Alert.alert(
        'Could not share group',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setSavingShare(false);
    }
  };

  const stopGroupShare = () =>
    Alert.alert(
      'Stop sharing?',
      `${group.viewerEmail} will lose access to every student in this group.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop sharing',
          style: 'destructive',
          onPress: async () => {
            try {
              await revokeGroupViewerAccess(id);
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

  const monthLabel = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthSessionCount = records.filter((r) => r.date.startsWith(monthKey)).length;
  const dueMemberRows = memberRows.filter((row) => row.amount > 0);
  const paidMemberCount = dueMemberRows.filter((row) => row.paid).length;

  const handleMarkAllPaid = async (studentIds: string[], targetMonthKey: string) => {
    for (const studentId of studentIds) {
      await markPaid(studentId, targetMonthKey);
    }
  };

  return (
    <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
      <Header
        title={group.name}
        subtitle={`${group.subject} · ${members.length} ${members.length === 1 ? 'member' : 'members'}`}
        serif
        onBack={() => router.back()}
        rightAction={
          <Pressable
            onPress={() => router.push({ pathname: '/modals/group-form', params: { groupId: id } })}
            disabled={members.length >= 20}
            accessibilityRole="button"
            accessibilityLabel="Add student to group"
            hitSlop={6}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.iconButtonPressed,
              members.length >= 20 && styles.disabled,
            ]}
          >
            <Ionicons name="person-add-outline" size={18} color={Colors.textPrimary} />
          </Pressable>
        }
      />

      <Card padded={false} style={styles.sectionGap}>
        <View style={styles.stripRow}>
          <View style={styles.stripCell}>
            <Text style={styles.statValue}>{formatMoney(totalForMonth, currencySymbol)}</Text>
            <Text style={styles.statLabel}>This month</Text>
          </View>
          <View style={[styles.stripCell, styles.stripBorder]}>
            <Text style={styles.statValue}>{members.length}</Text>
            <Text style={styles.statLabel}>Members</Text>
          </View>
          <View style={[styles.stripCell, styles.stripBorder]}>
            <Text style={styles.statValue}>{formatMoney(group.rate, currencySymbol)}</Text>
            <Text style={styles.statLabel}>Base fee</Text>
          </View>
        </View>
        <View style={styles.mixBarWrap}>
          <SplitBar
            height={5}
            segments={[
              {
                value: records.filter((r) => r.date.startsWith(monthKey) && r.status === 'taught').length,
                color: Colors.statusTaught,
              },
              {
                value: records.filter((r) => r.date.startsWith(monthKey) && r.status === 'studentCancelled').length,
                color: Colors.statusStudentCancelled,
              },
              {
                value: records.filter((r) => r.date.startsWith(monthKey) && r.status === 'teacherCancelled').length,
                color: Colors.statusTeacherCancelled,
              },
              {
                value: records.filter((r) => r.date.startsWith(monthKey) && r.status === 'mutualSkipped').length,
                color: Colors.statusMutualSkipped,
              },
            ]}
          />
        </View>
      </Card>

      <View style={styles.sheetTriggerRow}>
        <Pressable
          onPress={() => setAttendanceSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open full attendance sheet"
          style={({ pressed }) => [
            styles.sheetTriggerCard,
            pressed && styles.sheetTriggerPressed,
          ]}
        >
          <View style={[styles.sheetTriggerIcon, { backgroundColor: Colors.primarySurface }]}>
            <Ionicons name="grid-outline" size={18} color={Colors.primary} />
          </View>
          <View style={styles.sheetTriggerCopy}>
            <Text style={styles.sheetTriggerTitle}>Attendance sheet</Text>
            <Text style={styles.sheetTriggerMeta}>
              {monthSessionCount} {monthSessionCount === 1 ? 'session' : 'sessions'} · {month.toLocaleDateString('en-US', { month: 'short' })}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => setPaymentSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open full payment sheet"
          style={({ pressed }) => [
            styles.sheetTriggerCard,
            pressed && styles.sheetTriggerPressed,
          ]}
        >
          <View style={[styles.sheetTriggerIcon, { backgroundColor: Colors.brassSurface }]}>
            <Ionicons name="wallet-outline" size={18} color={Colors.brass} />
          </View>
          <View style={styles.sheetTriggerCopy}>
            <Text style={styles.sheetTriggerTitle}>Payment sheet</Text>
            <Text style={styles.sheetTriggerMeta}>
              {paidMemberCount}/{dueMemberRows.length} paid · 6m view
            </Text>
          </View>
        </Pressable>
      </View>

      <Card padded={false} style={styles.sectionGap}>
        <Calendar
          current={toDateKey(month)}
          onMonthChange={(value) => setMonth(new Date(value.year, value.month - 1, 1))}
          markingType="custom"
          markedDates={markedDates}
          onDayPress={(day) => cycle(day.dateString)}
          onDayLongPress={(day) => clearGroupAttendanceStatus(id, day.dateString)}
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

      <SectionHeader title="Reports" />
      <Card padded={false} style={styles.sectionGap}>
        <ListRow
          leading={<Ionicons name="download-outline" size={18} color={Colors.textSecondary} />}
          title={exporting ? 'Generating monthly PDF…' : 'Download monthly PDF'}
          subtitle={monthLabel}
          showChevron={!exporting}
          divider
          disabled={exporting}
          onPress={exportMonthlyReport}
        />
        <ListRow
          leading={<Ionicons name="document-text-outline" size={18} color={Colors.textSecondary} />}
          title="Yearly & lifetime reports"
          showChevron
          onPress={() => router.push({ pathname: '/reports', params: { groupId: id } })}
        />
      </Card>

      <SectionHeader title="Shared access" />
      <Card style={styles.sectionGap}>
        <Input
          label="Viewer email"
          value={viewerEmail}
          onChangeText={setViewerEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="parent@example.com"
          helperText="One viewer grant covers every current member and shared group attendance."
        />
        <View style={styles.switches}>
          {(['attendance', 'payments', 'reports'] as const).map((section, index) => (
            <View
              key={section}
              style={[styles.switchRow, index < 2 && styles.switchDivider]}
            >
              <Text style={styles.switchLabel}>
                {section[0].toUpperCase() + section.slice(1)}
              </Text>
              <Switch
                value={viewerSections[section]}
                onValueChange={(value) =>
                  setViewerSections((current) => ({ ...current, [section]: value }))
                }
                trackColor={{ false: Colors.surfaceElevated, true: Colors.primarySurface }}
                thumbColor={viewerSections[section] ? Colors.primary : Colors.textTertiary}
              />
            </View>
          ))}
        </View>
        <Button
          title={group.viewerEmail ? 'Update group access' : 'Share group'}
          onPress={saveGroupShare}
          loading={savingShare}
        />
        {group.viewerEmail ? (
          <Button
            title={`Stop sharing ${group.viewerEmail}`}
            variant="danger"
            onPress={stopGroupShare}
            style={styles.revokeButton}
          />
        ) : null}
      </Card>

      <GroupAttendanceSheet
        visible={attendanceSheetOpen}
        groupName={group.name}
        members={members}
        records={records}
        month={month}
        onChangeMonth={setMonth}
        onToggleMember={(date, studentId, status) =>
          setGroupMemberAttendance(id, date, studentId, status)
        }
        onAddToday={() => setGroupAttendanceStatus(id, todayKey, 'taught')}
        onClose={() => setAttendanceSheetOpen(false)}
      />

      <GroupPaymentSheet
        visible={paymentSheetOpen}
        group={group}
        members={members}
        records={records}
        payments={payments}
        month={month}
        currencySymbol={currencySymbol}
        exportingMemberId={exportingMemberId}
        onChangeMonth={setMonth}
        onTogglePayment={(studentId, targetMonthKey, currentlyPaid) =>
          currentlyPaid
            ? markPending(studentId, targetMonthKey)
            : markPaid(studentId, targetMonthKey)
        }
        onMarkAllPaid={handleMarkAllPaid}
        onExportMemberPdf={exportMemberMonthlyReport}
        onClose={() => setPaymentSheetOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  disabled: {
    opacity: 0.45,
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
  sheetTriggerRow: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
    marginBottom: Spacing.lg,
  },
  sheetTriggerCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sheetTriggerPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  sheetTriggerIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTriggerCopy: {
    flex: 1,
    minWidth: 0,
  },
  sheetTriggerTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  sheetTriggerMeta: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textTertiary,
    marginTop: 1,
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
  switches: {
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  switchRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  switchLabel: {
    ...Typography.bodyMedium,
    fontSize: 14,
  },
  revokeButton: {
    marginTop: Spacing.sm,
  },
});
