import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Avatar,
  Badge,
  Button,
  SegmentedControl,
  Sheet,
  SplitBar,
} from '../ui';
import {
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  StudentGroup,
} from '../../types';
import { formatMoney } from '../../utils/format';
import { buildGroupPaymentMatrix, getRecentMonths } from '../../utils/groupSheets';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

const NAME_COL_WIDTH = 122;
const MONTH_COL_WIDTH = 66;
const SUMMARY_COL_WIDTH = 54;

interface GroupPaymentSheetProps {
  visible: boolean;
  group: StudentGroup;
  members: readonly GroupStudent[];
  records: readonly GroupAttendanceRecord[];
  payments: readonly PaymentRecord[];
  month: Date;
  currencySymbol: string;
  exportingMemberId: string | null;
  onChangeMonth: (next: Date) => void;
  onTogglePayment: (studentId: string, monthKey: string, currentlyPaid: boolean) => void;
  onMarkAllPaid: (studentIds: string[], monthKey: string) => void;
  onExportMemberPdf: (member: GroupStudent) => void;
  onClose: () => void;
}

export default function GroupPaymentSheet({
  visible,
  group,
  members,
  records,
  payments,
  month,
  currencySymbol,
  exportingMemberId,
  onChangeMonth,
  onTogglePayment,
  onMarkAllPaid,
  onExportMemberPdf,
  onClose,
}: GroupPaymentSheetProps) {
  const [mode, setMode] = useState<'month' | '6m'>('month');

  const singleMonth = useMemo(() => getRecentMonths(month, 1), [month]);
  const sixMonths = useMemo(() => getRecentMonths(month, 6), [month]);
  const activeMonths = mode === 'month' ? singleMonth : sixMonths;

  const matrix = useMemo(
    () =>
      buildGroupPaymentMatrix({
        group,
        members,
        records,
        payments,
        months: activeMonths,
      }),
    [group, members, records, payments, activeMonths]
  );

  const currentMonthDesc = singleMonth[0];
  const shiftMonth = (delta: number) => {
    onChangeMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  };

  const unpaidIdsForMonth =
    mode === 'month'
      ? matrix.rows
          .filter((row) => row.cells[0]?.amount > 0 && !row.cells[0]?.paid)
          .map((row) => row.member.id)
      : [];

  const handleMarkAll = () => {
    if (unpaidIdsForMonth.length === 0) return;
    Alert.alert(
      'Mark all paid?',
      `Mark ${unpaidIdsForMonth.length} pending ${unpaidIdsForMonth.length === 1 ? 'member' : 'members'} as paid for ${currentMonthDesc.longLabel}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark paid',
          onPress: () => onMarkAllPaid(unpaidIdsForMonth, currentMonthDesc.monthKey),
        },
      ]
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} style={styles.sheetContainer}>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Payment sheet</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {group.name} · {matrix.totalPaidCells}/{matrix.totalDueCells} paid
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </Pressable>
      </View>

      <SegmentedControl
        options={[
          { label: 'This month', value: 'month' },
          { label: '6 months', value: '6m' },
        ]}
        value={mode}
        onChange={setMode}
        style={styles.segment}
      />

      {mode === 'month' ? (
        <View style={styles.monthSwitcher}>
          <Pressable onPress={() => shiftMonth(-1)} hitSlop={8} style={styles.monthArrow}>
            <Ionicons name="chevron-back" size={18} color={Colors.textPrimary} />
          </Pressable>
          <Text style={styles.monthLabel}>{currentMonthDesc.longLabel}</Text>
          <Pressable onPress={() => shiftMonth(1)} hitSlop={8} style={styles.monthArrow}>
            <Ionicons name="chevron-forward" size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.summaryCard}>
        <SplitBar
          height={6}
          segments={[
            { value: matrix.totalCollected, color: Colors.statusTaught },
            { value: matrix.totalPending, color: Colors.brass },
          ]}
        />
        <View style={styles.summaryStats}>
          <View>
            <Text style={styles.summaryLabel}>Collected</Text>
            <Text style={[styles.summaryValue, { color: Colors.statusTaught }]}>
              {formatMoney(matrix.totalCollected, currencySymbol)}
            </Text>
          </View>
          <View style={styles.alignRight}>
            <Text style={styles.summaryLabel}>Pending</Text>
            <Text style={[styles.summaryValue, { color: Colors.brass }]}>
              {formatMoney(matrix.totalPending, currencySymbol)}
            </Text>
          </View>
        </View>
      </View>

      {members.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="people-outline" size={28} color={Colors.textTertiary} />
          <Text style={styles.emptyTitle}>No students in this group</Text>
        </View>
      ) : mode === 'month' ? (
        <View style={styles.listFrame}>
          <ScrollView style={styles.verticalScroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
            {matrix.rows.map((row, idx) => {
              const cell = row.cells[0];
              const isPaid = cell.paid;
              return (
                <Pressable
                  key={row.member.id}
                  onPress={() => onTogglePayment(row.member.id, cell.monthKey, isPaid)}
                  style={({ pressed }) => [
                    styles.memberRow,
                    idx % 2 === 1 && styles.zebraRow,
                    idx < matrix.rows.length - 1 && styles.rowDivider,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <Avatar name={row.member.name} color={row.member.color} size={34} />
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {row.member.name}
                    </Text>
                    <Text style={styles.memberMeta}>
                      {formatMoney(cell.amount, currencySymbol)}
                      {row.member.discount > 0
                        ? ` · -${formatMoney(row.member.discount, currencySymbol)} disc`
                        : ''}
                    </Text>
                  </View>
                  <View style={styles.rowTrailing}>
                    <Pressable
                      onPress={() => onExportMemberPdf(row.member)}
                      hitSlop={8}
                      disabled={exportingMemberId === row.member.id}
                      style={styles.pdfBtn}
                    >
                      <Ionicons name="share-outline" size={16} color={Colors.textSecondary} />
                    </Pressable>
                    <Badge
                      label={isPaid ? 'Paid' : cell.amount > 0 ? 'Pending' : '—'}
                      color={
                        isPaid
                          ? Colors.statusTaught
                          : cell.amount > 0
                            ? Colors.brass
                            : Colors.textTertiary
                      }
                      backgroundColor={
                        isPaid || cell.amount > 0 ? undefined : Colors.surfaceElevated
                      }
                    />
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        <View style={styles.listFrame}>
          <ScrollView style={styles.verticalScroll} showsVerticalScrollIndicator={false} nestedScrollEnabled>
            <View style={styles.tableWrap}>
              <View style={styles.fixedLeft}>
                <View style={[styles.headerCell, styles.nameHeader]}>
                  <Text style={styles.headerText}>Student</Text>
                </View>
                {matrix.rows.map((row, rowIdx) => (
                  <View
                    key={row.member.id}
                    style={[
                      styles.matrixNameCell,
                      rowIdx % 2 === 1 && styles.zebraRow,
                      rowIdx < matrix.rows.length - 1 && styles.rowDivider,
                    ]}
                  >
                    <Text style={styles.memberName} numberOfLines={1}>
                      {row.member.name}
                    </Text>
                  </View>
                ))}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
                <View>
                  <View style={styles.flexRow}>
                    {sixMonths.map((m) => (
                      <View key={m.monthKey} style={[styles.headerCell, styles.monthHeader]}>
                        <Text style={styles.headerText}>{m.shortLabel}</Text>
                      </View>
                    ))}
                    <View style={[styles.headerCell, styles.summaryHeader]}>
                      <Text style={styles.headerText}>Paid</Text>
                    </View>
                  </View>

                  {matrix.rows.map((row, rowIdx) => (
                    <View
                      key={row.member.id}
                      style={[
                        styles.flexRow,
                        rowIdx % 2 === 1 && styles.zebraRow,
                        rowIdx < matrix.rows.length - 1 && styles.rowDivider,
                      ]}
                    >
                      {row.cells.map((cell) => (
                        <Pressable
                          key={cell.monthKey}
                          onPress={() => onTogglePayment(row.member.id, cell.monthKey, cell.paid)}
                          style={({ pressed }) => [
                            styles.matrixCell,
                            pressed && styles.rowPressed,
                          ]}
                        >
                          {cell.paid ? (
                            <View style={styles.paidChip}>
                              <Ionicons name="checkmark" size={14} color={Colors.statusTaught} />
                            </View>
                          ) : cell.amount > 0 ? (
                            <View style={styles.dueChip}>
                              <Text style={styles.dueText} numberOfLines={1}>
                                {Math.round(cell.amount)}
                              </Text>
                            </View>
                          ) : (
                            <Text style={styles.dashText}>–</Text>
                          )}
                        </Pressable>
                      ))}
                      <View style={styles.summaryCell}>
                        <Text style={styles.countText}>
                          {row.paidCount}/{row.dueCount}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </ScrollView>
        </View>
      )}

      {mode === 'month' && unpaidIdsForMonth.length > 0 ? (
        <Button
          title={`Mark all paid (${unpaidIdsForMonth.length})`}
          variant="secondary"
          onPress={handleMarkAll}
          style={styles.markAllBtn}
        />
      ) : (
        <Text style={styles.hint}>Tap any row or cell to toggle Paid / Pending</Text>
      )}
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
  segment: {
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
  monthSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.xs,
    height: 40,
  },
  monthArrow: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontFamily: Fonts.semibold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  summaryCard: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  summaryStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    ...Typography.micro,
    color: Colors.textTertiary,
  },
  summaryValue: {
    fontFamily: Fonts.monoMedium,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  listFrame: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
    maxHeight: 330,
  },
  verticalScroll: {
    flexGrow: 0,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    minHeight: 58,
    paddingVertical: Spacing.sm,
  },
  memberInfo: {
    flex: 1,
    minWidth: 0,
  },
  memberName: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  memberMeta: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  rowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  pdfBtn: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowPressed: {
    opacity: 0.7,
  },
  zebraRow: {
    backgroundColor: 'rgba(239, 233, 222, 0.025)',
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  tableWrap: {
    flexDirection: 'row',
  },
  fixedLeft: {
    width: NAME_COL_WIDTH,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  flexRow: {
    flexDirection: 'row',
  },
  headerCell: {
    height: 40,
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSunken,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  nameHeader: {
    paddingHorizontal: Spacing.md,
  },
  monthHeader: {
    width: MONTH_COL_WIDTH,
    alignItems: 'center',
  },
  summaryHeader: {
    width: SUMMARY_COL_WIDTH,
    alignItems: 'center',
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
  },
  headerText: {
    ...Typography.micro,
    fontFamily: Fonts.semibold,
    color: Colors.textSecondary,
  },
  matrixNameCell: {
    height: 46,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  matrixCell: {
    width: MONTH_COL_WIDTH,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paidChip: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    backgroundColor: Colors.statusTaughtSurface,
    borderWidth: 1,
    borderColor: Colors.statusTaught,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dueChip: {
    minWidth: 46,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: Radius.sm,
    backgroundColor: Colors.brassSurface,
    borderWidth: 1,
    borderColor: Colors.brass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dueText: {
    fontFamily: Fonts.monoMedium,
    fontSize: 11,
    color: Colors.brass,
    fontVariant: ['tabular-nums'],
  },
  dashText: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    color: Colors.textTertiary,
  },
  summaryCell: {
    width: SUMMARY_COL_WIDTH,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
  },
  countText: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    paddingVertical: Spacing.xl,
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
  markAllBtn: {
    marginTop: Spacing.md,
  },
  hint: {
    ...Typography.micro,
    textAlign: 'center',
    color: Colors.textTertiary,
    marginTop: Spacing.md,
  },
});
