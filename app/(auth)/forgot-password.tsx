import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Header, Input, Screen } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { Colors, Fonts, Spacing, Typography } from '../../constants/theme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { sendPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const isValid = EMAIL_PATTERN.test(email.trim());

  const handleBackToLogin = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(auth)/login');
  };

  const handleSubmit = async () => {
    if (!isValid || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await sendPasswordReset(email.trim().toLowerCase());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
        <Header title="Reset password" onBack={handleBackToLogin} />

        {sent ? (
          <Card style={styles.card}>
            <Ionicons name="mail-open-outline" size={28} color={Colors.statusTaught} />
            <Text style={styles.heading}>Check your inbox</Text>
            <Text style={styles.body}>
              We sent a password reset link to{' '}
              <Text style={styles.email}>{email.trim().toLowerCase()}</Text>.
            </Text>
            <Text style={styles.note}>
              Open the link to choose a new password. Check your spam folder if it does not arrive within a minute.
            </Text>
            <Button
              title="Back to sign in"
              variant="secondary"
              onPress={() => router.replace('/login')}
              style={styles.actionBtn}
            />
          </Card>
        ) : (
          <View style={styles.form}>
            <Text style={styles.body}>
              Enter the email linked to your account and we will send you a password reset link.
            </Text>

            <Input
              label="Email address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="send"
              onSubmitEditing={handleSubmit}
              error={error}
            />

            <Button
              title={submitting ? 'Sending…' : 'Send reset link'}
              onPress={handleSubmit}
              loading={submitting}
              disabled={!isValid && !submitting}
            />

            <Button
              title="Back to sign in"
              variant="tertiary"
              onPress={handleBackToLogin}
              style={styles.cancelBtn}
            />
          </View>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  card: {
    marginTop: Spacing.lg,
    gap: Spacing.sm,
  },
  form: {
    marginTop: Spacing.sm,
    gap: Spacing.lg,
  },
  heading: {
    ...Typography.h1,
    marginTop: Spacing.xs,
  },
  body: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  email: {
    color: Colors.textPrimary,
    fontFamily: Fonts.medium,
  },
  note: {
    ...Typography.caption,
    color: Colors.textTertiary,
  },
  actionBtn: {
    marginTop: Spacing.md,
  },
  cancelBtn: {
    alignSelf: 'center',
  },
});
