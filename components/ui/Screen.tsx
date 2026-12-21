import React, { useEffect } from 'react';
import {
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Colors, Motion, Spacing } from '../../constants/theme';

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  /** Disable horizontal page padding (e.g., when a child needs edge-to-edge layout). */
  padded?: boolean;
  /** Include bottom safe-area inset in scroll/container padding. Set true for non-tab screens. */
  safeBottom?: boolean;
  /** Extra bottom padding (e.g., to clear tab bar or fixed footer). */
  bottomPadding?: number;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  animate?: boolean;
}

export default function Screen({
  children,
  scroll = false,
  padded = true,
  safeBottom = false,
  bottomPadding,
  style,
  contentContainerStyle,
  keyboardShouldPersistTaps = 'handled',
  animate = true,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const opacity = useSharedValue(animate ? 0 : 1);
  const translateY = useSharedValue(animate ? Motion.slideOffset : 0);

  useEffect(() => {
    if (!animate) return;
    const timing = {
      duration: Motion.duration,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    };
    opacity.value = withTiming(1, timing);
    translateY.value = withTiming(0, timing);
  }, [animate, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const resolvedBottom = (bottomPadding ?? 0) + (safeBottom ? insets.bottom : 0);
  const horizontalPadding = padded ? Spacing.page : 0;

  return (
    <View style={[styles.root, { paddingTop: insets.top }, style]}>
      <Animated.View style={[styles.flex, animatedStyle]}>
        {scroll ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            contentContainerStyle={[
              {
                paddingHorizontal: horizontalPadding,
                paddingTop: Spacing.sm,
                paddingBottom: resolvedBottom || Spacing.xxl,
              },
              contentContainerStyle,
            ]}
          >
            {children}
          </ScrollView>
        ) : (
          <View
            style={[
              styles.flex,
              {
                paddingHorizontal: horizontalPadding,
                paddingBottom: resolvedBottom,
              },
              contentContainerStyle,
            ]}
          >
            {children}
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
});
