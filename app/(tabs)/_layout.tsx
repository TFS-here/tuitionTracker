import React from 'react';
import { ColorValue, StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radius } from '../../constants/theme';

function iconColor(color: ColorValue) {
  return typeof color === 'number' || color == null ? undefined : color;
}

function TabIcon({
  focused,
  activeName,
  inactiveName,
  color,
}: {
  focused: boolean;
  activeName: React.ComponentProps<typeof Ionicons>['name'];
  inactiveName: React.ComponentProps<typeof Ionicons>['name'];
  color: ColorValue;
}) {
  return (
    <View style={styles.iconWrap}>
      {focused ? <View style={styles.activeIndicator} /> : null}
      <Ionicons
        name={focused ? activeName : inactiveName}
        size={20}
        color={iconColor(color)}
      />
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textTertiary,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.item,
        tabBarStyle: [
          styles.tabBar,
          {
            height: 60 + bottomInset,
            paddingBottom: bottomInset,
          },
        ],
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              activeName="grid"
              inactiveName="grid-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="students"
        options={{
          title: 'Students',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              activeName="people"
              inactiveName="people-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              activeName="settings"
              inactiveName="settings-outline"
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#181613',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingTop: 4,
    elevation: 0,
  },
  item: {
    paddingTop: 2,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 28,
  },
  activeIndicator: {
    position: 'absolute',
    top: -7,
    width: 22,
    height: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: Fonts.medium,
  },
});
