import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { updateProfile } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import GlassCard from '../../components/ui/GlassCard';
import GlassInput from '../../components/ui/GlassInput';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { db } from '../../config/firebase';
import { Colors, Fonts, Radius, Spacing } from '../../constants/theme';

const COMMON_CURRENCIES = ['$', '€', '£', '₹', '৳', '¥'];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { currencySymbol, setCurrencySymbol } = useSettings();
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);

  // Kept as its own state rather than reading user.displayName directly —
  // updateProfile() mutates the existing Firebase User object's fields
  // instead of handing back a new object, so React has no reference change
  // to notice and re-render on. Local state sidesteps that entirely.
  const [name, setName] = useState(user?.displayName ?? '');
  const [draftName, setDraftName] = useState(name);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Phone number — stored in Firestore user doc
  const [phone, setPhone] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [editingPhone, setEditingPhone] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);

  // Boot from local cache immediately (prevents flash/disappear on reload)
  useEffect(() => {
    // Use !== null so an empty string '' is still a valid cached value
    AsyncStorage.getItem('profile_phone').then(cached => {
      if (cached !== null) setPhone(cached);
    });
    AsyncStorage.getItem('profile_name').then(cached => {
      if (cached !== null) setName(cached);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          // Only update phone if Firestore has a non-empty value —
          // avoids overwriting local cache with a stale empty Firestore field
          if (data?.phone) {
            setPhone(data.phone);
            AsyncStorage.setItem('profile_phone', data.phone).catch(() => {});
          }
          if (data?.displayName) {
            setName(data.displayName);
            AsyncStorage.setItem('profile_name', data.displayName).catch(() => {});
          }
        }
      },
      (err) => {
        console.warn('Could not fetch profile info:', err.message);
      }
    );
    return unsub;
  }, [user]);

  const initial = (name || user?.email || '?').charAt(0).toUpperCase();
  const memberSince = user?.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      })
    : null;

  const startEditing = () => {
    setDraftName(name);
    setEditing(true);
  };

  const handleSaveName = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const trimmed = draftName.trim();
      // Optimistic update
      setName(trimmed);
      // Write to AsyncStorage cache first (survives offline)
      await AsyncStorage.setItem('profile_name', trimmed);
      // Write to both Firebase Auth and Firestore — await so Firestore definitely
      // has the data on the next reload
      await Promise.all([
        updateProfile(user, { displayName: trimmed || null }),
        setDoc(doc(db, 'users', user.uid), { displayName: trimmed }, { merge: true }),
      ]);
    } catch {
      Alert.alert('Could not save', 'Try updating your name again.');
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  const handleSavePhone = async () => {
    if (!user) return;
    setSavingPhone(true);
    try {
      const trimmed = draftPhone.trim();
      // Optimistic update
      setPhone(trimmed);
      // Write to AsyncStorage first (survives offline)
      await AsyncStorage.setItem('profile_phone', trimmed);
      // Await Firestore so data is there on next reload
      await setDoc(doc(db, 'users', user.uid), { phone: trimmed }, { merge: true });
    } catch {
      Alert.alert('Could not save', 'Try updating your phone number again.');
    } finally {
      setSavingPhone(false);
      setEditingPhone(false);
    }
  };

  const handleChangePassword = () => {
    router.push('/forgot-password');
  };

  const handleSignOut = () => {
    Alert.alert('Sign out?', "You'll need your email again to sign back in.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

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
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Profile</Text>

        {user ? (
          <Animated.View entering={FadeInDown.delay(80).springify().damping(16)}>
            <GlassCard style={styles.profileCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>

              {editing ? (
                <View style={styles.editRow}>
                  <GlassInput
                    value={draftName}
                    onChangeText={setDraftName}
                    placeholder="Your name"
                    placeholderTextColor={Colors.textMuted}
                    autoFocus
                    autoCapitalize="words"
                    returnKeyType="done"
                    onSubmitEditing={handleSaveName}
                    style={styles.editInput}
                  />
                  <Pressable onPress={handleSaveName} disabled={saving} style={styles.saveButton} hitSlop={8}>
                    <Ionicons name="checkmark" size={18} color={Colors.success} />
                  </Pressable>
                </View>
              ) : (
                <Pressable onPress={startEditing} style={styles.nameRow} hitSlop={8}>
                  <Text style={styles.name}>{name || 'Add your name'}</Text>
                  <Ionicons name="pencil" size={13} color={Colors.textMuted} />
                </Pressable>
              )}

              <Text style={styles.email}>{user.email}</Text>
              {memberSince && <Text style={styles.memberSince}>Member since {memberSince}</Text>}
            </GlassCard>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.delay(80).springify().damping(16)}>
            <GlassCard style={styles.profileCard}>
              <View style={styles.avatar}>
                <Ionicons name="cloud-offline" size={32} color={Colors.primary} />
              </View>
              <Text style={styles.name}>Not logged in</Text>
              <Text style={[styles.subtitle, { textAlign: 'center', marginBottom: Spacing.md, marginTop: 4 }]}>
                Sign in to backup your data and access it anywhere.
              </Text>
              <Pressable style={styles.signInButton} onPress={() => router.push('/login')}>
                <Text style={styles.signInButtonText}>Go to Login</Text>
              </Pressable>
            </GlassCard>
          </Animated.View>
        )}
        {user && (
          <Animated.View entering={FadeInDown.delay(140).springify().damping(16)}>
            <GlassCard style={styles.prefsCard}>
              <Text style={styles.prefsTitle}>ACCOUNT</Text>

              {/* Phone number row */}
              <View style={styles.accountRow}>
                <Ionicons name="call-outline" size={16} color={Colors.textMuted} style={{ marginTop: 1 }} />
                <View style={{ flex: 1 }}>
                  {editingPhone ? (
                    <View style={styles.editRow}>
                      <GlassInput
                        value={draftPhone}
                        onChangeText={setDraftPhone}
                        placeholder="+880 1234 567890"
                        placeholderTextColor={Colors.textMuted}
                        keyboardType="phone-pad"
                        returnKeyType="done"
                        onSubmitEditing={handleSavePhone}
                        style={styles.editInput}
                      />
                      <Pressable onPress={handleSavePhone} disabled={savingPhone} style={styles.saveButton} hitSlop={8}>
                        <Ionicons name="checkmark" size={18} color={Colors.success} />
                      </Pressable>
                      <Pressable onPress={() => setEditingPhone(false)} style={[styles.saveButton, { backgroundColor: Colors.dangerDim }]} hitSlop={8}>
                        <Ionicons name="close" size={16} color={Colors.danger} />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => { setDraftPhone(phone); setEditingPhone(true); }}
                      style={styles.accountRowPressable}
                      hitSlop={8}
                    >
                      <Text style={phone ? styles.accountRowValue : styles.accountRowPlaceholder}>
                        {phone || 'Add phone number'}
                      </Text>
                      <Ionicons name="pencil" size={12} color={Colors.textMuted} />
                    </Pressable>
                  )}
                </View>
              </View>

              <View style={styles.separator} />

              {/* Change password row */}
              <Pressable style={styles.accountRow} onPress={handleChangePassword} hitSlop={8}>
                <Ionicons name="key-outline" size={16} color={Colors.textMuted} />
                <Text style={styles.accountRowValue}>Change Password</Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.textMuted} />
              </Pressable>
            </GlassCard>
          </Animated.View>
        )}
        <Animated.View entering={FadeInDown.delay(120).springify().damping(16)}>
          <GlassCard style={styles.prefsCard}>
            <Text style={styles.prefsTitle}>Preferences</Text>
            <Pressable
              onPress={() => setCurrencyPickerOpen((open) => !open)}
              style={styles.prefRow}
              hitSlop={8}
            >
              <Text style={styles.prefLabel}>Currency</Text>
              <View style={styles.prefValueRow}>
                <Text style={styles.prefValue}>{currencySymbol}</Text>
                <Ionicons
                  name={currencyPickerOpen ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={Colors.textMuted}
                />
              </View>
            </Pressable>

            {currencyPickerOpen && (
              <Animated.View entering={FadeInDown.duration(200)} style={styles.currencyRow}>
                {COMMON_CURRENCIES.map((symbol) => (
                  <Pressable
                    key={symbol}
                    onPress={() => {
                      setCurrencySymbol(symbol);
                      setCurrencyPickerOpen(false);
                    }}
                    style={[styles.currencyChip, symbol === currencySymbol && styles.currencyChipActive]}
                  >
                    <Text
                      style={[
                        styles.currencyChipText,
                        symbol === currencySymbol && styles.currencyChipTextActive,
                      ]}
                    >
                      {symbol}
                    </Text>
                  </Pressable>
                ))}
              </Animated.View>
            )}
          </GlassCard>
        </Animated.View>

        {user && (
          <Animated.View entering={FadeInDown.delay(200).springify().damping(16)}>
            <GlassCard onPress={handleSignOut} style={styles.signOutCard}>
              <View style={styles.signOutRow}>
                <Ionicons name="log-out-outline" size={18} color={Colors.danger} />
                <Text style={styles.signOutText}>Sign Out</Text>
              </View>
            </GlassCard>
          </Animated.View>
        )}
      </ScrollView>
    </View>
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
    top: 320,
    left: -100,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 26,
    fontFamily: Fonts.displayBold,
    marginBottom: Spacing.lg,
  },
  profileCard: {
    alignItems: 'center',
    marginBottom: Spacing.md,
    paddingVertical: Spacing.xl,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primaryDim,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  avatarText: {
    color: Colors.primary,
    fontFamily: Fonts.displayBold,
    fontSize: 28,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  name: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 17,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    width: '100%',
    marginBottom: 4,
  },
  editInput: {
    flex: 1,
  },
  saveButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    backgroundColor: Colors.successDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  email: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 13,
    marginBottom: 2,
  },
  memberSince: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 12,
  },
  prefsCard: {
    marginBottom: Spacing.md,
  },
  prefsTitle: {
    color: Colors.textMuted,
    fontFamily: Fonts.semibold,
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
  },
  prefRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  prefLabel: {
    color: Colors.textPrimary,
    fontFamily: Fonts.medium,
    fontSize: 14,
  },
  prefValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  prefValue: {
    color: Colors.textSecondary,
    fontFamily: Fonts.semibold,
    fontSize: 14,
  },
  currencyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: Spacing.md,
  },
  currencyChip: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencyChipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryDim,
  },
  currencyChipText: {
    color: Colors.textSecondary,
    fontFamily: Fonts.semibold,
    fontSize: 16,
  },
  currencyChipTextActive: {
    color: Colors.primary,
  },
  signOutCard: {
    paddingVertical: Spacing.md,
  },
  signOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutText: {
    color: Colors.danger,
    fontFamily: Fonts.semibold,
    fontSize: 14,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 20,
  },
  signInButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 12,
    borderRadius: Radius.full,
    marginTop: Spacing.sm,
  },
  signInButtonText: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 15,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 40,
  },
  accountRowPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  accountRowValue: {
    color: Colors.textPrimary,
    fontFamily: Fonts.medium,
    fontSize: 14,
    flex: 1,
  },
  accountRowPlaceholder: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 14,
    flex: 1,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.sm,
  },
});
