import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { updateProfile } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import {
  Avatar,
  Button,
  Card,
  Header,
  Input,
  ListRow,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useRole } from '../../context/RoleContext';
import { db } from '../../config/firebase';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

const COMMON_CURRENCIES = ['$', '€', '£', '₹', '৳', '¥'];

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { currencySymbol, setCurrencySymbol } = useSettings();
  const { clearRole } = useRole();

  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);

  const [name, setName] = useState(user?.displayName ?? '');
  const [draftName, setDraftName] = useState(name);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [phone, setPhone] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [editingPhone, setEditingPhone] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('profile_phone').then((cached) => {
      if (cached !== null) setPhone(cached);
    });
    AsyncStorage.getItem('profile_name').then((cached) => {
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

  const memberSince = user?.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      })
    : null;

  const startEditingName = () => {
    setDraftName(name);
    setEditing(true);
  };

  const handleSaveName = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const trimmed = draftName.trim();
      setName(trimmed);
      await AsyncStorage.setItem('profile_name', trimmed);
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
      setPhone(trimmed);
      await AsyncStorage.setItem('profile_phone', trimmed);
      await setDoc(doc(db, 'users', user.uid), { phone: trimmed }, { merge: true });
    } catch {
      Alert.alert('Could not save', 'Try updating your phone number again.');
    } finally {
      setSavingPhone(false);
      setEditingPhone(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign out?', "You'll need your email again to sign back in.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <Screen scroll bottomPadding={Spacing.xxl}>
      <Header title="Profile" serif />

      {user ? (
        <Card style={styles.sectionGap}>
          <View style={styles.identityRow}>
            <Avatar name={name || user.email || '?'} size={48} />
            <View style={styles.identityCopy}>
              <Text style={styles.identityName} numberOfLines={1}>
                {name || 'Add your name'}
              </Text>
              <Text style={styles.identityEmail} numberOfLines={1}>
                {user.email}
              </Text>
              {memberSince ? (
                <Text style={styles.memberSince}>Member since {memberSince}</Text>
              ) : null}
            </View>
          </View>
        </Card>
      ) : (
        <Card style={styles.sectionGap}>
          <View style={styles.signedOutHeader}>
            <Ionicons name="cloud-offline-outline" size={24} color={Colors.textTertiary} />
            <View style={styles.identityCopy}>
              <Text style={styles.identityName}>Offline mode</Text>
              <Text style={styles.identityEmail}>
                Data is stored on this device. Sign in to sync across devices and share records.
              </Text>
            </View>
          </View>
          <Button
            title="Sign in"
            onPress={() => router.push('/login')}
            style={styles.signInButton}
          />
        </Card>
      )}

      {user ? (
        <>
          <SectionHeader title="Account" />
          <Card padded={false} style={styles.sectionGap}>
            {editing ? (
              <View style={styles.inlineEditor}>
                <Input
                  label="Display name"
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Your name"
                  autoFocus
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={handleSaveName}
                />
                <View style={styles.editorActions}>
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setEditing(false)}
                    fullWidth={false}
                    style={styles.editorBtn}
                  />
                  <Button
                    title="Save"
                    onPress={handleSaveName}
                    loading={saving}
                    fullWidth={false}
                    style={styles.editorBtn}
                  />
                </View>
              </View>
            ) : (
              <ListRow
                leading={<Ionicons name="person-outline" size={18} color={Colors.textSecondary} />}
                title="Display name"
                subtitle={name || 'Not set'}
                showChevron
                divider
                onPress={startEditingName}
              />
            )}

            {editingPhone ? (
              <View style={[styles.inlineEditor, styles.editorDivider]}>
                <Input
                  label="Phone number"
                  value={draftPhone}
                  onChangeText={setDraftPhone}
                  placeholder="+880 1234 567890"
                  keyboardType="phone-pad"
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={handleSavePhone}
                />
                <View style={styles.editorActions}>
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setEditingPhone(false)}
                    fullWidth={false}
                    style={styles.editorBtn}
                  />
                  <Button
                    title="Save"
                    onPress={handleSavePhone}
                    loading={savingPhone}
                    fullWidth={false}
                    style={styles.editorBtn}
                  />
                </View>
              </View>
            ) : (
              <ListRow
                leading={<Ionicons name="call-outline" size={18} color={Colors.textSecondary} />}
                title="Phone number"
                subtitle={phone || 'Not set'}
                showChevron
                divider
                onPress={() => {
                  setDraftPhone(phone);
                  setEditingPhone(true);
                }}
              />
            )}

            <ListRow
              leading={<Ionicons name="key-outline" size={18} color={Colors.textSecondary} />}
              title="Change password"
              showChevron
              onPress={() => router.push('/forgot-password')}
            />
          </Card>
        </>
      ) : null}

      <SectionHeader title="Preferences" />
      <Card padded={false} style={styles.sectionGap}>
        <ListRow
          leading={<Ionicons name="cash-outline" size={18} color={Colors.textSecondary} />}
          title="Currency"
          meta={currencySymbol}
          trailing={
            <Ionicons
              name={currencyPickerOpen ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={Colors.textTertiary}
            />
          }
          onPress={() => setCurrencyPickerOpen((open) => !open)}
        />
        {currencyPickerOpen ? (
          <View style={styles.currencyRow}>
            {COMMON_CURRENCIES.map((symbol) => {
              const active = symbol === currencySymbol;
              return (
                <Pressable
                  key={symbol}
                  onPress={() => {
                    setCurrencySymbol(symbol);
                    setCurrencyPickerOpen(false);
                  }}
                  style={[styles.currencyChip, active && styles.currencyChipActive]}
                >
                  <Text style={[styles.currencyText, active && styles.currencyTextActive]}>
                    {symbol}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Card>

      <SectionHeader title="Support" />
      <Card padded={false} style={styles.sectionGap}>
        <ListRow
          leading={<Ionicons name="book-outline" size={18} color={Colors.textSecondary} />}
          title="App tutorial"
          subtitle="Students, groups, attendance, payments, and sharing"
          showChevron
          divider={Boolean(user)}
          onPress={() => router.push({ pathname: '/tutorial', params: { role: 'teacher' } })}
        />
        {user ? (
          <ListRow
            leading={
              <Ionicons name="swap-horizontal-outline" size={18} color={Colors.textSecondary} />
            }
            title="Switch role"
            subtitle="Change between teacher and student view"
            showChevron
            onPress={() => {
              clearRole();
              router.replace('/role-select');
            }}
          />
        ) : null}
      </Card>

      {user ? (
        <Button title="Sign out" variant="danger" onPress={handleSignOut} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionGap: {
    marginBottom: Spacing.xl,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  signedOutHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  identityCopy: {
    flex: 1,
  },
  identityName: {
    fontFamily: Fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textPrimary,
  },
  identityEmail: {
    ...Typography.caption,
    marginTop: 2,
  },
  memberSince: {
    ...Typography.micro,
    marginTop: 2,
  },
  signInButton: {
    marginTop: Spacing.lg,
  },
  inlineEditor: {
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  editorDivider: {
    borderTopWidth: 0,
  },
  editorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  editorBtn: {
    height: 40,
    paddingHorizontal: Spacing.lg,
  },
  currencyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  currencyChip: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencyChipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  currencyText: {
    fontFamily: Fonts.medium,
    fontSize: 16,
    color: Colors.textSecondary,
  },
  currencyTextActive: {
    color: Colors.primary,
    fontFamily: Fonts.semibold,
  },
});
