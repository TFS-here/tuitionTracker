import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Header,
  Input,
  ListRow,
  Screen,
  SectionHeader,
  Sheet,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useRole } from '../../context/RoleContext';
import { useTuition } from '../../context/TuitionContext';
import { exportBackupJson } from '../../utils/backup';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

const CURRENCY_OPTIONS = [
  { symbol: '৳', code: 'BDT', label: 'Bangladeshi Taka' },
  { symbol: '$', code: 'USD', label: 'US Dollar' },
  { symbol: '₹', code: 'INR', label: 'Indian Rupee' },
  { symbol: '€', code: 'EUR', label: 'Euro' },
  { symbol: '£', code: 'GBP', label: 'British Pound' },
  { symbol: '¥', code: 'JPY', label: 'Japanese Yen' },
] as const;

type ActiveSheet = 'none' | 'name' | 'phone' | 'currency';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, emailVerified, signOut } = useAuth();
  const {
    currencySymbol,
    displayName,
    phone,
    setCurrencySymbol,
    setDisplayName,
    setPhone,
  } = useSettings();
  const { clearRole } = useRole();
  const {
    students,
    groups,
    groupStudents,
    attendance,
    groupAttendance,
    payments,
    syncStatus,
    flushSyncQueue,
    retryFailedSync,
  } = useTuition();

  const [activeSheet, setActiveSheet] = useState<ActiveSheet>('none');
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftCurrency, setDraftCurrency] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const memberSince = user?.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      })
    : null;

  const openNameSheet = () => {
    setDraftName(displayName);
    setActiveSheet('name');
  };

  const openPhoneSheet = () => {
    setDraftPhone(phone);
    setActiveSheet('phone');
  };

  const openCurrencySheet = () => {
    setDraftCurrency(currencySymbol);
    setActiveSheet('currency');
  };

  const closeSheet = () => {
    if (!saving) setActiveSheet('none');
  };

  const handleSaveName = async () => {
    if (!user || saving) return;
    setSaving(true);
    try {
      await setDisplayName(draftName);
      setActiveSheet('none');
    } catch {
      Alert.alert('Could not save', 'Try updating your display name again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePhone = async () => {
    if (!user || saving) return;
    setSaving(true);
    try {
      await setPhone(draftPhone);
      setActiveSheet('none');
    } catch {
      Alert.alert('Could not save', 'Try updating your phone number again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectCurrency = async (symbol: string) => {
    if (!symbol.trim() || saving) return;
    setSaving(true);
    try {
      await setCurrencySymbol(symbol);
      setActiveSheet('none');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncRowPress = () => {
    if (!user) return;
    if (syncStatus.failedCount > 0) {
      Alert.alert(
        'Sync issue',
        syncStatus.lastError ?? 'Some changes could not be saved yet.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Try again', onPress: () => retryFailedSync() },
        ]
      );
      return;
    }
    if (syncStatus.pendingCount > 0) {
      void flushSyncQueue();
      return;
    }
    const lastSyncText = syncStatus.lastSyncedAt
      ? `Last updated at ${new Date(syncStatus.lastSyncedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}.`
      : 'All your records are up to date.';
    Alert.alert('Sync status', lastSyncText);
  };

  const handleExportBackup = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportBackupJson({
        students,
        groups,
        groupStudents,
        attendance,
        groupAttendance,
        payments,
        currencySymbol,
      });
    } catch (error) {
      Alert.alert(
        'Export failed',
        error instanceof Error ? error.message : 'Could not export backup file.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign out?', "You'll need your email again to sign back in.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const totalRecords =
    students.length + groups.length + attendance.length + groupAttendance.length + payments.length;

  const syncMeta = !user
    ? { label: 'On device', color: Colors.textSecondary, bg: Colors.surfaceElevated }
    : syncStatus.failedCount > 0
      ? {
          label: `${syncStatus.failedCount} failed`,
          color: Colors.statusTeacherCancelled,
          bg: Colors.statusTeacherCancelledSurface,
        }
      : syncStatus.pendingCount > 0
        ? {
            label: `${syncStatus.pendingCount} waiting`,
            color: Colors.brass,
            bg: Colors.brassSurface,
          }
        : {
            label: 'Up to date',
            color: Colors.statusTaught,
            bg: Colors.statusTaughtSurface,
          };

  const syncSubtitle = !user
    ? 'Sign in to back up and sync across devices'
    : syncStatus.failedCount > 0
      ? 'Tap to see details and try again'
      : syncStatus.pendingCount > 0
        ? 'Tap to save your recent changes now'
        : 'Everything is backed up';

  return (
    <Screen scroll bottomPadding={Spacing.xxl}>
      <Header title="Settings" serif />

      {user ? (
        <Card elevated style={styles.sectionGap}>
          <View style={styles.identityRow}>
            <Avatar name={displayName || user.email || '?'} size={48} />
            <View style={styles.identityCopy}>
              <View style={styles.identityNameRow}>
                <Text style={styles.identityName} numberOfLines={1}>
                  {displayName || 'Add your name'}
                </Text>
                <Pressable
                  onPress={() => {
                    if (!emailVerified) router.push('/verify-email');
                  }}
                  disabled={emailVerified}
                >
                  <Badge
                    label={emailVerified ? 'Verified' : 'Unverified'}
                    color={emailVerified ? Colors.statusTaught : Colors.brass}
                    backgroundColor={
                      emailVerified ? Colors.statusTaughtSurface : Colors.brassSurface
                    }
                  />
                </Pressable>
              </View>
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
        <Card elevated style={styles.sectionGap}>
          <View style={styles.signedOutHeader}>
            <Ionicons name="cloud-offline-outline" size={24} color={Colors.textTertiary} />
            <View style={styles.identityCopy}>
              <Text style={styles.identityName}>Offline mode</Text>
              <Text style={styles.identityEmail}>
                Data stays on this device. Sign in to sync across devices and share records.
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
            <ListRow
              leading={<Ionicons name="person-outline" size={18} color={Colors.textSecondary} />}
              title="Display name"
              subtitle={displayName || 'Not set'}
              showChevron
              divider
              onPress={openNameSheet}
            />
            <ListRow
              leading={<Ionicons name="call-outline" size={18} color={Colors.textSecondary} />}
              title="Phone number"
              subtitle={phone || 'Not set'}
              showChevron
              divider
              onPress={openPhoneSheet}
            />
            <ListRow
              leading={<Ionicons name="key-outline" size={18} color={Colors.textSecondary} />}
              title="Change password"
              subtitle="Send a reset link to your email"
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
          subtitle="Used on dashboard, ledger, and PDF reports"
          trailing={
            <Text style={styles.currencyMeta}>{currencySymbol}</Text>
          }
          showChevron
          onPress={openCurrencySheet}
        />
      </Card>

      <SectionHeader title="Your data" />
      <Card padded={false} style={styles.sectionGap}>
        <ListRow
          leading={
            <Ionicons
              name={
                !user
                  ? 'cloud-offline-outline'
                  : syncStatus.failedCount > 0
                    ? 'alert-circle-outline'
                    : syncStatus.pendingCount > 0
                      ? 'cloud-upload-outline'
                      : 'cloud-done-outline'
              }
              size={18}
              color={syncMeta.color}
            />
          }
          title="Sync status"
          subtitle={syncSubtitle}
          trailing={
            <Badge
              label={syncMeta.label}
              color={syncMeta.color}
              backgroundColor={syncMeta.bg}
            />
          }
          divider
          onPress={user ? handleSyncRowPress : undefined}
        />
        <ListRow
          leading={<Ionicons name="download-outline" size={18} color={Colors.textSecondary} />}
          title={exporting ? 'Preparing export…' : 'Export data'}
          subtitle={
            totalRecords > 0
              ? 'Save a copy of your students and records'
              : 'Download a copy of your register'
          }
          showChevron
          onPress={handleExportBackup}
        />
      </Card>

      <SectionHeader title="Help & app" />
      <Card padded={false} style={styles.sectionGap}>
        <ListRow
          leading={<Ionicons name="document-text-outline" size={18} color={Colors.textSecondary} />}
          title="Reports"
          subtitle="Yearly & lifetime PDF summaries"
          showChevron
          divider
          onPress={() => router.push('/reports')}
        />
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
        <Card padded={false} style={styles.sectionGap}>
          <ListRow
            leading={
              <Ionicons
                name="log-out-outline"
                size={18}
                color={Colors.statusTeacherCancelled}
              />
            }
            title="Sign out"
            onPress={handleSignOut}
          />
        </Card>
      ) : null}

      <Text style={styles.versionFooter}>Tuition Tracker · v{appVersion}</Text>

      {/* Edit Display Name Sheet */}
      <Sheet visible={activeSheet === 'name'} onClose={closeSheet}>
        <Text style={styles.sheetTitle}>Display name</Text>
        <Text style={styles.sheetSubtitle}>
          Shown on exported PDF reports and shared parent portals.
        </Text>
        <Input
          label="Name"
          value={draftName}
          onChangeText={setDraftName}
          placeholder="Your name"
          maxLength={100}
          autoFocus
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={handleSaveName}
          containerStyle={styles.sheetInput}
        />
        <View style={styles.sheetFooter}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={closeSheet}
            disabled={saving}
            style={styles.flex}
          />
          <Button
            title="Save"
            onPress={handleSaveName}
            loading={saving}
            style={styles.flex}
          />
        </View>
      </Sheet>

      {/* Edit Phone Number Sheet */}
      <Sheet visible={activeSheet === 'phone'} onClose={closeSheet}>
        <Text style={styles.sheetTitle}>Phone number</Text>
        <Text style={styles.sheetSubtitle}>
          Optional contact number stored with your tutor profile.
        </Text>
        <Input
          label="Phone"
          value={draftPhone}
          onChangeText={setDraftPhone}
          placeholder="+880 1234 567890"
          keyboardType="phone-pad"
          maxLength={30}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleSavePhone}
          containerStyle={styles.sheetInput}
        />
        <View style={styles.sheetFooter}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={closeSheet}
            disabled={saving}
            style={styles.flex}
          />
          <Button
            title="Save"
            onPress={handleSavePhone}
            loading={saving}
            style={styles.flex}
          />
        </View>
      </Sheet>

      {/* Currency Picker Sheet */}
      <Sheet visible={activeSheet === 'currency'} onClose={closeSheet}>
        <Text style={styles.sheetTitle}>Currency</Text>
        <Text style={styles.sheetSubtitle}>
          Pick a common currency or enter any custom symbol.
        </Text>
        <View style={styles.currencyGrid}>
          {CURRENCY_OPTIONS.map((item) => {
            const active = item.symbol === currencySymbol;
            return (
              <Pressable
                key={item.code}
                onPress={() => handleSelectCurrency(item.symbol)}
                style={[styles.currencyOption, active && styles.currencyOptionActive]}
              >
                <Text style={[styles.currencySymbol, active && styles.currencySymbolActive]}>
                  {item.symbol}
                </Text>
                <View style={styles.currencyTextWrap}>
                  <Text style={styles.currencyCode}>{item.code}</Text>
                  <Text style={styles.currencyLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Input
          label="Custom symbol"
          value={draftCurrency}
          onChangeText={setDraftCurrency}
          placeholder="e.g. AED, PKR, ৳"
          maxLength={10}
          containerStyle={styles.sheetInput}
        />
        <View style={styles.sheetFooter}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={closeSheet}
            disabled={saving}
            style={styles.flex}
          />
          <Button
            title="Apply"
            onPress={() => handleSelectCurrency(draftCurrency)}
            loading={saving}
            disabled={!draftCurrency.trim()}
            style={styles.flex}
          />
        </View>
      </Sheet>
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
  identityNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  signedOutHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  identityCopy: {
    flex: 1,
    minWidth: 0,
  },
  identityName: {
    fontFamily: Fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  identityEmail: {
    ...Typography.caption,
    marginTop: 2,
  },
  memberSince: {
    ...Typography.micro,
    fontFamily: Fonts.mono,
    marginTop: 4,
  },
  signInButton: {
    marginTop: Spacing.lg,
  },
  currencyMeta: {
    fontFamily: Fonts.monoMedium,
    fontSize: 15,
    color: Colors.textPrimary,
    marginRight: Spacing.xs,
  },
  versionFooter: {
    ...Typography.micro,
    fontFamily: Fonts.mono,
    color: Colors.textTertiary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  sheetTitle: {
    ...Typography.h1,
    fontFamily: Fonts.serifMedium,
  },
  sheetSubtitle: {
    ...Typography.caption,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  sheetInput: {
    marginBottom: Spacing.lg,
  },
  sheetFooter: {
    flexDirection: 'row',
    gap: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  flex: {
    flex: 1,
  },
  currencyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  currencyOption: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  currencyOptionActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySurface,
  },
  currencySymbol: {
    fontFamily: Fonts.semibold,
    fontSize: 18,
    color: Colors.textSecondary,
    width: 24,
    textAlign: 'center',
  },
  currencySymbolActive: {
    color: Colors.primary,
  },
  currencyTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  currencyCode: {
    fontFamily: Fonts.monoMedium,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  currencyLabel: {
    ...Typography.micro,
    color: Colors.textTertiary,
  },
});
