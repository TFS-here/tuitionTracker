import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Input, Sheet, StatusDot } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useTuition } from '../../context/TuitionContext';
import { STATUS_META } from '../../utils/attendance';
import { toDateKey } from '../../utils/date';
import {
  MAX_QUICK_LOG_INPUT_LENGTH,
  QuickLogAction,
} from '../../utils/quickLog';
import {
  getQuickLogEndpoint,
  parseQuickLogEntry,
  QuickLogError,
} from '../../services/quickLogClient';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

interface QuickLogSheetProps {
  visible: boolean;
  onClose: () => void;
}

const EXAMPLE_NOTES = [
  'Taught Rohan today',
  'ajke Tanvir cancel korse',
];

function describeAction(action: QuickLogAction): {
  title: string;
  meta: string;
  badgeLabel: string;
  color: string;
  surface: string;
} {
  switch (action.kind) {
    case 'setAttendance':
    case 'setGroupAttendance': {
      const status = STATUS_META[action.status];
      return {
        title: action.targetName,
        meta: `${action.kind === 'setGroupAttendance' ? 'Group · ' : ''}${action.date}`,
        badgeLabel: status.label,
        color: status.color,
        surface: status.dim,
      };
    }
    case 'clearAttendance':
      return {
        title: action.targetName,
        meta: action.date,
        badgeLabel: 'Clear',
        color: Colors.textSecondary,
        surface: Colors.surfaceElevated,
      };
    case 'markPaid':
      return {
        title: action.targetName,
        meta: action.month,
        badgeLabel: 'Mark paid',
        color: Colors.statusTaught,
        surface: Colors.statusTaughtSurface,
      };
    case 'markPending':
      return {
        title: action.targetName,
        meta: action.month,
        badgeLabel: 'Mark pending',
        color: Colors.brass,
        surface: Colors.brassSurface,
      };
  }
}

