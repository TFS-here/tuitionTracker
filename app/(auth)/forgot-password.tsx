import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import GlassInput from '../../components/ui/GlassInput';
import { useAuth } from '../../context/AuthContext';
import { Colors, Fonts, Radius, Spacing } from '../../constants/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { sendPasswordReset } = useAuth();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const isValid = EMAIL_PATTERN.test(email.trim());

  const handleSubmit = async () => {
    if (!isValid || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await sendPasswordReset(email.trim().toLowerCase());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong — try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>
        <View pointerEvents="none" style={[styles.glow, styles.glowPurple]} />
        <View pointerEvents="none" style={[styles.glow, styles.glowBlue]} />

        {/* Back button */}
        <Pressable style={styles.backButton} onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={22} color={Colors.textSecondary} />
        </Pressable>

        <View style={styles.content}>
          {sent ? (
            // ── Success state ────────────────────────────────────────────────
            <Animated.View entering={FadeIn.duration(500)} style={styles.successContainer}>
              <View style={styles.successIcon}>
                <LinearGradient
                  colors={['rgba(52,211,153,0.2)', 'rgba(52,211,153,0.05)']}
                  style={StyleSheet.absoluteFillObject}
                />
                <Ionicons name="mail-open-outline" size={36} color={Colors.success} />
              </View>
              <Text style={styles.headline}>Check your inbox</Text>
              <Text style={styles.subtitle}>
                We've sent a password reset link to{'\n'}
                <Text style={styles.emailHighlight}>{email.trim().toLowerCase()}</Text>
              </Text>
              <Text style={styles.subtitleNote}>
                Click the link in the email to set a new password. Check your spam folder if you don't see it within a minute.
              </Text>
              <Pressable
                id="back-to-login-button"
                style={styles.backToLoginButton}
                onPress={() => router.replace('/login')}
              >
                <Text style={styles.backToLoginText}>Back to Sign In</Text>
              </Pressable>
            </Animated.View>
          ) : (
            // ── Form state ───────────────────────────────────────────────────
            <>
              <Animated.View entering={FadeInDown.duration(400)}>
                <View style={styles.iconBadge}>
                  <Ionicons name="lock-closed-outline" size={28} color={Colors.primary} />
                </View>
                <Text style={styles.headline}>Forgot password?</Text>
                <Text style={styles.subtitle}>
                  Enter the email address linked to your account and we'll send you a reset link.
                </Text>
              </Animated.View>

              <Animated.View entering={FadeInDown.delay(100).duration(400)} style={styles.form}>
                <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
                <GlassInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="send"
                  onSubmitEditing={handleSubmit}
                />

                {error && (
                  <Animated.View entering={FadeIn.duration(200)} style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={14} color={Colors.danger} />
                    <Text style={styles.errorText}>{error}</Text>
                  </Animated.View>
                )}

                <AnimatedPressable
                  id="reset-submit-button"
                  onPress={handleSubmit}
                  onPressIn={() => { scale.value = withSpring(0.97, { damping: 15, stiffness: 220 }); }}
                  onPressOut={() => { scale.value = withSpring(1, { damping: 12, stiffness: 200 }); }}
                  style={[styles.submitButton, animatedStyle, !isValid && styles.submitDisabled]}
                >
                  <LinearGradient
                    colors={[Colors.primary, Colors.secondary]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <Text style={styles.submitText}>
                    {submitting ? 'Sending…' : 'Send Reset Link'}
                  </Text>
                </AnimatedPressable>

                <Pressable
                  onPress={() => router.back()}
                  style={styles.cancelRow}
                  hitSlop={8}
                >
                  <Text style={styles.cancelText}>Back to Sign In</Text>
                </Pressable>
              </Animated.View>
            </>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  glow: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    opacity: 0.18,
  },
  glowPurple: {
    backgroundColor: Colors.primary,
    top: -70,
    right: -90,
  },
  glowBlue: {
    backgroundColor: Colors.secondary,
    bottom: -60,
    left: -100,
  },
  backButton: {
    position: 'absolute',
    top: 56,
    left: Spacing.lg,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
  },
  iconBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.primaryDim,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  headline: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontFamily: Fonts.displayBold,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 22,
  },
  form: {
    gap: Spacing.md,
  },
  fieldLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontFamily: Fonts.semibold,
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.dangerDim,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.danger,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 10,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 13,
    fontFamily: Fonts.medium,
    flex: 1,
  },
  submitButton: {
    height: 54,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginTop: 4,
  },
  submitDisabled: {
    opacity: 0.45,
  },
  submitText: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 16,
  },
  cancelRow: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  cancelText: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
  // Success state
  successContainer: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  successIcon: {
    width: 88,
    height: 88,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.success,
    overflow: 'hidden',
    marginBottom: Spacing.sm,
  },
  emailHighlight: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
  },
  subtitleNote: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  backToLoginButton: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.primaryDim,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
  },
  backToLoginText: {
    color: Colors.primary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
  },
});
