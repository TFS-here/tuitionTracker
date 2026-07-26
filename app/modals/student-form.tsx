import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import GlassInput from '../../components/ui/GlassInput';
import { useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { RateType } from '../../types';
import { Blur, Colors, Fonts, Radius, Spacing } from '../../constants/theme';

const SUBJECT_SUGGESTIONS = ['Mathematics', 'Physics', 'Chemistry', 'English', 'Biology'];
const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']; // index 0 = Sunday, matches Date#getDay()

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function StudentFormModal() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { addStudent, updateStudent, students } = useTuition();
  const { currencySymbol } = useSettings();

  const isEditing = Boolean(id);
  const existingStudent = isEditing ? students.find((s) => s.id === id) : undefined;

  const [name, setName] = useState(existingStudent?.name ?? '');
  const [subject, setSubject] = useState(existingStudent?.subject ?? '');
  const [rateType, setRateType] = useState<RateType>(existingStudent?.rateType ?? 'flatMonthly');
  const [days, setDays] = useState(() => {
    if (!existingStudent) return '';
    const value =
      existingStudent.rateType === 'flatMonthly'
        ? existingStudent.daysPerWeek
        : existingStudent.daysPerMonth;
    return value ? String(value) : '';
  });
  const [rate, setRate] = useState(existingStudent ? String(existingStudent.rate) : '');
  const [scheduleDays, setScheduleDays] = useState<number[]>(existingStudent?.scheduleDays ?? []);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scale = useSharedValue(1);
  const submitAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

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

  const handleSubmit = async () => {
    if (submitting) return;
    if (!isValid) {
      setError(
        rateType === 'flatMonthly'
          ? 'Fill in a name, subject, days per week (1–7), and a monthly rate above zero.'
          : 'Fill in a name, subject, days per month (1–31), and a rate above zero.'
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
      };
      if (isEditing && id) {
        updateStudent(id, payload).catch(console.warn);
      } else {
        addStudent(payload).catch(console.warn);
      }
      router.back();
    } catch {
      setError('Something went wrong saving that — try again.');
      setSubmitting(false);
    }
  };

  const handleRateTypeChange = (next: RateType) => {
    setRateType(next);
    setDays('');
    setError(null);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.sheet}>
        <View pointerEvents="none" style={[styles.glow, styles.glowPurple]} />
        <View pointerEvents="none" style={[styles.glow, styles.glowBlue]} />
        <BlurView intensity={Blur.card} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFillObject, styles.sheetOverlay]} />

        <View style={[styles.sheetContent, { paddingTop: insets.top > 0 ? Spacing.sm : Spacing.lg }]}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>{isEditing ? 'EDIT TUITION' : 'NEW TUITION'}</Text>
              <Text style={styles.title}>{isEditing ? 'Edit student' : 'Add a student'}</Text>
            </View>
            <Pressable onPress={() => router.back()} hitSlop={12} style={styles.closeButton}>
              <Ionicons name="close" size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.form}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Field label="STUDENT NAME">
              <GlassInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Priya Sharma"
                autoCapitalize="words"
                returnKeyType="next"
              />
            </Field>

            <Field label="SUBJECT">
              <GlassInput
                value={subject}
                onChangeText={setSubject}
                placeholder="e.g. Mathematics"
                autoCapitalize="words"
                returnKeyType="next"
              />
              <View style={styles.suggestionRow}>
                {SUBJECT_SUGGESTIONS.map((s) => (
                  <Pressable key={s} onPress={() => setSubject(s)} style={styles.suggestionChip}>
                    <Text style={styles.suggestionText}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            </Field>

            <Field label="PAYMENT STRUCTURE">
              <View style={styles.toggleRow}>
                <RateTypeOption
                  active={rateType === 'flatMonthly'}
                  label="Weekly Schedule"
                  caption="Fixed pay, once a month"
                  onPress={() => handleRateTypeChange('flatMonthly')}
                />
                <RateTypeOption
                  active={rateType === 'perClass'}
                  label="Monthly Schedule"
                  caption="Paid per completed class"
                  onPress={() => handleRateTypeChange('perClass')}
                />
              </View>
            </Field>

            <Animated.View key={rateType} entering={FadeIn.duration(200)} style={styles.rateFields}>
              <Field label={rateType === 'flatMonthly' ? 'DAYS PER WEEK' : 'DAYS PER MONTH'}>
                <GlassInput
                  value={days}
                  onChangeText={(text) => setDays(text.replace(/[^0-9]/g, ''))}
                  placeholder={rateType === 'flatMonthly' ? 'e.g. 3' : 'e.g. 12'}
                  keyboardType="number-pad"
                  returnKeyType="next"
                />
              </Field>

              <Field
                label={
                  rateType === 'flatMonthly'
                    ? `MONTHLY RATE (${currencySymbol})`
                    : `RATE PER CLASS (${currencySymbol})`
                }
              >
                <GlassInput
                  value={rate}
                  onChangeText={(text) => setRate(text.replace(/[^0-9.]/g, ''))}
                  placeholder="0"
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
              </Field>
            </Animated.View>

            <Field label="CLASS DAYS">
              <WeekdayPicker value={scheduleDays} onChange={setScheduleDays} />
              <Text style={styles.fieldCaption}>
                Optional — powers the &quot;Today&apos;s Classes&quot; list on your dashboard.
              </Text>
            </Field>

            {error && <Text style={styles.errorText}>{error}</Text>}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.md) }]}>
            <AnimatedPressable
              onPress={handleSubmit}
              onPressIn={() => {
                scale.value = withSpring(0.97, { damping: 15, stiffness: 220 });
              }}
              onPressOut={() => {
                scale.value = withSpring(1, { damping: 12, stiffness: 200 });
              }}
              style={[styles.submitButton, submitAnimatedStyle, !isValid && styles.submitDisabled]}
            >
              <LinearGradient
                colors={[Colors.primary, Colors.secondary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFillObject}
              />
              <Text style={styles.submitText}>
                {submitting ? 'Saving…' : isEditing ? 'Save Changes' : 'Add Student'}
              </Text>
            </AnimatedPressable>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function RateTypeOption({
  active,
  label,
  caption,
  onPress,
}: {
  active: boolean;
  label: string;
  caption: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.toggleOption, active && styles.toggleOptionActive]}>
      {active && (
        <LinearGradient
          colors={[Colors.primary, Colors.secondary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      )}
      <Text style={[styles.toggleLabel, active && styles.toggleLabelActive]}>{label}</Text>
      <Text style={[styles.toggleCaption, active && styles.toggleCaptionActive]}>{caption}</Text>
    </Pressable>
  );
}

function WeekdayPicker({
  value,
  onChange,
}: {
  value: number[];
  onChange: (days: number[]) => void;
}) {
  const toggleDay = (day: number) => {
    if (value.includes(day)) {
      onChange(value.filter((d) => d !== day));
    } else {
      onChange([...value, day].sort());
    }
  };

  return (
    <View style={styles.weekdayRow}>
      {WEEKDAY_LABELS.map((label, day) => {
        const active = value.includes(day);
        return (
          <Pressable
            key={day}
            onPress={() => toggleDay(day)}
            style={[styles.weekdayChip, active && styles.weekdayChipActive]}
          >
            <Text style={[styles.weekdayChipText, active && styles.weekdayChipTextActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopColor: Colors.borderLight,
  },
  sheetOverlay: {
    backgroundColor: Colors.surface,
  },
  sheetContent: {
    flex: 1,
  },
  glow: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    opacity: 0.2,
  },
  glowPurple: {
    backgroundColor: Colors.primary,
    top: -50,
    right: -60,
  },
  glowBlue: {
    backgroundColor: Colors.secondary,
    top: 100,
    left: -80,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderLight,
    alignSelf: 'center',
    marginBottom: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  eyebrow: {
    color: Colors.primary,
    fontSize: 12,
    fontFamily: Fonts.semibold,
    letterSpacing: 1.4,
    marginBottom: 4,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontFamily: Fonts.displayBold,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
  field: {
    gap: 8,
  },
  fieldLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontFamily: Fonts.semibold,
    letterSpacing: 0.8,
  },
  fieldCaption: {
    color: Colors.textMuted,
    fontSize: 11,
    fontFamily: Fonts.regular,
    marginTop: 6,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekdayChip: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  weekdayChipText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.semibold,
    fontSize: 13,
  },
  weekdayChipTextActive: {
    color: Colors.textPrimary,
  },
  suggestionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  suggestionChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  suggestionText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontFamily: Fonts.medium,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  toggleOption: {
    flex: 1,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingVertical: 12,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  toggleOptionActive: {
    borderColor: 'transparent',
  },
  toggleLabel: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 13,
    marginBottom: 2,
  },
  toggleLabelActive: {
    color: Colors.textPrimary,
  },
  toggleCaption: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 11,
  },
  toggleCaptionActive: {
    color: 'rgba(255,255,255,0.85)',
  },
  rateFields: {
    gap: Spacing.lg,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 13,
    fontFamily: Fonts.medium,
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  submitButton: {
    height: 54,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  submitDisabled: {
    opacity: 0.5,
  },
  submitText: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 16,
  },
});
