import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, StatusDot } from '../ui';
import { MonthlyAttendancePoint } from '../../utils/viewerSummary';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

interface ViewerAttendanceChartProps {
  data: MonthlyAttendancePoint[];
}

const CHART_HEIGHT = 104;

export default function ViewerAttendanceChart({ data }: ViewerAttendanceChartProps) {
  const defaultIndex = Math.max(
    0,
    data.findIndex((item) => item.isCurrent)
  );
  const [selectedIndex, setSelectedIndex] = useState<number>(defaultIndex);
  const active = data[selectedIndex] ?? data[data.length - 1];
  const maxVal = Math.max(...data.map((d) => d.total), 1);

  if (!active) return null;

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Six-month attendance</Text>
          <Text style={styles.subtitle}>
            {active.longLabel} · {active.taught} taught
            {active.other > 0 ? ` · ${active.other} missed` : ''}
          </Text>
        </View>
        <Text style={styles.selectedValue}>
          {active.total} {active.total === 1 ? 'day' : 'days'}
        </Text>
      </View>

      <View style={styles.chartArea}>
        <View pointerEvents="none" style={[styles.gridLine, styles.gridTop]} />
        <View pointerEvents="none" style={[styles.gridLine, styles.gridMid]} />
        <View pointerEvents="none" style={[styles.gridLine, styles.gridBottom]} />

        <View style={styles.barsRow}>
          {data.map((point, index) => {
            const isSelected = index === selectedIndex;
            const totalHeight =
              point.total > 0 ? Math.max(10, Math.round((point.total / maxVal) * CHART_HEIGHT)) : 3;
            const taughtHeight =
              point.total > 0 ? Math.round((point.taught / point.total) * totalHeight) : 0;
            const studentCancelHeight =
              point.total > 0
                ? Math.round((point.studentCancelled / point.total) * totalHeight)
                : 0;
            const otherHeight = Math.max(0, totalHeight - taughtHeight - studentCancelHeight);

            return (
              <Pressable
                key={point.key}
                onPress={() => setSelectedIndex(index)}
                accessibilityRole="button"
                accessibilityLabel={`${point.longLabel}: ${point.total} classes`}
                style={styles.barColumn}
              >
                <View style={styles.barSlot}>
                  {point.total === 0 ? (
                    <View style={[styles.emptyBar, { backgroundColor: Colors.border }]} />
                  ) : (
                    <View
                      style={[
                        styles.stackedBar,
                        { height: totalHeight, opacity: isSelected ? 1 : 0.45 },
                      ]}
                    >
                      {otherHeight > 0 ? (
                        <View
                          style={{
                            height: otherHeight,
                            backgroundColor: Colors.brass,
                          }}
                        />
                      ) : null}
                      {studentCancelHeight > 0 ? (
                        <View
                          style={{
                            height: studentCancelHeight,
                            backgroundColor: Colors.statusStudentCancelled,
                          }}
                        />
                      ) : null}
                      {taughtHeight > 0 ? (
                        <View
                          style={{
                            height: taughtHeight,
                            backgroundColor: Colors.statusTaught,
                          }}
                        />
                      ) : null}
                    </View>
                  )}
                </View>
                <Text style={[styles.monthLabel, isSelected && styles.monthLabelActive]}>
                  {point.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <StatusDot color={Colors.statusTaught} size={6} />
          <Text style={styles.legendText}>Taught</Text>
        </View>
        <View style={styles.legendItem}>
          <StatusDot color={Colors.statusStudentCancelled} size={6} />
          <Text style={styles.legendText}>Student cancel</Text>
        </View>
        <View style={styles.legendItem}>
          <StatusDot color={Colors.brass} size={6} />
          <Text style={styles.legendText}>Missed / skip</Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: Spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...Typography.h2,
  },
  subtitle: {
    ...Typography.mono,
    fontSize: 11,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  selectedValue: {
    fontFamily: Fonts.monoMedium,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  chartArea: {
    position: 'relative',
    paddingTop: Spacing.xs,
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: Colors.borderSubtle,
  },
  gridTop: {
    top: Spacing.xs,
  },
  gridMid: {
    top: Spacing.xs + Math.round(CHART_HEIGHT / 2),
  },
  gridBottom: {
    top: Spacing.xs + CHART_HEIGHT,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
  },
  barSlot: {
    height: CHART_HEIGHT,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  emptyBar: {
    width: '70%',
    maxWidth: 30,
    height: 3,
    borderRadius: 2,
  },
  stackedBar: {
    width: '70%',
    maxWidth: 30,
    borderTopLeftRadius: Radius.sm - 2,
    borderTopRightRadius: Radius.sm - 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    overflow: 'hidden',
  },
  monthLabel: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    lineHeight: 14,
    color: Colors.textTertiary,
    marginTop: Spacing.sm,
  },
  monthLabelActive: {
    color: Colors.textPrimary,
    fontFamily: Fonts.monoMedium,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginTop: Spacing.md,
    paddingTop: Spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendText: {
    ...Typography.micro,
    color: Colors.textSecondary,
  },
});
