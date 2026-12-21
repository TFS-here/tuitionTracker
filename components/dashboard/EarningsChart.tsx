import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '../ui';
import { formatMoney } from '../../utils/format';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

export interface MonthlyEarningsPoint {
  key: string;
  shortLabel: string;
  longLabel: string;
  total: number;
  classes: number;
  isCurrent: boolean;
}

interface EarningsChartProps {
  data: MonthlyEarningsPoint[];
  currencySymbol: string;
}

const CHART_HEIGHT = 112;

export default function EarningsChart({ data, currencySymbol }: EarningsChartProps) {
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
        <View>
          <Text style={styles.title}>Six-month earnings</Text>
          <Text style={styles.subtitle}>
            {active.longLabel} · {active.classes} {active.classes === 1 ? 'class' : 'classes'}
          </Text>
        </View>
        <Text style={styles.selectedValue}>{formatMoney(active.total, currencySymbol)}</Text>
      </View>

      <View style={styles.chartArea}>
        {/* Muted ledger guide rules */}
        <View pointerEvents="none" style={[styles.gridLine, styles.gridTop]} />
        <View pointerEvents="none" style={[styles.gridLine, styles.gridMid]} />
        <View pointerEvents="none" style={[styles.gridLine, styles.gridBottom]} />

        <View style={styles.barsRow}>
          {data.map((point, index) => {
            const isSelected = index === selectedIndex;
            const ratio = point.total > 0 ? point.total / maxVal : 0;
            const barHeight = point.total > 0 ? Math.max(8, Math.round(ratio * CHART_HEIGHT)) : 3;

            return (
              <Pressable
                key={point.key}
                onPress={() => setSelectedIndex(index)}
                accessibilityRole="button"
                accessibilityLabel={`${point.longLabel}: ${formatMoney(point.total, currencySymbol)}`}
                style={styles.barColumn}
              >
                <View style={styles.barSlot}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: barHeight,
                        backgroundColor: isSelected
                          ? Colors.primary
                          : point.total > 0
                            ? 'rgba(239, 233, 222, 0.18)'
                            : Colors.border,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.monthLabel, isSelected && styles.monthLabelActive]}>
                  {point.shortLabel}
                </Text>
              </Pressable>
            );
          })}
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
    fontSize: 16,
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
  bar: {
    width: '72%',
    maxWidth: 32,
    borderTopLeftRadius: Radius.sm - 2,
    borderTopRightRadius: Radius.sm - 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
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
});
