import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AttendanceStrip, Avatar, Badge, Card, StatusDot } from '../ui';
import { AttendanceStatus, Student } from '../../types';
import { formatMoney, formatSchedule } from '../../utils/format';
import { WEEKDAY_SHORT_NAMES } from '../../utils/date';
import { useSettings } from '../../context/SettingsContext';
import { Colors, Fonts, Spacing, Typography } from '../../constants/theme';

interface StudentListItemProps {
  student: Student;
  recentStatuses?: AttendanceStatus[];
  /** Payment status for the current month (null when nothing is due yet). */
  paymentStatus?: 'paid' | 'pending' | null;
  onPress: () => void;
}

export default function StudentListItem({
  student,
  recentStatuses = [],
  paymentStatus = null,
  onPress,
}: StudentListItemProps) {
  const { currencySymbol } = useSettings();
  const todayWeekday = new Date().getDay();
  const sortedDays = [...student.scheduleDays].sort((a, b) => a - b);
  const rateSuffix = student.rateType === 'perClass' ? '/cls' : '/mo';
  const fallbackSchedule = formatSchedule(student);

  return (
    <Card
      onPress={onPress}
      padded={false}
      style={[styles.card, !student.isActive && styles.cardInactive]}
    >
      <View style={styles.topSection}>
        <Avatar name={student.name} color={student.color} size={40} />

        <View style={styles.mainCopy}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {student.name}
            </Text>
            <View style={styles.rateWrap}>
              <Text style={styles.rate}>
                {formatMoney(student.rate, currencySymbol)}
                <Text style={styles.rateSuffix}>{rateSuffix}</Text>
              </Text>
              <Ionicons name="chevron-forward" size={15} color={Colors.textTertiary} />
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.subject} numberOfLines={1}>
              {student.subject}
            </Text>
            {!student.isActive ? (
              <Badge
                label="Paused"
                color={Colors.statusMutualSkipped}
                backgroundColor={Colors.statusMutualSkippedSurface}
                style={styles.pausedBadge}
              />
            ) : paymentStatus ? (
              <View style={styles.paymentChip}>
                <StatusDot
                  color={paymentStatus === 'paid' ? Colors.statusTaught : Colors.brass}
                  size={6}
                />
                <Text
                  style={[
                    styles.paymentText,
                    {
                      color:
                        paymentStatus === 'paid' ? Colors.statusTaught : Colors.brass,
                    },
                  ]}
                >
                  {paymentStatus === 'paid' ? 'Paid' : 'Pending'}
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
              const isToday = day === todayWeekday && student.isActive;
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
  card: {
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
  name: {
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
  subject: {
    flex: 1,
    ...Typography.caption,
    color: Colors.textSecondary,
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
});
