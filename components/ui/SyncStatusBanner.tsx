import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SyncStatusSnapshot } from '../../sync/types';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';

interface SyncStatusBannerProps {
  status: SyncStatusSnapshot;
  onSyncNow: () => void;
  onRetryFailed: () => void;
}

export default function SyncStatusBanner({
  status,
  onSyncNow,
  onRetryFailed,
}: SyncStatusBannerProps) {
  if (status.pendingCount === 0 && status.failedCount === 0) {
    return null;
  }

  const hasFailures = status.failedCount > 0;
  const accent = hasFailures ? Colors.statusTeacherCancelled : Colors.brass;
  const surface = hasFailures ? Colors.statusTeacherCancelledSurface : Colors.brassSurface;

  const label = hasFailures
    ? `${status.failedCount} ${status.failedCount === 1 ? 'change' : 'changes'} could not sync`
    : status.isFlushing
      ? `Syncing ${status.pendingCount} ${status.pendingCount === 1 ? 'change' : 'changes'}…`
      : `${status.pendingCount} ${status.pendingCount === 1 ? 'change' : 'changes'} waiting to sync`;

  const actionLabel = hasFailures ? 'Retry' : 'Sync now';

  const handlePressRow = () => {
    if (!status.lastError) return;
    Alert.alert(hasFailures ? 'Sync error' : 'Waiting to sync', status.lastError);
  };

  return (
    <View style={[styles.container, { backgroundColor: surface, borderColor: accent }]}>
      <Pressable style={styles.main} onPress={handlePressRow} disabled={!status.lastError}>
        <Ionicons
          name={hasFailures ? 'alert-circle-outline' : 'cloud-upload-outline'}
          size={16}
          color={accent}
        />
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
      <Pressable
        onPress={hasFailures ? onRetryFailed : onSyncNow}
        hitSlop={8}
        style={styles.action}
      >
        <Text style={[styles.actionText, { color: accent }]}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    marginRight: Spacing.sm,
  },
  label: {
    ...Typography.caption,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  action: {
    paddingVertical: 2,
    paddingHorizontal: Spacing.xs,
  },
  actionText: {
    ...Typography.micro,
    fontWeight: '600',
  },
});
