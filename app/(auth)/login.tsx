import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Header,
  Input,
  Screen,
  SegmentedControl,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { Colors, Fonts, Spacing, Typography } from '../../constants/theme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Mode = 'signin' | 'signup';

const MODE_OPTIONS = [
  { value: 'signin' as Mode, label: 'Sign in' },
  { value: 'signup' as Mode, label: 'Sign up' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)');
  };

  const handleModeSwitch = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  };

  const isSignInValid = EMAIL_PATTERN.test(email.trim()) && password.length >= 6;
  const isSignUpValid =
    EMAIL_PATTERN.test(email.trim()) &&
    password.length >= 6 &&
    password === confirmPassword;

  const isValid = mode === 'signin' ? isSignInValid : isSignUpValid;

  const handleSubmit = async () => {
    if (!isValid || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signIn(email.trim().toLowerCase(), password);
      } else {
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          setSubmitting(false);
          return;
        }
        await signUp(email.trim().toLowerCase(), password, name.trim() || undefined);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
        <Header title="" onBack={handleBack} style={styles.header} />

        <View style={styles.brand}>
          <Ionicons name="school-outline" size={28} color={Colors.primary} />
          <Text style={styles.wordmark}>Tuition Tracker</Text>
          <Text style={styles.subtitle}>
            {mode === 'signin'
              ? 'Sign in to sync your records across devices.'
              : 'Create an account to back up and share your records.'}
          </Text>
        </View>

        <SegmentedControl
          options={MODE_OPTIONS}
          value={mode}
          onChange={handleModeSwitch}
          style={styles.segment}
        />

        <View style={styles.form}>
          {mode === 'signup' ? (
            <Input
              label="Your name (optional)"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Tanvir Ahmed"
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="next"
            />
          ) : null}

          <Input
            label="Email address"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="next"
          />

          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 6 characters"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType={mode === 'signin' ? 'done' : 'next'}
            onSubmitEditing={mode === 'signin' ? handleSubmit : undefined}
            rightSlot={
              <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={Colors.textTertiary}
                />
              </Pressable>
            }
          />

          {mode === 'signup' ? (
            <Input
              label="Confirm password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Repeat your password"
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              error={
                confirmPassword.length > 0 && password !== confirmPassword
                  ? 'Passwords do not match.'
                  : null
              }
              rightSlot={
                <Pressable onPress={() => setShowConfirmPassword((v) => !v)} hitSlop={8}>
                  <Ionicons
                    name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={Colors.textTertiary}
                  />
                </Pressable>
              }
            />
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color={Colors.statusTeacherCancelled} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Button
            title={
              submitting
                ? mode === 'signin'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'signin'
                  ? 'Sign in'
                  : 'Create account'
            }
            onPress={handleSubmit}
            loading={submitting}
            disabled={!isValid && !submitting}
            style={styles.submitBtn}
          />

          {mode === 'signin' ? (
            <Button
              title="Forgot password?"
              variant="tertiary"
              onPress={() => router.push('/forgot-password')}
              style={styles.forgotBtn}
            />
          ) : null}

          <Text style={styles.switchHint}>
            {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
            <Text
              style={styles.switchLink}
              onPress={() => handleModeSwitch(mode === 'signin' ? 'signup' : 'signin')}
            >
              {mode === 'signin' ? 'Sign up' : 'Sign in'}
            </Text>
          </Text>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    marginBottom: Spacing.sm,
  },
  brand: {
    alignItems: 'center',
    marginTop: Spacing.lg,
    marginBottom: Spacing.xl,
    gap: Spacing.xs + 2,
  },
  wordmark: {
    ...Typography.titleSerif,
    marginTop: Spacing.xs,
  },
  subtitle: {
    ...Typography.caption,
    textAlign: 'center',
    maxWidth: 300,
  },
  segment: {
    marginBottom: Spacing.xl,
  },
  form: {
    gap: Spacing.lg,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 8,
    backgroundColor: Colors.statusTeacherCancelledSurface,
  },
  errorText: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.statusTeacherCancelled,
  },
  submitBtn: {
    marginTop: Spacing.xs,
  },
  forgotBtn: {
    alignSelf: 'center',
    marginTop: -Spacing.sm,
  },
  switchHint: {
    ...Typography.caption,
    textAlign: 'center',
  },
  switchLink: {
    color: Colors.primary,
    fontFamily: Fonts.medium,
  },
});
