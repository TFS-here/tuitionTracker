import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Button, Card, Screen } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { AppRole, useRole } from '../context/RoleContext';
import { hasCompletedTutorial } from '../utils/tutorial';
import { Colors, Fonts, Spacing, Typography } from '../constants/theme';

export default function RoleSelectScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { selectRole } = useRole();
  const [selected, setSelected] = useState<AppRole | null>(null);

  const choose = async (role: AppRole) => {
    setSelected(role);
    const completed = await hasCompletedTutorial(role, user?.uid);
    selectRole(role);
    router.replace(
      completed
        ? role === 'teacher'
          ? '/(tabs)'
          : '/viewer'
        : { pathname: '/tutorial', params: { role } }
    );
  };

  return (
    <Screen safeBottom contentContainerStyle={styles.centered}>
      <View style={styles.header}>
        <Ionicons name="school-outline" size={26} color={Colors.primary} />
        <Text style={styles.title}>Choose a workspace</Text>
        <Text style={styles.subtitle}>
          Select how you want to use this session. You can switch anytime from Profile.
        </Text>
      </View>

      <View style={styles.cards}>
        <RoleCard
          icon="briefcase-outline"
          title="Teacher"
          body="Manage students, groups, attendance, payments, and PDF reports."
          active={selected === 'teacher'}
          onPress={() => choose('teacher')}
        />
        <RoleCard
          icon="person-outline"
          title="Student or parent"
          body="View attendance, payments, and reports shared with your email."
          active={selected === 'student'}
          onPress={() => choose('student')}
        />
      </View>

      <View style={styles.footer}>
        {user?.email ? <Text style={styles.account}>{user.email}</Text> : null}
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

function RoleCard({
  icon,
  title,
  body,
  active,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Card
      onPress={onPress}
      style={active ? styles.cardActive : undefined}
      contentStyle={styles.roleContent}
    >
      <Ionicons
        name={icon}
        size={22}
        color={active ? Colors.primary : Colors.textSecondary}
      />
      <View style={styles.roleCopy}>
        <Text style={styles.roleTitle}>{title}</Text>
        <Text style={styles.roleBody}>{body}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textTertiary} />
    </Card>
  );
}

const styles = StyleSheet.create({
  centered: {
    justifyContent: 'center',
    gap: Spacing.xl,
  },
  header: {
    gap: Spacing.xs + 2,
  },
  title: {
    ...Typography.titleSerif,
    marginTop: Spacing.xs,
  },
  subtitle: {
    ...Typography.caption,
  },
  cards: {
    gap: Spacing.md,
  },
  cardActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  roleContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xl,
  },
  roleCopy: {
    flex: 1,
  },
  roleTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textPrimary,
  },
  roleBody: {
    ...Typography.caption,
    marginTop: 2,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  account: {
    ...Typography.micro,
  },
});
