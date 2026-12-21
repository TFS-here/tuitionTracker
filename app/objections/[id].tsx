import React, { useEffect, useMemo, useState } from 'react';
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
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Badge, Button, EmptyState, Header, Input, Screen } from '../../components/ui';
import { db } from '../../config/firebase';
import { useObjections } from '../../context/ObjectionsContext';
import { ObjectionMessage, ObjectionStatus } from '../../types';
import { formatObjectionTarget } from '../../utils/objections';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

export default function ObjectionThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { objections, role, sendMessage, setObjectionStatus, markThreadRead } = useObjections();

  const objection = useMemo(() => objections.find((item) => item.id === id), [objections, id]);
  const [messages, setMessages] = useState<ObjectionMessage[]>([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      query(collection(db, 'objections', id, 'messages'), orderBy('createdAt', 'asc')),
      (snapshot) => {
        setMessages(
          snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as ObjectionMessage)
        );
      },
      (error) => console.warn('[objection thread] listener error', error)
    );
  }, [id]);

  useEffect(() => {
    if (!id || !objection) return;
    const unread = role === 'viewer' ? objection.unreadForViewer : objection.unreadForTutor;
    if (unread) {
      markThreadRead(id).catch((error) => console.warn('[objection thread] mark read failed', error));
    }
  }, [id, objection, role, markThreadRead]);

  const handleSend = async () => {
    if (!id || !body.trim() || sending) return;
    setSending(true);
    try {
      await sendMessage(id, body);
      setBody('');
    } catch (error) {
      Alert.alert('Could not send', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  const changeStatus = (status: ObjectionStatus) => {
    if (!id) return;
    setObjectionStatus(id, status).catch((error) =>
      Alert.alert('Could not update', error instanceof Error ? error.message : 'Please try again.')
    );
  };

  if (!objection) {
    return (
      <Screen safeBottom>
        <Header title="Objection" onBack={() => router.back()} />
        <EmptyState
          icon="chatbubbles-outline"
          title="Thread not found"
          actionLabel="Go back"
          onActionPress={() => router.back()}
        />
      </Screen>
    );
  }

  const statusColor =
    objection.status === 'open'
      ? Colors.statusMutualSkipped
      : objection.status === 'resolved'
        ? Colors.statusTaught
        : Colors.textTertiary;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.headerWrap, { paddingTop: insets.top + Spacing.sm }]}>
        <Header
          title={objection.studentName}
          subtitle={formatObjectionTarget(objection.target)}
          onBack={() => router.back()}
          rightAction={
            <Badge
              label={objection.status[0].toUpperCase() + objection.status.slice(1)}
              color={statusColor}
            />
          }
          style={styles.header}
        />

        {role === 'tutor' && objection.status === 'open' ? (
          <View style={styles.actions}>
            <Button
              title="Resolve"
              variant="secondary"
              onPress={() => changeStatus('resolved')}
              icon={<Ionicons name="checkmark" size={16} color={Colors.statusTaught} />}
              style={styles.actionBtn}
            />
            <Button
              title="Dismiss"
              variant="secondary"
              onPress={() => changeStatus('dismissed')}
              icon={<Ionicons name="close" size={16} color={Colors.textSecondary} />}
              style={styles.actionBtn}
            />
          </View>
        ) : null}
      </View>

      <ScrollView
        style={styles.messages}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
      >
        {messages.map((message) => {
          const mine = message.authorRole === role;
          return (
            <View key={message.id} style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
              <Text style={styles.body}>{message.body}</Text>
              <Text style={styles.messageTime}>
                {new Date(message.createdAt).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, Spacing.md) }]}>
        <Input
          value={body}
          onChangeText={setBody}
          placeholder="Write a reply…"
          maxLength={1000}
          multiline
          containerStyle={styles.composerInputWrap}
          style={styles.composerInput}
        />
        <Pressable
          onPress={handleSend}
          disabled={!body.trim() || sending}
          accessibilityRole="button"
          accessibilityLabel="Send reply"
          style={({ pressed }) => [
            styles.send,
            pressed && styles.sendPressed,
            (!body.trim() || sending) && styles.disabled,
          ]}
        >
          <Ionicons name="send" size={18} color={Colors.textPrimary} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerWrap: {
    paddingHorizontal: Spacing.page,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  header: {
    marginBottom: 0,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  actionBtn: {
    flex: 1,
    height: 40,
  },
  messages: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: Spacing.page,
    paddingVertical: Spacing.lg,
    gap: Spacing.sm,
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
  },
  mine: {
    alignSelf: 'flex-end',
    backgroundColor: Colors.primarySurface,
    borderColor: 'rgba(63, 158, 120, 0.35)',
  },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  body: {
    ...Typography.body,
    fontSize: 14,
    lineHeight: 20,
  },
  messageTime: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    lineHeight: 14,
    color: Colors.textTertiary,
    marginTop: Spacing.xs + 2,
    fontVariant: ['tabular-nums'],
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.page,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    backgroundColor: Colors.background,
  },
  composerInputWrap: {
    flex: 1,
  },
  composerInput: {
    maxHeight: 110,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendPressed: {
    backgroundColor: Colors.primaryPressed,
  },
  disabled: {
    opacity: 0.45,
  },
});
