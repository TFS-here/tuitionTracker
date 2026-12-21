import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Button, Card, Screen } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../context/RoleContext';
import { Colors, Fonts, Spacing, Typography } from '../../constants/theme';

export default function VerifyEmailScreen() {
  const { user, sendVerificationEmail, refreshVerification, signOut } = useAuth();
  const { clearRole } = useRole();
  const router = useRouter();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = async () => {
    if (checking) return;
    setChecking(true);
    setError(null);
    setMessage(null);
    try {
      const verified = await refreshVerification();
      if (!verified) {
        setError('This email is not verified yet. Open the link in your inbox, then try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check verification status.');
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (resending) return;
    setResending(true);
    setError(null);
    try {
      await sendVerificationEmail();
      setMessage('A new verification link has been sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend the verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen safeBottom contentContainerStyle={styles.centered}>
      <Card style={styles.card}>
        <Ionicons name="mail-outline" size={28} color={Colors.primary} />
        <Text style={styles.title}>Verify your email</Text>
        <Text style={styles.body}>
          We sent a verification link to{' '}
          <Text style={styles.email}>{user?.email}</Text>.
        </Text>
        <Text style={styles.note}>
          Shared student records stay locked until Firebase confirms you own this address.
        </Text>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {message ? <Text style={styles.successText}>{message}</Text> : null}

        <View style={styles.actions}>
          <Button
            title={checking ? 'Checking…' : "I've verified my email"}
            onPress={handleRefresh}
            loading={checking}
          />
          <Button
            title={resending ? 'Sending…' : 'Resend verification link'}
            variant="secondary"
            onPress={handleResend}
            loading={resending}
          />
        </View>
      </Card>

      <View style={styles.links}>
        <Button
          title="Switch role"
          variant="tertiary"
          fullWidth={false}
          onPress={() => {
            clearRole();
            router.replace('/role-select');
          }}
        />
        <Button
          title="Use a different account"
          variant="tertiary"
          fullWidth={false}
          onPress={signOut}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  card: {
    gap: Spacing.sm,
  },
  title: {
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
  errorText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.statusTeacherCancelled,
    marginTop: Spacing.xs,
  },
  successText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.statusTaught,
    marginTop: Spacing.xs,
  },
  actions: {
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  links: {
    alignItems: 'center',
  },
});
