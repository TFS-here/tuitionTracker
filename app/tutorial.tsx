import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  ListRenderItemInfo,
  ListViewToken,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AttendanceStrip, Button, SplitBar, StatusDot } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { AppRole } from '../context/RoleContext';
import { completeTutorial } from '../utils/tutorial';
import { Colors, Fonts, Motion, Radius, Spacing, Typography } from '../constants/theme';

const SHARE_ILLUSTRATION = require('../assets/images/onboarding-share.jpg');

type VisualKind = 'ledger' | 'roster' | 'calendar' | 'shareImage';

interface TutorialSlide {
  id: string;
  visual: VisualKind;
  title: string;
  body: string;
}

const TEACHER_SLIDES: TutorialSlide[] = [
  {
    id: 'teacher-welcome',
    visual: 'ledger',
    title: 'Everything about your tuitions, in one place',
    body: 'Keep individual students, group batches, monthly earnings, and payments organized like a quiet desk register.',
  },
  {
    id: 'teacher-students',
    visual: 'roster',
    title: 'Students & groups',
    body: 'Add individual students or group batches with their schedule, monthly rate, and billing type (flat monthly or per-class).',
  },
  {
    id: 'teacher-attendance',
    visual: 'calendar',
    title: 'Attendance & payments',
    body: 'Tap a class to mark it taught, cancelled, or skipped. Mark any month paid or pending and export clean PDF statements.',
  },
  {
    id: 'teacher-share',
    visual: 'shareImage',
    title: 'Share with parents',
    body: 'Grant read-only access to specific sections—attendance, payments, or reports—and reply to any objection in the same thread.',
  },
];

const STUDENT_SLIDES: TutorialSlide[] = [
  {
    id: 'student-welcome',
    visual: 'ledger',
    title: 'See your tuition record, shared by your teacher',
    body: 'All updates appear in one calm, read-only view linked to your verified email address.',
  },
  {
    id: 'student-sections',
    visual: 'calendar',
    title: "What you'll see",
    body: 'Only the sections your teacher has enabled for you: attendance history, monthly payments, and downloadable reports.',
  },
  {
    id: 'student-objections',
    visual: 'shareImage',
    title: 'Something look wrong?',
    body: 'Raise an objection on any attendance date or payment month. Your teacher replies directly in the same thread.',
  },
];