export default function QuickLogSheet({ visible, onClose }: QuickLogSheetProps) {
  const { user } = useAuth();
  const {
    students,
    groups,
    setAttendanceStatus,
    clearAttendanceStatus,
    setGroupAttendanceStatus,
    markPaid,
    markPending,
  } = useTuition();

  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actions, setActions] = useState<QuickLogAction[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [warnings, setWarnings] = useState<string[]>([]);
  const [step, setStep] = useState<'input' | 'review'>('input');

  const isConfigured = Boolean(getQuickLogEndpoint());

  useEffect(() => {
    if (!visible) return;
    setText('');
    setParsing(false);
    setSaving(false);
    setErrorMsg(null);
    setActions([]);
    setSelectedIndices(new Set());
    setWarnings([]);
    setStep('input');
  }, [visible]);

  const handleParse = async () => {
    if (!text.trim() || parsing) return;
    setParsing(true);
    setErrorMsg(null);
    try {
      const result = await parseQuickLogEntry({
        text,
        user,
        students,
        groups,
        today: toDateKey(new Date()),
      });
      setActions(result.actions);
      setWarnings(result.warnings);
      setSelectedIndices(new Set(result.actions.map((_, idx) => idx)));
      setStep('review');
    } catch (error) {
      if (error instanceof QuickLogError) {
        setErrorMsg(error.message);
      } else {
        setErrorMsg('Could not parse that note. Please try again.');
      }
    } finally {
      setParsing(false);
    }
  };

  const toggleIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleConfirm = async () => {
    const chosen = actions.filter((_, idx) => selectedIndices.has(idx));
    if (chosen.length === 0 || saving) return;

    setSaving(true);
    try {
      for (const action of chosen) {
        switch (action.kind) {
          case 'setAttendance':
            await setAttendanceStatus(action.targetId, action.date, action.status);
            break;
          case 'clearAttendance':
            await clearAttendanceStatus(action.targetId, action.date);
            break;
          case 'setGroupAttendance':
            await setGroupAttendanceStatus(action.targetId, action.date, action.status);
            break;
          case 'markPaid':
            await markPaid(action.targetId, action.month);
            break;
          case 'markPending':
            await markPending(action.targetId, action.month);
            break;
        }
      }
      onClose();
    } catch (error) {
      Alert.alert(
        'Could not save entries',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Quick log</Text>
      <Text style={styles.subtitle}>
        Write a short note in English, Banglish, or Bengali. Review every change before saving.
      </Text>

      {!isConfigured ? (
        <View style={styles.noticeBox}>
          <Ionicons name="information-circle-outline" size={16} color={Colors.brass} />
          <Text style={styles.noticeText}>
            Connect your Cloudflare Worker proxy by setting{' '}
            <Text style={styles.monoInline}>EXPO_PUBLIC_QUICK_LOG_API_URL</Text> in{' '}
            <Text style={styles.monoInline}>.env</Text>. Manual logging works offline anytime.
          </Text>
        </View>
      ) : !user ? (
        <View style={styles.noticeBox}>
          <Ionicons name="lock-closed-outline" size={16} color={Colors.brass} />
          <Text style={styles.noticeText}>
            Sign in to use Quick Log parsing. Manual logging continues to work offline.
          </Text>
        </View>
      ) : null}

      {step === 'input' ? (
        <>
          <Input
            label="Note"
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="e.g. ajke Rohan cancel korse, Tanvir Sept fee dise"
            multiline
            maxLength={MAX_QUICK_LOG_INPUT_LENGTH}
            textAlignVertical="top"
            style={styles.input}
            helperText={`${text.length}/${MAX_QUICK_LOG_INPUT_LENGTH}`}
            containerStyle={styles.inputWrap}
            editable={!parsing}
          />

          <View style={styles.examplesRow}>
            {EXAMPLE_NOTES.map((sample) => (
              <Pressable
                key={sample}
                onPress={() => setText(sample)}
                style={styles.exampleChip}
              >
                <Text style={styles.exampleText}>{sample}</Text>
              </Pressable>
            ))}
          </View>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <View style={styles.footer}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={onClose}
              disabled={parsing}
              style={styles.flex}
            />
            <Button
              title={parsing ? 'Parsing…' : 'Parse entry'}
              variant="primary"
              loading={parsing}
              disabled={!text.trim() || !isConfigured || !user}
              onPress={handleParse}
              style={styles.flex}
            />
          </View>
        </>
      ) : (
        <>
          {warnings.length > 0 ? (
            <View style={styles.noticeBox}>
              <Ionicons name="alert-circle-outline" size={16} color={Colors.brass} />
              <View style={styles.warningsList}>
                {warnings.map((warning, idx) => (
                  <Text key={`${warning}-${idx}`} style={styles.noticeText}>
                    {warning}
                  </Text>
                ))}
              </View>
            </View>
          ) : null}

          {actions.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyTitle}>No matching changes found</Text>
              <Text style={styles.emptySub}>
                Try using the full student or batch name and an explicit status.
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.previewList} showsVerticalScrollIndicator={false}>
              {actions.map((action, idx) => {
                const desc = describeAction(action);
                const checked = selectedIndices.has(idx);
                return (
                  <Pressable
                    key={`${action.kind}-${action.targetId}-${idx}`}
                    onPress={() => toggleIndex(idx)}
                    style={[styles.previewRow, checked && styles.previewRowSelected]}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={checked ? Colors.primary : Colors.textTertiary}
                    />
                    <View style={styles.previewMain}>
                      <Text style={styles.previewTitle} numberOfLines={1}>
                        {desc.title}
                      </Text>
                      <Text style={styles.previewMeta}>{desc.meta}</Text>
                    </View>
                    <View style={styles.previewBadgeWrap}>
                      <StatusDot color={desc.color} size={6} />
                      <Badge
                        label={desc.badgeLabel}
                        color={desc.color}
                        backgroundColor={desc.surface}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.footer}>
            <Button
              title="Back"
              variant="secondary"
              onPress={() => setStep('input')}
              disabled={saving}
              style={styles.flex}
            />
            <Button
              title={
                saving
                  ? 'Saving…'
                  : selectedIndices.size > 0
                    ? `Confirm (${selectedIndices.size})`
                    : 'Confirm'
              }
              variant="primary"
              loading={saving}
              disabled={selectedIndices.size === 0}
              onPress={handleConfirm}
              style={styles.flex}
            />
          </View>
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...Typography.h1,
    fontFamily: Fonts.serifMedium,
  },
  subtitle: {
    ...Typography.caption,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.brass,
    backgroundColor: Colors.brassSurface,
    marginBottom: Spacing.md,
  },
  warningsList: {
    flex: 1,
    gap: 4,
  },
  noticeText: {
    ...Typography.caption,
    color: Colors.textPrimary,
    flex: 1,
  },
  monoInline: {
    fontFamily: Fonts.mono,
    fontSize: 12,
  },
  inputWrap: {
    marginBottom: Spacing.sm,
  },
  input: {
    minHeight: 92,
    paddingTop: Spacing.md,
  },
  examplesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  exampleChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  exampleText: {
    ...Typography.micro,
    color: Colors.textSecondary,
  },
  errorText: {
    ...Typography.caption,
    color: Colors.statusTeacherCancelled,
    marginBottom: Spacing.md,
  },
  previewList: {
    maxHeight: 240,
    marginBottom: Spacing.md,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    marginBottom: Spacing.sm,
  },
  previewRowSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  previewMain: {
    flex: 1,
    minWidth: 0,
  },
  previewTitle: {
    ...Typography.bodyMedium,
  },
  previewMeta: {
    ...Typography.micro,
    fontFamily: Fonts.mono,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  previewBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emptyWrap: {
    paddingVertical: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyTitle: {
    ...Typography.bodyMedium,
  },
  emptySub: {
    ...Typography.caption,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  flex: {
    flex: 1,
  },
});
