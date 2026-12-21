import React, { useState } from 'react';
import {
  Alert,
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
import {
  Button,
  Card,
  Header,
  Input,
  ListRow,
  SectionHeader,
  SegmentedControl,
} from '../../components/ui';
import {
  DEFAULT_GRANT_SECTIONS,
  InitialViewerAccess,
  NewGroupStudentInput,
  useTuition,
} from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { RateType } from '../../types';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';

type DraftMember = NewGroupStudentInput & { viewerAccess?: InitialViewerAccess };

const emptyMember = (): DraftMember => ({ name: '', discount: 0 });

const RATE_TYPE_OPTIONS = [
  { value: 'flatMonthly' as RateType, label: 'Days per week' },
  { value: 'perClass' as RateType, label: 'Days per month' },
];

export default function GroupFormModal() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const { addGroup, addGroupStudent, groups } = useTuition();
  const { currencySymbol } = useSettings();

  const existingGroup = groupId ? groups.find((item) => item.id === groupId) : undefined;
  const isAddingMember = Boolean(groupId);

  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [rateType, setRateType] = useState<RateType>('flatMonthly');
  const [rate, setRate] = useState('');
  const [classCount, setClassCount] = useState('1');
  const [groupEmail, setGroupEmail] = useState('');
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [draft, setDraft] = useState<DraftMember | null>(emptyMember());
  const [saving, setSaving] = useState(false);

  const numericRate = Number(rate) || 0;
  const numericClassCount = Number(classCount) || 0;

  const updateDraft = (patch: Partial<DraftMember>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));

  const normalizeDraft = (): DraftMember | null => {
    if (!draft) return null;
    if (!draft.name.trim()) {
      Alert.alert('Incomplete student', 'Enter the student name.');
      return null;
    }
    if (draft.discount < 0) {
      Alert.alert('Invalid discount', 'Discount cannot be negative.');
      return null;
    }
    const groupRate = existingGroup?.rate ?? numericRate;
    if (draft.discount > groupRate) {
      Alert.alert('Invalid discount', 'Discount cannot be greater than the group fee.');
      return null;
    }
    const email = draft.viewerAccess?.email.trim() ?? '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Invalid email', 'Enter a valid shared-access email.');
      return null;
    }
    return {
      ...draft,
      name: draft.name.trim(),
      discount: Number(draft.discount),
      viewerAccess: email ? { email, sections: DEFAULT_GRANT_SECTIONS } : undefined,
    };
  };

  const saveDraft = () => {
    const member = normalizeDraft();
    if (!member) return;
    if (members.length >= 20) {
      Alert.alert('Group limit', 'A group can contain up to 20 students.');
      return;
    }
    setMembers((current) => [...current, member]);
    setDraft(emptyMember());
  };

  const submit = async () => {
    if (isAddingMember && groupId) {
      const member = normalizeDraft();
      if (!member) return;
      setSaving(true);
      try {
        await addGroupStudent(groupId, member, member.viewerAccess);
        router.back();
      } catch (error) {
        Alert.alert(
          'Could not add student',
          error instanceof Error ? error.message : 'Try again.'
        );
        setSaving(false);
      }
      return;
    }

    const hasDraft = Boolean(
      draft && (draft.name.trim() || draft.discount > 0 || draft.viewerAccess?.email)
    );
    const pendingMember = hasDraft ? normalizeDraft() : null;
    if (hasDraft && !pendingMember) return;
    const finalMembers = pendingMember ? [...members, pendingMember] : members;
    if (
      !name.trim() ||
      !subject.trim() ||
      numericRate <= 0 ||
      numericClassCount <= 0 ||
      finalMembers.length === 0
    ) {
      Alert.alert(
        'Incomplete group',
        'Enter the shared subject, class count, monthly fee, and at least one student.'
      );
      return;
    }
    const normalizedGroupEmail = groupEmail.trim();
    if (normalizedGroupEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedGroupEmail)) {
      Alert.alert('Invalid email', 'Enter a valid group shared-access email.');
      return;
    }
    setSaving(true);
    try {
      await addGroup(
        {
          name,
          subject,
          rateType,
          rate: numericRate,
          daysPerWeek: rateType === 'flatMonthly' ? numericClassCount : null,
          daysPerMonth: rateType === 'perClass' ? numericClassCount : null,
          members: finalMembers,
          scheduleDays: [],
          scheduleTimes: {},
        },
        normalizedGroupEmail
          ? { email: normalizedGroupEmail, sections: DEFAULT_GRANT_SECTIONS }
          : undefined
      );
      router.back();
    } catch (error) {
      Alert.alert(
        'Could not create group',
        error instanceof Error ? error.message : 'Try again.'
      );
      setSaving(false);
    }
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
            title={isAddingMember ? 'Add group student' : 'New student group'}
            subtitle={
              isAddingMember
                ? `${existingGroup?.name ?? 'Group'} · ${existingGroup?.memberIds.length ?? 0}/20 students`
                : 'Shared subject, schedule, and monthly fee'
            }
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
          showsVerticalScrollIndicator={false}
        >
          {!isAddingMember ? (
            <>
              <Input
                label="Group name"
                value={name}
                onChangeText={setName}
                placeholder="e.g. Saturday Physics"
              />
              <Input
                label="Subject for everyone"
                value={subject}
                onChangeText={setSubject}
                placeholder="e.g. Mathematics"
              />
              <View>
                <SectionHeader title="Shared payment" style={styles.sectionTight} />
                <SegmentedControl
                  options={RATE_TYPE_OPTIONS}
                  value={rateType}
                  onChange={setRateType}
                />
                <View style={styles.twoCol}>
                  <Input
                    label={rateType === 'flatMonthly' ? 'Days per week' : 'Days per month'}
                    value={classCount}
                    onChangeText={(value) => setClassCount(value.replace(/[^0-9]/g, ''))}
                    placeholder={rateType === 'flatMonthly' ? 'e.g. 3' : 'e.g. 12'}
                    keyboardType="number-pad"
                    containerStyle={styles.flex}
                  />
                  <Input
                    label={`Monthly fee (${currencySymbol})`}
                    value={rate}
                    onChangeText={(value) => setRate(value.replace(/[^0-9.]/g, ''))}
                    placeholder="0"
                    keyboardType="decimal-pad"
                    containerStyle={styles.flex}
                  />
                </View>
              </View>

              <View>
                <SectionHeader
                  title={`Group students (${members.length}/20)`}
                  style={styles.sectionTight}
                />
                {members.length > 0 ? (
                  <Card padded={false} style={styles.memberCard}>
                    {members.map((member, index) => (
                      <ListRow
                        key={`${member.name}-${index}`}
                        title={`${index + 1}. ${member.name}`}
                        subtitle={`${member.discount > 0 ? `Discount ${currencySymbol}${member.discount}` : 'Standard fee'} · ${member.viewerAccess?.email || 'No individual access'}`}
                        trailing={
                          <Pressable
                            onPress={() =>
                              setMembers((current) => current.filter((_, i) => i !== index))
                            }
                            hitSlop={8}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={18}
                              color={Colors.statusTeacherCancelled}
                            />
                          </Pressable>
                        }
                        divider={index < members.length - 1}
                      />
                    ))}
                  </Card>
                ) : null}
              </View>
            </>
          ) : null}

          {draft ? (
            <Card style={styles.draftCard}>
              <Text style={styles.draftTitle}>Student information</Text>
              <Input
                label="Student name"
                value={draft.name}
                onChangeText={(value) => updateDraft({ name: value })}
                placeholder="Full name"
                autoCapitalize="words"
              />
              <Input
                label={`Discount amount (${currencySymbol}, optional)`}
                value={draft.discount ? String(draft.discount) : ''}
                onChangeText={(value) =>
                  updateDraft({ discount: Number(value.replace(/[^0-9.]/g, '')) })
                }
                placeholder="0"
                keyboardType="decimal-pad"
              />
              <Input
                label="Student shared access email (optional)"
                value={draft.viewerAccess?.email ?? ''}
                onChangeText={(value) =>
                  updateDraft({
                    viewerAccess: value.trim()
                      ? { email: value, sections: DEFAULT_GRANT_SECTIONS }
                      : undefined,
                  })
                }
                placeholder="student@example.com"
                autoCapitalize="none"
                keyboardType="email-address"
              />
              {!isAddingMember ? (
                <Button
                  title="Add student to group"
                  variant="secondary"
                  onPress={saveDraft}
                  icon={<Ionicons name="add" size={18} color={Colors.textPrimary} />}
                />
              ) : null}
            </Card>
          ) : null}

          {!draft && members.length < 20 ? (
            <Button
              title="Add another student"
              variant="secondary"
              onPress={() => setDraft(emptyMember())}
              icon={<Ionicons name="add" size={18} color={Colors.textPrimary} />}
            />
          ) : null}

          {!isAddingMember ? (
            <Input
              label="Share group with all students (optional)"
              value={groupEmail}
              onChangeText={setGroupEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="parent@example.com"
              helperText="One viewer grant includes every student in this group and shared attendance."
            />
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.lg) }]}>
          <Button
            title={saving ? 'Saving…' : isAddingMember ? 'Add student' : 'Create group'}
            onPress={submit}
            loading={saving}
          />
        </View>
      </View>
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
  sectionTight: {
    marginBottom: Spacing.sm,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  flex: {
    flex: 1,
  },
  memberCard: {
    marginTop: Spacing.xs,
  },
  draftCard: {
    gap: Spacing.md,
  },
  draftTitle: {
    ...Typography.h2,
  },
  footer: {
    paddingHorizontal: Spacing.page,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    backgroundColor: Colors.background,
  },
});
