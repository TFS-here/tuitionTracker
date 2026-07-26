import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import GlassCard from '../../components/ui/GlassCard';
import StudentListItem from '../../components/students/StudentListItem';
import { useTuition } from '../../context/TuitionContext';
import { Colors, Fonts, Spacing } from '../../constants/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function StudentsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { students, loading } = useTuition();

  const openAddModal = () => router.push('/modals/student-form');
  const openStudent = (id: string) => router.push(`/student/${id}`);

  return (
    <View style={styles.container}>
      <View pointerEvents="none" style={[styles.glow, styles.glowPurple]} />
      <View pointerEvents="none" style={[styles.glow, styles.glowBlue]} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + Spacing.md, paddingBottom: 140 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>
            {loading ? '—' : `${students.length} TOTAL`}
          </Text>
          <Text style={styles.title}>Students</Text>
        </View>

        {!loading && students.length === 0 && (
          <Animated.View entering={FadeInDown.delay(100)}>
            <GlassCard onPress={openAddModal} style={styles.emptyCard}>
              <View style={styles.emptyIconBadge}>
                <Ionicons name="person-add-outline" size={22} color={Colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No tuitions yet</Text>
              <Text style={styles.emptyText}>
                Tap here to add your first student — name, subject, and rate is all it takes.
              </Text>
            </GlassCard>
          </Animated.View>
        )}

        {students.map((student, index) => (
          <Animated.View key={student.id} entering={FadeInDown.delay(index * 60).springify().damping(16)}>
            <StudentListItem student={student} onPress={() => openStudent(student.id)} />
          </Animated.View>
        ))}
      </ScrollView>

      <AddFab onPress={openAddModal} bottom={96 + insets.bottom} />
    </View>
  );
}

function AddFab({ onPress, bottom }: { onPress: () => void; bottom: number }) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(0.92, { damping: 15, stiffness: 220 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 12, stiffness: 200 });
      }}
      style={[styles.fab, { bottom }, animatedStyle]}
    >
      <LinearGradient
        colors={[Colors.primary, Colors.secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <Ionicons name="add" size={26} color={Colors.textPrimary} />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  glow: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    opacity: 0.14,
  },
  glowPurple: {
    backgroundColor: Colors.primary,
    top: -60,
    right: -90,
  },
  glowBlue: {
    backgroundColor: Colors.secondary,
    top: 300,
    left: -100,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  header: {
    marginBottom: Spacing.lg,
  },
  eyebrow: {
    color: Colors.primary,
    fontSize: 12,
    fontFamily: Fonts.semibold,
    letterSpacing: 1.4,
    marginBottom: 4,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 26,
    fontFamily: Fonts.displayBold,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: 8,
    marginBottom: Spacing.sm,
  },
  emptyIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: Spacing.md,
  },
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: Colors.primary,
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});
