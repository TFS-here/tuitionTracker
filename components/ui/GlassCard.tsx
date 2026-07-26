import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Blur, Colors, Radius } from '../../constants/theme';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  radius?: number;
  padded?: boolean;
  onPress?: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function GlassCard({
  children,
  style,
  intensity = Blur.card,
  radius = Radius.lg,
  padded = true,
  onPress,
}: GlassCardProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const inner = (
    <View style={[styles.wrapper, { borderRadius: radius }, style]}>
      {/*
        iOS renders a true frosted blur here. Android's real-time blur
        (blurMethod="dimezisBlurView") needs the blurred content wrapped in
        a separate BlurTargetView and currently has known issues inside RN
        <Modal> — which the upcoming "Add Student" flow relies on. Until
        that's wired up and tested end-to-end, Android uses this translucent
        tinted overlay instead, which still reads as glass, just without the
        content behind it visibly blurring.
      */}
      <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFillObject, styles.overlay, { borderRadius: radius }]} />
      <View style={padded ? styles.padding : undefined}>{children}</View>
    </View>
  );

  if (!onPress) return inner;

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(0.97, { damping: 15, stiffness: 220 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 12, stiffness: 200 });
      }}
      style={animatedStyle}
    >
      {inner}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    borderTopColor: Colors.borderLight, // fakes a light catching the top edge
  },
  overlay: {
    backgroundColor: Colors.surface,
  },
  padding: {
    padding: 20,
  },
});
