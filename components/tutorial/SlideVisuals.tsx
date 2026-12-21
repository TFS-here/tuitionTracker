import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, SplitBar, StatusDot } from '../ui';
import { AttendanceStatus } from '../../types';
import { STATUS_CYCLE_ORDER, STATUS_META, getNextStatus } from '../../utils/attendance';
import { Colors, Fonts, Radius, Spacing } from '../../constants/theme';
import { TutorialVisualKind } from './slides';

interface SlideVisualProps {
  kind: TutorialVisualKind;
}

export default function SlideVisual({ kind }: SlideVisualProps) {
  return (
    <View style={styles.stage}>
      <View style={styles.stageHighlight} />
      {renderVisualContent(kind)}
    </View>
  );
}

function renderVisualContent(kind: TutorialVisualKind) {
  switch (kind) {
    case 'teacherLedger':
      return <TeacherLedgerVisual />;
    case 'teacherAttendance':
      return <InteractiveAttendanceVisual />;
    case 'teacherGroups':
      return <TeacherGroupsVisual />;
    case 'teacherShare':
      return <TeacherShareVisual />;
    case 'studentPass':
      return <StudentPassVisual />;
    case 'studentSections':
      return <StudentSectionsVisual />;
    case 'studentObjection':
      return <StudentObjectionVisual />;
  }
}

