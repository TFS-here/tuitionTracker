import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import GlassCard from '../ui/GlassCard';
import TodayClasses from './TodayClasses';
import { useTuition } from '../../context/TuitionContext';
import { useSettings } from '../../context/SettingsContext';
import { Blur, Colors, Fonts, Radius, Spacing } from '../../constants/theme';

// Counts up from 0 to `target` on mount/update — a small, dependency-free
// premium touch for the stat numbers. Runs on the JS thread via rAF; at
// this frequency (a few numbers, once per mount) that's plenty smooth
// without reaching for Reanimated's UI-thread machinery.
function useCountUp(target: number, duration = 800) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let frame: number;
    const start = Date.now();

    const tick = () => {
      const elapsed = Date.now() - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setValue(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatNumber(value: number) {
  return value.toLocaleString('en-US');
}

export default function Dashboard() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { stats, loading } = useTuition();
  const { currencySymbol } = useSettings();

  const animatedEarnings = useCountUp(stats.earningsThisMonth, 900);
  const animatedActive = useCountUp(stats.activeTuitions, 600);
  const animatedClasses = useCountUp(stats.classesThisMonth, 700);

  const monthYearLabel = new Date()
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    .toUpperCase();
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <View pointerEvents="none" style={[styles.glow, styles.glowPurple]} />
        <View pointerEvents="none" style={[styles.glow, styles.glowBlue]} />
        <Animated.View entering={FadeInDown.duration(400)} style={{ alignItems: 'center', gap: Spacing.md }}>
          <View style={styles.loadingBadge}>
            <Ionicons name="sparkles-outline" size={24} color={Colors.primary} />
          </View>
          <Text style={styles.loadingText}>Setting things up…</Text>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Ambient glow — ownership of glassmorphism's signature "colorful blur
          behind frosted panels" look. Kept subtle and non-interactive. */}
      <View pointerEvents="none" style={[styles.glow, styles.glowPurple]} />
      <View pointerEvents="none" style={[styles.glow, styles.glowBlue]} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + Spacing.md, paddingBottom: 140 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(450)} style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>{monthYearLabel}</Text>
            <Text style={styles.greeting}>{getGreeting()}</Text>
          </View>
          <View style={styles.dateChip}>
            <Ionicons name="calendar-outline" size={13} color={Colors.textSecondary} />
            <Text style={styles.dateChipText}>{todayLabel}</Text>
          </View>
        </Animated.View>

        {/* Hero card — the one deliberately bold moment on this screen.
            Earnings is the number a tutor actually opens the app to check,
            so it gets the gradient wash and the largest type on the page;
            everything else stays quieter. */}
        <Animated.View entering={FadeInDown.delay(100).springify().damping(16)}>
          <View style={styles.heroWrapper}>
            <BlurView intensity={Blur.card} tint="dark" style={StyleSheet.absoluteFill} />
            <LinearGradient
              colors={['rgba(168,85,247,0.32)', 'rgba(56,189,248,0.05)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroContent}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.statLabel}>ESTIMATED EARNINGS</Text>
                  <Text style={styles.heroValue}>
                    {currencySymbol}
                    {formatNumber(animatedEarnings)}
                  </Text>
                </View>
                <View style={styles.heroIconBadge}>
                  <Ionicons name="trending-up" size={22} color={Colors.primary} />
                </View>
              </View>

              {stats.earningsDelta !== null && (
                <View style={styles.deltaRow}>
                  <Ionicons
                    name={stats.earningsDelta >= 0 ? 'arrow-up' : 'arrow-down'}
                    size={12}
                    color={stats.earningsDelta >= 0 ? Colors.success : Colors.danger}
                  />
                  <Text
                    style={[
                      styles.deltaText,
                      { color: stats.earningsDelta >= 0 ? Colors.success : Colors.danger },
                    ]}
                  >
                    {Math.abs(stats.earningsDelta)}% vs last month
                  </Text>
                </View>
              )}

              <Pressable onPress={() => router.push('/payments')} style={styles.paymentsLink} hitSlop={6}>
                <Text style={styles.paymentsLinkText}>View payment status</Text>
                <Ionicons name="chevron-forward" size={13} color={Colors.textSecondary} />
              </Pressable>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(160).springify().damping(16)}>
          <TodayClasses />
        </Animated.View>

        <View style={styles.statsRow}>
          <Animated.View
            entering={FadeInDown.delay(200).springify().damping(16)}
            style={styles.statsRowItem}
          >
            <GlassCard style={styles.statCard}>
              <View style={[styles.iconBadge, { backgroundColor: Colors.secondaryDim }]}>
                <Ionicons name="school-outline" size={18} color={Colors.secondary} />
              </View>
              <Text style={styles.statValue}>{animatedActive}</Text>
              <Text style={styles.statLabel}>ACTIVE TUITIONS</Text>
            </GlassCard>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.delay(280).springify().damping(16)}
            style={styles.statsRowItem}
          >
            <GlassCard style={styles.statCard}>
              <View style={[styles.iconBadge, { backgroundColor: Colors.successDim }]}>
                <Ionicons name="checkmark-done-outline" size={18} color={Colors.success} />
              </View>
              <Text style={styles.statValue}>{animatedClasses}</Text>
              <Text style={styles.statLabel}>TAUGHT THIS MONTH</Text>
            </GlassCard>
          </Animated.View>
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  loadingText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 14,
  },
  glow: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    opacity: 0.16,
  },
  glowPurple: {
    backgroundColor: Colors.primary,
    top: -70,
    right: -90,
  },
  glowBlue: {
    backgroundColor: Colors.secondary,
    top: 320,
    left: -110,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  eyebrow: {
    color: Colors.primary,
    fontSize: 12,
    fontFamily: Fonts.semibold,
    letterSpacing: 1.4,
    marginBottom: 4,
  },
  greeting: {
    color: Colors.textPrimary,
    fontSize: 26,
    fontFamily: Fonts.displayBold,
  },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  dateChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontFamily: Fonts.medium,
  },
  heroWrapper: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopColor: Colors.borderLight,
    marginBottom: Spacing.md,
  },
  heroContent: {
    padding: 20,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroValue: {
    color: Colors.textPrimary,
    fontSize: 42,
    fontFamily: Fonts.displayBold,
    marginTop: 6,
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.md,
  },
  deltaText: {
    fontSize: 12,
    fontFamily: Fonts.semibold,
  },
  paymentsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  paymentsLinkText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.medium,
    fontSize: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  statsRowItem: {
    flex: 1,
  },
  statCard: {
    minHeight: 118,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  statValue: {
    color: Colors.textPrimary,
    fontSize: 26,
    fontFamily: Fonts.displayBold,
    marginBottom: 4,
  },
  statLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontFamily: Fonts.semibold,
    letterSpacing: 0.8,
  },
  emptyCard: {
    marginTop: Spacing.lg,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: 8,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
    marginTop: 4,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: Spacing.md,
  },
});
