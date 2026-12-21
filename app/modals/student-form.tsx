import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Card,
  Header,
  Input,
  ListRow,
  SectionHeader,
  SegmentedControl,
} from '../../components/ui';
import TimeWheelSheet from '../../components/ui/TimeWheelSheet';
import { DEFAULT_GRANT_SECTIONS, useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { GrantSections, RateType } from '../../types';
import { WEEKDAY_FULL_NAMES, formatTimeLabel } from '../../utils/date';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

const SUBJECT_SUGGESTIONS = ['Mathematics', 'Physics', 'Chemistry', 'English', 'Biology'];
const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const RATE_TYPE_OPTIONS = [
  { value: 'flatMonthly' as RateType, label: 'Weekly fixed days' },
  { value: 'perClass' as RateType, label: 'Monthly fixed days' },
];

export default function StudentFormModal() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { addStudent, updateStudent, students, readViewerGrant } = useTuition();
  const { currencySymbol } = useSettings();
  const { user } = useAuth();

  const isEditing = Boolean(id);
  const existingStudent = isEditing ? students.find((s) => s.id === id) : undefined;

  const [name, setName] = useState(existingStudent?.name ?? '');
  const [subject, setSubject] = useState(existingStudent?.subject ?? '');
  const [rateType, setRateType] = useState<RateType>(existingStudent?.rateType ?? 'flatMonthly');
  const [days, setDays] = useState(() => {
    if (!existingStudent) return '';
    const value =
      existingStudent.rateType === 'flatMonthly'
        ? existingStudent.daysPerWeek ??
          (existingStudent.daysPerMonth ? Math.max(1, Math.round(existingStudent.daysPerMonth / 4)) : null)
        : existingStudent.daysPerMonth;
    return value ? String(value) : '';
  });
  const [rate, setRate] = useState(existingStudent ? String(existingStudent.rate) : '');
  const [scheduleDays, setScheduleDays] = useState<number[]>(existingStudent?.scheduleDays ?? []);
  const [scheduleTimes, setScheduleTimes] = useState<Record<string, string>>(
    existingStudent?.scheduleTimes ?? {}
  );
  const [editingTimeDay, setEditingTimeDay] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [viewerEmail, setViewerEmail] = useState(existingStudent?.viewerEmail ?? '');
  const [sections, setSections] = useState<GrantSections>(DEFAULT_GRANT_SECTIONS);

  useEffect(() => {
    if (!isEditing || !id || !existingStudent?.viewerEmail) return;
    let cancelled = false;
    readViewerGrant(id)
      .then((grant) => {
        if (!cancelled && grant) setSections(grant.sections);
      })
      .catch((err) => console.warn('[student-form] grant read failed', err));
    return () => {
      cancelled = true;
    };
  }, [isEditing, id, existingStudent?.viewerEmail, readViewerGrant]);

  const parsedDays = Number(days);
  const parsedRate = Number(rate);
  const maxDays = rateType === 'flatMonthly' ? 7 : 31;

  const isValid =
    name.trim().length > 0 &&
    subject.trim().length > 0 &&
    days.trim().length > 0 &&
    !Number.isNaN(parsedDays) &&
    parsedDays > 0 &&
    parsedDays <= maxDays &&
    rate.trim().length > 0 &&
    !Number.isNaN(parsedRate) &&
    parsedRate > 0;

  const canShare = Boolean(user);
  const trimmedViewerEmail = viewerEmail.trim();
  const viewerEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedViewerEmail);
  const previousViewerEmail = existingStudent?.viewerEmail ?? '';

  const handleSubmit = async () => {
    if (submitting) return;
    if (canShare && trimmedViewerEmail && !viewerEmailValid) {
      setError('Enter a valid email address to share this record with.');
      return;
    }
    if (!isValid) {
      setError(
        rateType === 'flatMonthly'
          ? 'Fill in a name, subject, days per week (1–7), and a monthly fee above zero.'
          : 'Fill in a name, subject, days per month (1–31), and a monthly fee above zero.'
      );
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        subject: subject.trim(),
        rateType,
        rate: parsedRate,
        daysPerWeek: rateType === 'flatMonthly' ? parsedDays : null,
        daysPerMonth: rateType === 'perClass' ? parsedDays : null,
        scheduleDays,
        scheduleTimes,
      };
      if (isEditing && id) {
        const viewerAccess = canShare
          ? trimmedViewerEmail
            ? { email: trimmedViewerEmail, sections }
            : previousViewerEmail
              ? null
              : undefined
          : undefined;
        await updateStudent(id, payload, viewerAccess);
      } else {
        await addStudent(
          payload,
          canShare && trimmedViewerEmail ? { email: trimmedViewerEmail, sections } : undefined
        );
      }
      router.back();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
      setError(
        code.includes('permission-denied')
          ? 'Shared access was not saved. The cloud sharing rules need to be deployed.'
          : code.includes('unavailable') || code.includes('network')
            ? 'Shared access needs an internet connection. Reconnect and try again.'
            : err instanceof Error
              ? err.message
              : 'Something went wrong saving that — try again.'
      );
      setSubmitting(false);
    }
  };

  const handleRateTypeChange = (next: RateType) => {
    setRateType(next);
    setDays('');
    setError(null);
  };

  const handleScheduleDaysChange = (nextDays: number[]) => {
    setScheduleDays(nextDays);
    setScheduleTimes((prev) => {
      const pruned: Record<string, string> = {};
      nextDays.forEach((day) => {
        const time = prev[String(day)];
        if (time) pruned[String(day)] = time;
      });
      return pruned;
    });
  };

  const toggleDay = (day: number) => {
    if (scheduleDays.includes(day)) {
      handleScheduleDaysChange(scheduleDays.filter((item) => item !== day));
    } else {
      handleScheduleDaysChange([...scheduleDays, day].sort((a, b) => a - b));
    }
  };

  const handleTimeConfirm = (time: string) => {
    if (editingTimeDay === null) return;
    setScheduleTimes((prev) => ({ ...prev, [String(editingTimeDay)]: time }));
    setEditingTimeDay(null);
  };

  const handleTimeClear = () => {
    if (editingTimeDay === null) return;
    setScheduleTimes((prev) => {
      const next = { ...prev };
      delete next[String(editingTimeDay)];
      return next;
    });
    setEditingTimeDay(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
    >
      <View style={[styles.container, { paddingTop: Math.max(insets.top, Spacing.md) }]}>
        <View style={styles.handle} />
        <View style={styles.headerWrap}>
          <Header
            title={isEditing ? 'Edit student' : 'Add student'}
            subtitle={isEditing ? existingStudent?.name : 'Individual tuition'}
            rightAction={
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={6}
                style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
              >
                <Ionicons name="close" size={20} color={Colors.textPrimary} />
              </Pressable>
            }
            style={styles.header}
          />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.form}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
          <Input
            label="Student name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Priya Sharma"
            autoCapitalize="words"
            returnKeyType="next"
          />

          <View>
            <Input
              label="Subject"
              value={subject}
              onChangeText={setSubject}
              placeholder="e.g. Mathematics"
              autoCapitalize="words"
              returnKeyType="next"
            />
            <View style={styles.suggestions}>
              {SUBJECT_SUGGESTIONS.map((item) => {
                const selected = subject === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => setSubject(item)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View>
            <Text style={styles.fieldLabel}>Payment structure</Text>
            <SegmentedControl
              options={RATE_TYPE_OPTIONS}
              value={rateType}
              onChange={handleRateTypeChange}
            />
            <Text style={styles.helper}>
              {rateType === 'flatMonthly'
                ? 'Fixed days each week, capped at the monthly fee.'
                : 'Fixed number of classes per month, paid monthly.'}
            </Text>
          </View>

          <View style={styles.twoCol}>
            <Input
              label={rateType === 'flatMonthly' ? 'Days per week' : 'Days per month'}
              value={days}
              onChangeText={(text) => setDays(text.replace(/[^0-9]/g, ''))}
              placeholder={rateType === 'flatMonthly' ? 'e.g. 3' : 'e.g. 12'}
              keyboardType="number-pad"
              returnKeyType="next"
              containerStyle={styles.flex}
            />
            <Input
              label={`Monthly fee (${currencySymbol})`}
              value={rate}
              onChangeText={(text) => setRate(text.replace(/[^0-9.]/g, ''))}
              placeholder="0"
              keyboardType="decimal-pad"
              returnKeyType="done"
              containerStyle={styles.flex}
            />
          </View>

          <View>
            <SectionHeader title="Class days" style={styles.sectionTight} />
            <View style={styles.weekdays}>
              {WEEKDAY_LABELS.map((label, day) => {
                const selected = scheduleDays.includes(day);
                return (
                  <Pressable
                    key={day}
                    onPress={() => toggleDay(day)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.weekdayBtn, selected && styles.weekdayBtnSelected]}
                  >
                    <Text style={[styles.weekdayText, selected && styles.weekdayTextSelected]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.helper}>
              Optional — powers Today&apos;s classes on the dashboard. Tap a day below to set a time.
            </Text>

            {scheduleDays.length > 0 ? (
              <Card padded={false} style={styles.timeCard}>
                {[...scheduleDays]
                  .sort((a, b) => a - b)
                  .map((day, index, arr) => {
                    const time = scheduleTimes[String(day)];
                    return (
                      <ListRow
                        key={day}
                        title={WEEKDAY_FULL_NAMES[day]}
                        meta={time ? formatTimeLabel(time) : 'Set time'}
                        showChevron
                        divider={index < arr.length - 1}
                        onPress={() => setEditingTimeDay(day)}
                      />
                    );
                  })}
              </Card>
            ) : null}
          </View>

          {canShare ? (
            <View>
              <SectionHeader title="Shared access" style={styles.sectionTight} />
              <Input
                label="Viewer email"
                value={viewerEmail}
                onChangeText={setViewerEmail}
                placeholder="student@example.com"
                autoCapitalize="none"
                keyboardType="email-address"
                returnKeyType="done"
                helperText="Visible once they sign up and verify this email. Leave blank to stop sharing."
              />
              {trimmedViewerEmail.length > 0 ? (
                <Card padded={false} style={styles.switchCard}>
                  {(['attendance', 'payments', 'reports'] as const).map((key, index) => (
                    <View
                      key={key}
                      style={[styles.switchRow, index < 2 && styles.switchDivider]}
                    >
                      <Text style={styles.switchLabel}>
                        {key[0].toUpperCase() + key.slice(1)}
                      </Text>
                      <Switch
                        value={sections[key]}
                        onValueChange={(next) =>
                          setSections((prev) => ({ ...prev, [key]: next }))
                        }
                        trackColor={{ false: Colors.surfaceElevated, true: Colors.primarySurface }}
                        thumbColor={sections[key] ? Colors.primary : Colors.textTertiary}
                      />
                    </View>
                  ))}
                </Card>
              ) : null}
            </View>
          ) : (
            <Text style={styles.helper}>
              Sign in to share this record with a parent, guardian, or student.
            </Text>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.lg) }]}>
          <Button
            title={submitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add student'}
            onPress={handleSubmit}
            loading={submitting}
            disabled={!isValid && !submitting}
          />
        </View>
      </View>

      {editingTimeDay !== null ? (
        <TimeWheelSheet
          visible
          dayLabel={WEEKDAY_FULL_NAMES[editingTimeDay]}
          value={scheduleTimes[String(editingTimeDay)] ?? null}
          onConfirm={handleTimeConfirm}
          onClear={handleTimeClear}
          onCancel={() => setEditingTimeDay(null)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: Spacing.md,
  },
  headerWrap: {
    paddingHorizontal: Spacing.page,
  },
  header: {
    marginBottom: Spacing.md,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  scroll: {
    flex: 1,
  },
  form: {
    paddingHorizontal: Spacing.page,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
    gap: Spacing.xl,
  },
  flex: {
    flex: 1,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  fieldLabel: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs + 2,
  },
  helper: {
    ...Typography.micro,
    marginTop: Spacing.sm,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipSelected: {
    backgroundColor: Colors.primarySurface,
    borderColor: Colors.primary,
  },
  chipText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
  },
  chipTextSelected: {
    color: Colors.primary,
  },
  sectionTight: {
    marginBottom: Spacing.sm,
  },
  weekdays: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  weekdayBtn: {
    flex: 1,
    height: 40,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayBtnSelected: {
    backgroundColor: Colors.primarySurface,
    borderColor: Colors.primary,
  },
  weekdayText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  weekdayTextSelected: {
    color: Colors.primary,
    fontFamily: Fonts.semibold,
  },
  timeCard: {
    marginTop: Spacing.md,
  },
  switchCard: {
    marginTop: Spacing.md,
  },
  switchRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
  },
  switchDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  switchLabel: {
    ...Typography.bodyMedium,
    fontSize: 14,
  },
  errorText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.statusTeacherCancelled,
  },
  footer: {
    paddingHorizontal: Spacing.page,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    backgroundColor: Colors.background,
  },
});