function TeacherLedgerVisual() {
  return (
    <View style={styles.stackWrap}>
      {/* Peeking background slip */}
      <View style={styles.backSlip}>
        <View style={styles.backSlipRow}>
          <View style={styles.miniCheck}>
            <Ionicons name="time-outline" size={12} color={Colors.primary} />
          </View>
          <Text style={styles.backSlipTitle}>Today · 3 classes</Text>
          <Text style={styles.backSlipTime}>17:00</Text>
        </View>
      </View>

      {/* Main Ledger Card */}
      <View style={styles.deskCard}>
        <View style={styles.accentBar} />
        <View style={styles.cardTopRow}>
          <Text style={styles.cardCaption}>Monthly ledger</Text>
          <Text style={styles.cardMono}>Dec 2026</Text>
        </View>
        <Text style={styles.heroAmount}>৳18,400</Text>
        <SplitBar
          height={6}
          segments={[
            { value: 13200, color: Colors.statusTaught },
            { value: 5200, color: Colors.brass },
          ]}
          style={styles.splitGap}
        />
        <View style={styles.legendLine}>
          <View style={styles.legendPair}>
            <StatusDot color={Colors.statusTaught} size={6} />
            <Text style={styles.legendMuted}>Collected</Text>
            <Text style={styles.legendNum}>৳13,200</Text>
          </View>
          <View style={styles.legendPair}>
            <StatusDot color={Colors.brass} size={6} />
            <Text style={styles.legendMuted}>Pending</Text>
            <Text style={styles.legendNum}>৳5,200</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const DEMO_DAYS = [
  { key: 'mon', day: 'Mon', num: '14' },
  { key: 'tue', day: 'Tue', num: '15' },
  { key: 'wed', day: 'Wed', num: '16' },
  { key: 'thu', day: 'Thu', num: '17' },
  { key: 'fri', day: 'Fri', num: '18' },
] as const;

const SESSION_RATE = 500;

function InteractiveAttendanceVisual() {
  const [statuses, setStatuses] = useState<AttendanceStatus[]>([
    'taught',
    'studentCancelled',
    'taught',
    'teacherCancelled',
    'mutualSkipped',
  ]);
  const [lastTapped, setLastTapped] = useState<number>(1);

  const cycleDay = (idx: number) => {
    setStatuses((prev) =>
      prev.map((current, i) => (i === idx ? getNextStatus(current) : current))
    );
    setLastTapped(idx);
  };

  const billableCount = statuses.filter(
    (status) => status === 'taught' || status === 'studentCancelled'
  ).length;
  const makeupCount = statuses.filter((status) => status === 'teacherCancelled').length;
  const activeMeta = STATUS_META[statuses[lastTapped]];

  return (
    <View style={styles.deskCard}>
      <View style={styles.cardTopRow}>
        <Text style={styles.cardCaption}>Tap any day to cycle</Text>
        <Badge
          label={activeMeta.label}
          color={activeMeta.color}
          backgroundColor={activeMeta.dim}
        />
      </View>

      <View style={styles.dayStrip}>
        {DEMO_DAYS.map((item, idx) => {
          const status = statuses[idx];
          const meta = STATUS_META[status];
          const isFocused = idx === lastTapped;
          return (
            <Pressable
              key={item.key}
              onPress={() => cycleDay(idx)}
              accessibilityRole="button"
              accessibilityLabel={`${item.day} ${item.num}, ${meta.label}`}
              style={({ pressed }) => [
                styles.dayChip,
                {
                  borderColor: isFocused ? meta.color : Colors.border,
                  backgroundColor: isFocused ? meta.dim : Colors.surfaceElevated,
                },
                pressed && styles.chipPressed,
              ]}
            >
              <Text style={styles.dayLabel}>{item.day}</Text>
              <Text style={styles.dayNum}>{item.num}</Text>
              <StatusDot color={meta.color} size={7} />
            </Pressable>
          );
        })}
      </View>

      <View style={styles.interactiveSummary}>
        <View>
          <Text style={styles.summaryLabel}>Billable ({billableCount}/5)</Text>
          <Text style={styles.summaryAmount}>
            ৳{(billableCount * SESSION_RATE).toLocaleString('en-US')}
          </Text>
        </View>
        <View style={styles.alignRight}>
          <Text style={styles.summaryLabel}>Makeup due</Text>
          <Text
            style={[
              styles.summaryAmount,
              makeupCount > 0 && { color: Colors.statusTeacherCancelled },
            ]}
          >
            {makeupCount} {makeupCount === 1 ? 'class' : 'classes'}
          </Text>
        </View>
      </View>

      <View style={styles.miniLegend}>
        {STATUS_CYCLE_ORDER.map((status) => (
          <View key={status} style={styles.miniLegendItem}>
            <StatusDot color={STATUS_META[status].color} size={5} />
            <Text style={styles.miniLegendText}>
              {status === 'studentCancelled'
                ? 'Student'
                : status === 'teacherCancelled'
                  ? 'Teacher'
                  : status === 'mutualSkipped'
                    ? 'Mutual'
                    : 'Taught'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function TeacherGroupsVisual() {
  const rows: Array<{ name: string; cells: Array<'P' | 'A' | '–'>; ratio: string }> = [
    { name: 'Ariana', cells: ['P', 'P', 'A', 'P'], ratio: '3/1' },
    { name: 'Rohan', cells: ['P', 'P', 'P', 'P'], ratio: '4/0' },
    { name: 'Tanvir', cells: ['P', '–', 'P', 'A'], ratio: '2/1' },
  ];

  return (
    <View style={styles.stackWrap}>
      {/* Peeking payment summary card behind */}
      <View style={styles.groupPaySlip}>
        <View style={styles.groupPayRow}>
          <View style={styles.payIconWrap}>
            <Ionicons name="wallet-outline" size={14} color={Colors.brass} />
          </View>
          <Text style={styles.groupPayTitle}>Payment sheet · 4/6 paid</Text>
          <Badge label="6m view" color={Colors.brass} backgroundColor={Colors.brassSurface} />
        </View>
      </View>

      {/* Main attendance matrix card */}
      <View style={styles.deskCard}>
        <View style={styles.cardTopRow}>
          <Text style={styles.cardCaption}>Attendance sheet · Batch A</Text>
          <Text style={styles.cardMono}>P / A</Text>
        </View>
        <View style={styles.matrixBody}>
          {rows.map((row, idx) => (
            <View
              key={row.name}
              style={[styles.matrixRow, idx < rows.length - 1 && styles.rowBorder]}
            >
              <Text style={styles.matrixName}>{row.name}</Text>
              <View style={styles.matrixCells}>
                {row.cells.map((cell, cIdx) => (
                  <View
                    key={cIdx}
                    style={[
                      styles.mCell,
                      cell === 'P' && styles.mPresent,
                      cell === 'A' && styles.mAbsent,
                    ]}
                  >
                    <Text
                      style={[
                        styles.mCellText,
                        cell === 'P' && { color: Colors.statusTaught },
                        cell === 'A' && { color: Colors.statusTeacherCancelled },
                      ]}
                    >
                      {cell}
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.matrixRatio}>{row.ratio}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function TeacherShareVisual() {
  return (
    <View style={styles.dualWrap}>
      <View style={styles.deskCardCompact}>
        <View style={styles.cardTopRow}>
          <Text style={styles.cardCaption}>Parent access</Text>
          <Badge
            label="Read-only"
            color={Colors.primary}
            backgroundColor={Colors.primarySurface}
          />
        </View>
        <View style={styles.permRow}>
          <PermChip label="Attendance" on />
          <PermChip label="Payments" on />
          <PermChip label="Reports" on={false} />
        </View>
      </View>

      <View style={styles.connector}>
        <View style={styles.connectorLine} />
        <Ionicons name="arrow-down" size={14} color={Colors.textTertiary} />
        <View style={styles.connectorLine} />
      </View>

      <View style={styles.threadCard}>
        <View style={styles.threadBubble}>
          <Text style={styles.threadMeta}>Parent · Dec 10</Text>
          <Text style={styles.threadText}>That class was mutual skip, not taught.</Text>
        </View>
        <View style={[styles.threadBubble, styles.threadReply]}>
          <View style={styles.replyTop}>
            <Text style={styles.threadMeta}>You replied</Text>
            <Badge
              label="Resolved"
              color={Colors.statusTaught}
              backgroundColor={Colors.statusTaughtSurface}
            />
          </View>
          <Text style={styles.threadText}>Updated — thank you for flagging it.</Text>
        </View>
      </View>
    </View>
  );
}

function PermChip({ label, on }: { label: string; on: boolean }) {
  return (
    <View style={[styles.permChip, on && styles.permChipOn]}>
      <Ionicons
        name={on ? 'checkmark' : 'close'}
        size={12}
        color={on ? Colors.primary : Colors.textTertiary}
      />
      <Text style={[styles.permText, on && { color: Colors.textPrimary }]}>{label}</Text>
    </View>
  );
}

function StudentPassVisual() {
  return (
    <View style={styles.deskCard}>
      <View style={styles.accentBar} />
      <View style={styles.cardTopRow}>
        <Text style={styles.cardCaption}>Shared tuition record</Text>
        <Badge
          label="Read-only"
          color={Colors.primary}
          backgroundColor={Colors.primarySurface}
        />
      </View>
      <Text style={styles.passTitle}>Physics · Batch A</Text>
      <Text style={styles.passSubtitle}>Updated automatically by your teacher</Text>

      <View style={styles.passMetaBox}>
        <Ionicons name="shield-checkmark-outline" size={16} color={Colors.statusTaught} />
        <Text style={styles.passMetaText}>Linked to your verified email</Text>
      </View>
    </View>
  );
}

function StudentSectionsVisual() {
  const items = [
    { icon: 'calendar-outline' as const, title: 'Attendance history', sub: 'Taught, cancelled & skipped days' },
    { icon: 'wallet-outline' as const, title: 'Payment status', sub: 'Monthly paid or pending record' },
    { icon: 'document-text-outline' as const, title: 'PDF statements', sub: 'Download clean monthly copies' },
  ];

  return (
    <View style={styles.deskCard}>
      {items.map((item, idx) => (
        <View
          key={item.title}
          style={[styles.sectionStrip, idx < items.length - 1 && styles.rowBorder]}
        >
          <View style={styles.sectionIcon}>
            <Ionicons name={item.icon} size={16} color={Colors.primary} />
          </View>
          <View style={styles.sectionCopy}>
            <Text style={styles.sectionTitle}>{item.title}</Text>
            <Text style={styles.sectionSub}>{item.sub}</Text>
          </View>
          <Ionicons name="checkmark-circle" size={18} color={Colors.statusTaught} />
        </View>
      ))}
    </View>
  );
}

function StudentObjectionVisual() {
  return (
    <View style={styles.deskCard}>
      <View style={styles.cardTopRow}>
        <Text style={styles.cardMono}>Dec 10 · Attendance</Text>
        <Badge
          label="Resolved"
          color={Colors.statusTaught}
          backgroundColor={Colors.statusTaughtSurface}
        />
      </View>
      <View style={[styles.threadBubble, styles.threadGap]}>
        <Text style={styles.threadMeta}>You</Text>
        <Text style={styles.threadText}>Dec 10 class was postponed by mutual agreement.</Text>
      </View>
      <View style={[styles.threadBubble, styles.threadReply]}>
        <Text style={styles.threadMeta}>Teacher</Text>
        <Text style={styles.threadText}>Confirmed and updated to Mutual skip.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    minHeight: 270,
    backgroundColor: Colors.surfaceSunken,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stageHighlight: {
    position: 'absolute',
    top: 0,
    left: Spacing.lg,
    right: Spacing.lg,
    height: 1,
    backgroundColor: Colors.highlightTop,
  },
  stackWrap: {
    gap: 0,
  },
  backSlip: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopLeftRadius: Radius.md,
    borderTopRightRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm + 2,
    paddingBottom: Spacing.md + 4,
    marginHorizontal: Spacing.md,
    marginBottom: -10,
    transform: [{ rotate: '-1.2deg' }],
  },
  backSlipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  miniCheck: {
    width: 22,
    height: 22,
    borderRadius: Radius.full,
    backgroundColor: Colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSlipTitle: {
    flex: 1,
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  backSlipTime: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  deskCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopColor: Colors.highlightTop,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    overflow: 'hidden',
  },
  deskCardCompact: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: Colors.primary,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardCaption: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  cardMono: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  heroAmount: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 34,
    lineHeight: 40,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: Spacing.xs,
  },
  splitGap: {
    marginTop: Spacing.md,
  },
  legendLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  legendPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendMuted: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  legendNum: {
    fontFamily: Fonts.monoMedium,
    fontSize: 11,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  dayStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: Spacing.md,
  },
  dayChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
    gap: 3,
  },
  chipPressed: {
    opacity: 0.72,
  },
  dayLabel: {
    fontFamily: Fonts.medium,
    fontSize: 10,
    color: Colors.textTertiary,
  },
  dayNum: {
    fontFamily: Fonts.monoMedium,
    fontSize: 14,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  interactiveSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  summaryLabel: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  summaryAmount: {
    fontFamily: Fonts.monoMedium,
    fontSize: 15,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  miniLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm + 2,
  },
  miniLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniLegendText: {
    fontFamily: Fonts.regular,
    fontSize: 10,
    color: Colors.textTertiary,
  },
  groupPaySlip: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopLeftRadius: Radius.md,
    borderTopRightRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm + 2,
    paddingBottom: Spacing.md + 4,
    marginHorizontal: Spacing.sm,
    marginBottom: -10,
    transform: [{ rotate: '1deg' }],
  },
  groupPayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  payIconWrap: {
    width: 24,
    height: 24,
    borderRadius: Radius.sm,
    backgroundColor: Colors.brassSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupPayTitle: {
    flex: 1,
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  matrixBody: {
    marginTop: Spacing.sm,
  },
  matrixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  matrixName: {
    flex: 1,
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  matrixCells: {
    flexDirection: 'row',
    gap: 6,
  },
  mCell: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mPresent: {
    backgroundColor: Colors.statusTaughtSurface,
    borderColor: Colors.statusTaught,
  },
  mAbsent: {
    backgroundColor: Colors.statusTeacherCancelledSurface,
    borderColor: Colors.statusTeacherCancelled,
  },
  mCellText: {
    fontFamily: Fonts.monoMedium,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  matrixRatio: {
    width: 34,
    textAlign: 'right',
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  dualWrap: {
    gap: 0,
  },
  permRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: Spacing.sm + 2,
  },
  permChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  permChipOn: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  permText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  connector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginVertical: Spacing.xs + 2,
  },
  connectorLine: {
    width: 28,
    height: 1,
    backgroundColor: Colors.border,
  },
  threadCard: {
    gap: Spacing.sm,
  },
  threadBubble: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  threadReply: {
    backgroundColor: Colors.primarySurface,
    borderColor: Colors.primary,
  },
  threadGap: {
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  replyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  threadMeta: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textTertiary,
    marginBottom: 2,
  },
  threadText: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textPrimary,
  },
  passTitle: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 26,
    lineHeight: 32,
    color: Colors.textPrimary,
    marginTop: Spacing.md,
  },
  passSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  passMetaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    backgroundColor: Colors.statusTaughtSurface,
    borderWidth: 1,
    borderColor: Colors.statusTaught,
  },
  passMetaText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  sectionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  sectionIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCopy: {
    flex: 1,
    minWidth: 0,
  },
  sectionTitle: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  sectionSub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textTertiary,
    marginTop: 1,
  },
});
