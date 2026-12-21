import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Button, Input, Sheet } from '../ui';
import { ObjectionTarget } from '../../types';
import { formatObjectionTarget } from '../../utils/objections';
import { Colors, Spacing, Typography } from '../../constants/theme';

interface ObjectionSheetProps {
  visible: boolean;
  target: ObjectionTarget | null;
  onCancel: () => void;
  onSend: (body: string) => Promise<void>;
}

export default function ObjectionSheet({ visible, target, onCancel, onSend }: ObjectionSheetProps) {
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (visible) setBody('');
  }, [visible, target]);

  const handleSend = async () => {
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      await onSend(body.trim());
      onCancel();
    } catch (error) {
      Alert.alert('Could not send', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onCancel}>
      <Text style={styles.title}>Raise an objection</Text>
      {target ? <Text style={styles.subtitle}>{formatObjectionTarget(target)}</Text> : null}

      <Input
        label="Message"
        value={body}
        onChangeText={setBody}
        placeholder="Explain what should be corrected…"
        multiline
        maxLength={1000}
        textAlignVertical="top"
        style={styles.input}
        helperText={`${body.length}/1000`}
        containerStyle={styles.inputWrap}
      />

      <View style={styles.footer}>
        <Button
          title="Cancel"
          variant="secondary"
          disabled={sending}
          onPress={onCancel}
          style={styles.flex}
        />
        <Button
          title={sending ? 'Sending…' : 'Send'}
          variant="primary"
          loading={sending}
          disabled={!body.trim()}
          onPress={handleSend}
          style={styles.flex}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...Typography.h1,
  },
  subtitle: {
    ...Typography.caption,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  inputWrap: {
    marginBottom: Spacing.lg,
  },
  input: {
    minHeight: 120,
    paddingTop: Spacing.md,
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