export default function TutorialScreen() {
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();
  const role: AppRole = roleParam === 'student' ? 'student' : 'teacher';
  const slides = role === 'teacher' ? TEACHER_SLIDES : STUDENT_SLIDES;

  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const listRef = useRef<FlatList<TutorialSlide>>(null);
  const [index, setIndex] = useState(0);

  const isLast = index === slides.length - 1;
  const pageWidth = Math.min(width, 720);

  const contentOpacity = useSharedValue(1);
  useEffect(() => {
    contentOpacity.value = 0.7;
    contentOpacity.value = withTiming(1, {
      duration: Motion.transitionFast,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [index, contentOpacity]);

  const fadeStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
  }));

  const finish = async () => {
    await completeTutorial(role, user?.uid);
    router.replace(role === 'teacher' ? '/(tabs)' : '/viewer');
  };

  const next = () => {
    if (isLast) return finish();
    listRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  const back = () => {
    if (index === 0) return;
    listRef.current?.scrollToIndex({ index: index - 1, animated: true });
  };

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
      const nextIndex = viewableItems[0]?.index;
      if (typeof nextIndex === 'number') setIndex(nextIndex);
    },
    []
  );

  const renderSlide = ({ item }: ListRenderItemInfo<TutorialSlide>) => (
    <View style={[styles.page, { width: pageWidth }]}>
      <Animated.View style={[styles.slideInner, fadeStyle]}>
        <View style={styles.visualSlot}>
          <SlideVisual kind={item.visual} />
        </View>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>
      </Animated.View>
    </View>
  );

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
          <Text style={styles.brand}>Tuition Tracker</Text>
          {!isLast ? (
            <Button
              title="Skip"
              variant="tertiary"
              fullWidth={false}
              onPress={finish}
              style={styles.skipBtn}
            />
          ) : (
            <View style={styles.skipPlaceholder} />
          )}
        </View>

        <FlatList
          ref={listRef}
          data={slides}
          renderItem={renderSlide}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          getItemLayout={(_, itemIndex) => ({
            length: pageWidth,
            offset: pageWidth * itemIndex,
            index: itemIndex,
          })}
        />

        <View style={styles.footer}>
          <View style={styles.dots}>
            {slides.map((slide, dotIndex) => (
              <View
                key={slide.id}
                style={[styles.dot, dotIndex === index && styles.dotActive]}
              />
            ))}
          </View>

          <View style={styles.actions}>
            {index > 0 ? (
              <Button
                title="Back"
                variant="secondary"
                fullWidth={false}
                onPress={back}
                style={styles.actionBtn}
              />
            ) : (
              <View style={styles.actionSpacer} />
            )}
            <Button
              title={isLast ? 'Get Started' : 'Next'}
              variant="primary"
              fullWidth={false}
              onPress={next}
              style={styles.actionBtn}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function SlideVisual({ kind }: { kind: VisualKind }) {
  if (kind === 'shareImage') {
    return (
      <Image
        source={SHARE_ILLUSTRATION}
        style={styles.shareImage}
        resizeMode="contain"
      />
    );
  }

  if (kind === 'ledger') {
    return (
      <View style={styles.previewCard}>
        <View style={styles.previewAccent} />
        <View style={styles.previewHeader}>
          <Text style={styles.previewCaption}>Monthly ledger</Text>
          <Text style={styles.previewMono}>Dec 2026</Text>
        </View>
        <Text style={styles.previewHero}>৳18,400</Text>
        <SplitBar
          height={6}
          segments={[
            { value: 13200, color: Colors.statusTaught },
            { value: 5200, color: Colors.brass },
          ]}
          style={styles.previewBar}
        />
        <View style={styles.previewBars}>
          {[32, 46, 38, 54, 48, 66].map((h, i) => (
            <View
              key={i}
              style={[
                styles.miniBar,
                {
                  height: h * 0.6,
                  backgroundColor: i === 5 ? Colors.primary : 'rgba(239, 233, 222, 0.16)',
                },
              ]}
            />
          ))}
        </View>
      </View>
    );
  }

  if (kind === 'roster') {
    const rows: Array<{
      name: string;
      meta: string;
      dotColor: string;
      strip: Array<'taught' | 'studentCancelled' | 'teacherCancelled' | 'mutualSkipped'>;
    }> = [
      {
        name: 'Ariana Chen',
        meta: 'Mathematics · 3d/wk',
        dotColor: '#6B5A8E',
        strip: ['taught', 'taught', 'studentCancelled', 'taught', 'taught'],
      },
      {
        name: 'Saturday Physics',
        meta: 'Group · 6 members',
        dotColor: '#3D6E85',
        strip: ['taught', 'mutualSkipped', 'taught', 'taught'],
      },
      {
        name: 'Rohan Mehta',
        meta: 'Chemistry · 12d/mo',
        dotColor: '#2E7259',
        strip: ['taught', 'teacherCancelled', 'taught', 'taught', 'taught'],
      },
    ];
    return (
      <View style={styles.previewCard}>
        {rows.map((row, idx) => (
          <View
            key={row.name}
            style={[styles.rosterRow, idx < rows.length - 1 && styles.rosterDivider]}
          >
            <View style={[styles.rosterAvatar, { backgroundColor: row.dotColor }]}>
              <Text style={styles.rosterInitial}>{row.name[0]}</Text>
            </View>
            <View style={styles.rosterCopy}>
              <Text style={styles.rosterName}>{row.name}</Text>
              <Text style={styles.rosterMeta}>{row.meta}</Text>
            </View>
            <AttendanceStrip statuses={row.strip} slots={5} size={6} />
          </View>
        ))}
      </View>
    );
  }

  // calendar preview with all four distinct status dots
  const days = [
    { d: '1', c: Colors.statusTaught },
    { d: '2', c: null },
    { d: '3', c: Colors.statusStudentCancelled },
    { d: '4', c: null },
    { d: '5', c: Colors.statusTaught },
    { d: '6', c: Colors.statusMutualSkipped },
    { d: '7', c: null },
    { d: '8', c: Colors.statusTaught },
    { d: '9', c: null },
    { d: '10', c: Colors.statusTeacherCancelled },
    { d: '11', c: Colors.statusTaught },
    { d: '12', c: null },
    { d: '13', c: Colors.statusTaught },
    { d: '14', c: Colors.statusTaught, today: true },
  ];

  return (
    <View style={styles.previewCard}>
      <View style={styles.calGrid}>
        {days.map((item) => (
          <View key={item.d} style={[styles.calCell, item.today && styles.calToday]}>
            <Text style={styles.calNum}>{item.d}</Text>
            <View
              style={[
                styles.calDot,
                { backgroundColor: item.c ?? 'transparent' },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <LegendItem color={Colors.statusTaught} label="Taught" />
        <LegendItem color={Colors.statusStudentCancelled} label="Student cancel" />
        <LegendItem color={Colors.statusTeacherCancelled} label="Teacher cancel" />
        <LegendItem color={Colors.statusMutualSkipped} label="Mutual skip" />
      </View>
    </View>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <StatusDot color={color} size={7} />
      <Text style={styles.legendLabel}>{label}</Text>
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
  brand: {
    fontFamily: Fonts.serifMedium,
    fontSize: 18,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  skipBtn: {
    paddingHorizontal: Spacing.sm,
  },
  skipPlaceholder: {
    width: 48,
    height: 40,
  },
  page: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.page,
  },
  slideInner: {
    alignItems: 'center',
  },
  visualSlot: {
    width: '100%',
    maxWidth: 320,
    minHeight: 230,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xxl,
  },
  shareImage: {
    width: 240,
    height: 240,
  },
  previewCard: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopColor: Colors.highlightTop,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    overflow: 'hidden',
  },
  previewAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: Colors.primary,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewCaption: {
    ...Typography.caption,
  },
  previewMono: {
    ...Typography.mono,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  previewHero: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 32,
    lineHeight: 38,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: Spacing.xs,
  },
  previewBar: {
    marginTop: Spacing.md,
  },
  previewBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 48,
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  miniBar: {
    flex: 1,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  rosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  rosterDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  rosterAvatar: {
    width: 30,
    height: 30,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rosterInitial: {
    fontFamily: Fonts.semibold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  rosterCopy: {
    flex: 1,
  },
  rosterName: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    lineHeight: 17,
    color: Colors.textPrimary,
  },
  rosterMeta: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.textTertiary,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'space-between',
  },
  calCell: {
    width: '12.5%',
    aspectRatio: 0.9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  calToday: {
    borderColor: Colors.primary,
  },
  calNum: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  calDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.md,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendLabel: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  title: {
    ...Typography.titleSerif,
    textAlign: 'center',
    maxWidth: 320,
  },
  body: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.md,
    maxWidth: 320,
  },
  footer: {
    paddingHorizontal: Spacing.page,
    gap: Spacing.xl,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
  },
  dotActive: {
    width: 22,
    backgroundColor: Colors.primary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  actionBtn: {
    flex: 1,
  },
  actionSpacer: {
    flex: 1,
  },
});
