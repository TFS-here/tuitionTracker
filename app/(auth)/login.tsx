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

type Mode = 'signin' | 'signup';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');

  // Shared fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Sign Up only
  const [name, setName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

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
      // Auth state change in AuthContext will trigger root layout redirect automatically
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong — try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <View style={styles.container}>
        <View pointerEvents="none" style={[styles.glow, styles.glowPurple]} />
        <View pointerEvents="none" style={[styles.glow, styles.glowBlue]} />

        {/* Back button */}
        <Pressable style={styles.backButton} onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={22} color={Colors.textSecondary} />
        </Pressable>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Brand */}
          <Animated.View entering={FadeInDown.duration(400)} style={styles.brand}>
            <View style={styles.logoBadge}>
              <LinearGradient
                colors={[Colors.primary, Colors.secondary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFillObject}
              />
              <Ionicons name="school" size={26} color={Colors.textPrimary} />
            </View>
            <Text style={styles.appName}>Tuition Tracker</Text>
          </Animated.View>

          {/* Tab toggle */}
          <Animated.View entering={FadeInDown.delay(60).duration(400)} style={styles.toggleContainer}>
            <View style={styles.toggleTrack}>
              {(['signin', 'signup'] as Mode[]).map((m) => (
                <Pressable
                  key={m}
                  id={`auth-tab-${m}`}
                  style={styles.toggleOption}
                  onPress={() => handleModeSwitch(m)}
                >
                  {mode === m && (
                    <Animated.View entering={FadeIn.duration(200)} style={styles.togglePill} />
                  )}
                  <Text style={[styles.toggleLabel, mode === m && styles.toggleLabelActive]}>
                    {m === 'signin' ? 'Sign In' : 'Sign Up'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Animated.View>

          {/* Headline */}
          <Animated.View entering={FadeInDown.delay(100).duration(400)}>
            <Text style={styles.headline}>
              {mode === 'signin' ? 'Welcome back' : 'Create account'}
            </Text>
            <Text style={styles.subtitle}>
              {mode === 'signin'
                ? 'Sign in to sync your data across devices.'
                : 'Create a free account to back up your data to the cloud.'}
            </Text>
          </Animated.View>

          {/* Form */}
          <Animated.View entering={FadeInDown.delay(160).duration(400)} style={styles.form}>
            {/* Name — Sign Up only */}
            {mode === 'signup' && (
              <View>
                <Text style={styles.fieldLabel}>YOUR NAME (OPTIONAL)</Text>
                <GlassInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Tanvir Ahmed"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="next"
                />
              </View>
            )}

            {/* Email */}
            <View>
              <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
              <GlassInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="next"
              />
            </View>

            {/* Password */}
            <View>
              <Text style={styles.fieldLabel}>PASSWORD</Text>
              <View style={styles.passwordRow}>
                <GlassInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Min. 6 characters"
                  placeholderTextColor={Colors.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType={mode === 'signin' ? 'done' : 'next'}
                  onSubmitEditing={mode === 'signin' ? handleSubmit : undefined}
                  style={styles.passwordInput}
                />
                <Pressable
                  style={styles.eyeButton}
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={Colors.textMuted}
                  />
                </Pressable>
              </View>
            </View>

            {/* Confirm Password — Sign Up only */}
            {mode === 'signup' && (
              <View>
                <Text style={styles.fieldLabel}>CONFIRM PASSWORD</Text>
                <View style={styles.passwordRow}>
                  <GlassInput
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Repeat your password"
                    placeholderTextColor={Colors.textMuted}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={handleSubmit}
                    style={styles.passwordInput}
                  />
                  <Pressable
                    style={styles.eyeButton}
                    onPress={() => setShowConfirmPassword((v) => !v)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={Colors.textMuted}
                    />
                  </Pressable>
                </View>
                {confirmPassword.length > 0 && password !== confirmPassword && (
                  <Text style={styles.fieldHint}>Passwords don't match yet.</Text>
                )}
              </View>
            )}

            {/* Error */}
            {error && (
              <Animated.View entering={FadeIn.duration(200)} style={styles.errorBox}>
                <Ionicons name="alert-circle" size={14} color={Colors.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </Animated.View>
            )}

            {/* Submit */}
            <AnimatedPressable
              id="auth-submit-button"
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
                {submitting
                  ? mode === 'signin' ? 'Signing in…' : 'Creating account…'
                  : mode === 'signin' ? 'Sign In' : 'Create Account'}
              </Text>
            </AnimatedPressable>

            {/* Forgot password — Sign In only */}
            {mode === 'signin' && (
              <Pressable
                id="forgot-password-link"
                onPress={() => router.push('/forgot-password')}
                style={styles.forgotRow}
                hitSlop={8}
              >
                <Text style={styles.forgotText}>Forgot your password?</Text>
              </Pressable>
            )}

            {/* Switch mode hint */}
            <Text style={styles.hint}>
              {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
              <Text
                style={styles.hintLink}
                onPress={() => handleModeSwitch(mode === 'signin' ? 'signup' : 'signin')}
              >
                {mode === 'signin' ? 'Sign Up' : 'Sign In'}
              </Text>
            </Text>
          </Animated.View>
        </ScrollView>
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
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: 110,
    paddingBottom: 48,
    gap: Spacing.lg,
  },
  brand: {
    alignItems: 'center',
  },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  appName: {
    color: Colors.textSecondary,
    fontFamily: Fonts.semibold,
    fontSize: 13,
    letterSpacing: 0.5,
  },
  toggleContainer: {
    alignItems: 'center',
  },
  toggleTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 4,
    gap: 4,
  },
  toggleOption: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: 10,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    minWidth: 110,
  },
  togglePill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    opacity: 0.9,
  },
  toggleLabel: {
    fontFamily: Fonts.semibold,
    fontSize: 14,
    color: Colors.textMuted,
    zIndex: 1,
  },
  toggleLabelActive: {
    color: Colors.textPrimary,
  },
  headline: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontFamily: Fonts.displayBold,
    marginBottom: 6,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 20,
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
  fieldHint: {
    color: Colors.warning,
    fontFamily: Fonts.regular,
    fontSize: 12,
    marginTop: 4,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  passwordInput: {
    flex: 1,
  },
  eyeButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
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
  forgotRow: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  forgotText: {
    color: Colors.primary,
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
  hint: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 13,
    textAlign: 'center',
  },
  hintLink: {
    color: Colors.primary,
    fontFamily: Fonts.semibold,
  },
});
