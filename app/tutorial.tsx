import React, { useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { Button } from '../components/ui';
import SlideVisual from '../components/tutorial/SlideVisuals';
import {
  STUDENT_SLIDES,
  TEACHER_SLIDES,
  TutorialSlide,
} from '../components/tutorial/slides';
import { useAuth } from '../context/AuthContext';
import { AppRole } from '../context/RoleContext';
import { completeTutorial } from '../utils/tutorial';
import { Colors, Fonts, Radius, Spacing, Typography } from '../constants/theme';

function formatStep(n: number): string {
  return String(n).padStart(2, '0');
}

interface SlidePageProps {
  slide: TutorialSlide;
  index: number;
  pageWidth: number;
  scrollX: SharedValue<number>;
}

function SlidePage({ slide, index, pageWidth, scrollX }: SlidePageProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const inputRange = [(index - 1) * pageWidth, index * pageWidth, (index + 1) * pageWidth];
    const opacity = interpolate(scrollX.value, inputRange, [0.42, 1, 0.42], Extrapolation.CLAMP);
    const scale = interpolate(scrollX.value, inputRange, [0.95, 1, 0.95], Extrapolation.CLAMP);
    const translateY = interpolate(scrollX.value, inputRange, [14, 0, 14], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }, { scale }],
    };
  });

  return (
    <View style={[styles.page, { width: pageWidth }]}>
      <Animated.View style={[styles.slideInner, animatedStyle]}>
        <SlideVisual kind={slide.visual} />

        <View style={styles.copyBlock}>
          <Text style={styles.eyebrow}>{slide.eyebrow}</Text>
          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.body}>{slide.body}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

interface ProgressSegmentProps {
  index: number;
  pageWidth: number;
  scrollX: SharedValue<number>;
}

function ProgressSegment({ index, pageWidth, scrollX }: ProgressSegmentProps) {
  const fillStyle = useAnimatedStyle(() => {
    const progress = interpolate(
      scrollX.value,
      [(index - 1) * pageWidth, index * pageWidth],
      [0, 1],
      Extrapolation.CLAMP
    );
    return {
      transform: [{ scaleX: index === 0 ? 1 : progress }],
      opacity: index === 0 ? 1 : progress > 0 ? 1 : 0,
    };
  });

  return (
    <View style={styles.progressTrack}>
      <Animated.View style={[styles.progressFill, fillStyle]} />
    </View>
  );
}

export default function TutorialScreen() {
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();
  const role: AppRole = roleParam === 'student' ? 'student' : 'teacher';
  const slides = role === 'teacher' ? TEACHER_SLIDES : STUDENT_SLIDES;

  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(0);

  const pageWidth = Math.min(width, 640);
  const scrollX = useSharedValue(0);
  const isLast = index === slides.length - 1;

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const handleMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextIdx = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
    if (clamped !== index) setIndex(clamped);
  };

  const finish = async () => {
    await completeTutorial(role, user?.uid);
    router.replace(role === 'teacher' ? '/(tabs)' : '/viewer');
  };

  const goTo = (targetIndex: number) => {
    const clamped = Math.max(0, Math.min(slides.length - 1, targetIndex));
    setIndex(clamped);
    scrollRef.current?.scrollTo({ x: clamped * pageWidth, animated: true });
  };

  const ctaTitle = isLast
    ? role === 'teacher'
      ? 'Start tracking'
      : 'Open my portal'
    : 'Continue';

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.shell,
          {
            width: pageWidth,
            paddingTop: insets.top + Spacing.sm,
            paddingBottom: Math.max(insets.bottom, Spacing.lg),
          },
        ]}
      >
        <View style={styles.topBar}>
          <Text style={styles.stepCounter}>
            {formatStep(index + 1)} <Text style={styles.stepSlash}>/</Text>{' '}
            {formatStep(slides.length)}
          </Text>
          {!isLast ? (
            <Pressable
              onPress={finish}
              hitSlop={10}
              accessibilityRole="button"
              style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}
            >
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          ) : (
            <View style={styles.skipSpacer} />
          )}
        </View>

        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          scrollEventThrottle={16}
          onScroll={scrollHandler}
          onMomentumScrollEnd={handleMomentumEnd}
          contentContainerStyle={styles.scrollContent}
        >
          {slides.map((slide, slideIdx) => (
            <SlidePage
              key={slide.id}
              slide={slide}
              index={slideIdx}
              pageWidth={pageWidth}
              scrollX={scrollX}
            />
          ))}
        </Animated.ScrollView>

        <View style={styles.footer}>
          <View style={styles.progressRow}>
            {slides.map((slide, segIdx) => (
              <ProgressSegment
                key={slide.id}
                index={segIdx}
                pageWidth={pageWidth}
                scrollX={scrollX}
              />
            ))}
          </View>

          <View style={styles.ctaRow}>
            {index > 0 ? (
              <Pressable
                onPress={() => goTo(index - 1)}
                accessibilityRole="button"
                accessibilityLabel="Previous slide"
                style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
              >
                <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
              </Pressable>
            ) : null}
            <Button
              title={ctaTitle}
              onPress={() => (isLast ? finish() : goTo(index + 1))}
              style={styles.continueBtn}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
  },
  shell: {
    flex: 1,
  },
  topBar: {
    height: 48,
    paddingHorizontal: Spacing.page,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepCounter: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    letterSpacing: 0.4,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  stepSlash: {
    color: Colors.textTertiary,
  },
  skipBtn: {
    paddingVertical: 6,
    paddingHorizontal: Spacing.xs,
  },
  skipText: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  skipSpacer: {
    width: 40,
    height: 32,
  },
  pressed: {
    opacity: 0.65,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
  },
  page: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.page,
    paddingVertical: Spacing.lg,
  },
  slideInner: {
    gap: Spacing.xxl,
  },
  copyBlock: {
    gap: Spacing.sm,
  },
  eyebrow: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    color: Colors.primary,
  },
  title: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 28,
    lineHeight: 34,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  body: {
    ...Typography.body,
    color: Colors.textSecondary,
    maxWidth: 420,
  },
  footer: {
    paddingHorizontal: Spacing.page,
    gap: Spacing.lg,
    paddingTop: Spacing.sm,
  },
  progressRow: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    transformOrigin: 'left center',
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  continueBtn: {
    flex: 1,
  },
});
