import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Card,
  EmptyState,
  Header,
  ListRow,
  Screen,
  SegmentedControl,
  StatusDot,
} from '../../components/ui';
import { useObjections } from '../../context/ObjectionsContext';
import { formatObjectionTarget } from '../../utils/objections';
import { Colors, Spacing } from '../../constants/theme';

type Filter = 'open' | 'resolved' | 'all';

const FILTER_OPTIONS = [
  { value: 'open' as Filter, label: 'Open' },
  { value: 'resolved' as Filter, label: 'Resolved' },
  { value: 'all' as Filter, label: 'All' },
];

export default function ObjectionsListScreen() {
  const router = useRouter();
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  const { objections, loading, role } = useObjections();
  const [filter, setFilter] = useState<Filter>('open');

  const visible = useMemo(
    () =>
      objections.filter(
        (item) =>
          (!studentId || item.studentId === studentId) &&
          (filter === 'all' || (filter === 'open' ? item.status === 'open' : item.status !== 'open'))
      ),
    [objections, filter, studentId]
  );

  const scopedCount = useMemo(
    () => objections.filter((item) => !studentId || item.studentId === studentId).length,
    [objections, studentId]
  );

  return (
    <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
      <Header
        title={role === 'viewer' ? 'My objections' : 'Objections'}
        subtitle={`${scopedCount} ${scopedCount === 1 ? 'thread' : 'threads'}`}
        onBack={() => router.back()}
      />

      <SegmentedControl
        options={FILTER_OPTIONS}
        value={filter}
        onChange={setFilter}
        style={styles.segment}
      />

      {loading ? (
        <Card padded={false}>
          <EmptyState icon="chatbubbles-outline" title="Loading…" />
        </Card>
      ) : visible.length === 0 ? (
        <Card padded={false}>
          <EmptyState
            icon="chatbubbles-outline"
            title="No objections here"
            subtitle="There are no threads matching this filter."
          />
        </Card>
      ) : (
        <Card padded={false}>
          {visible.map((item, index) => {
            const unread = role === 'viewer' ? item.unreadForViewer : item.unreadForTutor;
            const dotColor =
              item.status === 'open'
                ? Colors.statusMutualSkipped
                : item.status === 'resolved'
                  ? Colors.statusTaught
                  : Colors.textTertiary;

            return (
              <ListRow
                key={item.id}
                leading={<StatusDot color={dotColor} size={8} />}
                title={item.studentName}
                subtitle={formatObjectionTarget(item.target)}
                meta={new Date(item.lastMessageAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })}
                trailing={
                  unread ? <StatusDot color={Colors.primary} size={6} /> : undefined
                }
                showChevron
                divider={index < visible.length - 1}
                onPress={() => router.push(`/objections/${item.id}`)}
              />
            );
          })}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: {
    marginBottom: Spacing.lg,
  },
});
