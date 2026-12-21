import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  Header,
  ListRow,
  Screen,
  SectionHeader,
  SegmentedControl,
  StatusDot,
} from '../../components/ui';
import { db } from '../../config/firebase';
import { useViewer } from '../../context/ViewerContext';
import { useAuth } from '../../context/AuthContext';
import { useObjections } from '../../context/ObjectionsContext';
import { useRole } from '../../context/RoleContext';
import { AttendanceRecord, PaymentRecord, Student, StudentGroup, ViewerGrant } from '../../types';
import { normalizeAttendanceRecord, STATUS_META } from '../../utils/attendance';
import { toMonthKey } from '../../utils/date';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

interface SharedActivityItem {
  id: string;
  date: string;
  status: AttendanceRecord['status'];
}

interface SharedSnapshot {
  subject: string | null;
  color: string | null;
  isGroup: boolean;
  attendance: SharedActivityItem[];
  payments: PaymentRecord[];
  loading: boolean;
}

const emptySnapshot: SharedSnapshot = {
  subject: null,
  color: null,
  isGroup: false,
  attendance: [],
  payments: [],
  loading: true,
};

type PortalTab = 'overview' | 'teachers';

const TAB_OPTIONS = [
  { value: 'overview' as PortalTab, label: 'Overview' },
  { value: 'teachers' as PortalTab, label: 'Teachers' },
];

const shortDate = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

export default function StudentDashboard() {
  const router = useRouter();
  const { grants, loading } = useViewer();
  const { user, signOut } = useAuth();
  const { clearRole } = useRole();
  const { objections, unreadCount } = useObjections();

  const [tab, setTab] = useState<PortalTab>('overview');
  const [records, setRecords] = useState<Record<string, SharedSnapshot>>({});

  const currentMonthKey = toMonthKey(new Date());
  const currentMonthLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  useEffect(() => {
    const activeIds = new Set(grants.map((grant) => grant.tutorUid));
    setRecords((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => activeIds.has(id)))
    );

    const cleanups: Array<() => void> = [];

    grants.forEach((grant) => {
      const update = (patch: Partial<SharedSnapshot>) =>
        setRecords((current) => ({
          ...current,
          [grant.tutorUid]: {
            ...(current[grant.tutorUid] ?? emptySnapshot),
            ...patch,
          },
        }));

      if (grant.groupId) {
        update({ isGroup: true });
        getDoc(doc(db, 'users', grant.tutorUid, 'groups', grant.groupId))
          .then((snapshot) => {
            const groupData = snapshot.exists() ? (snapshot.data() as StudentGroup) : null;
            update({
              subject: groupData?.subject ?? null,
              color: groupData?.color ?? null,
              isGroup: true,
              loading: false,
            });
          })
          .catch((error) => {
            console.warn('[viewer dashboard] group read failed', error);
            update({ isGroup: true, loading: false });
          });

        if (grant.sections.attendance) {
          cleanups.push(
            onSnapshot(
              query(
                collection(db, 'users', grant.tutorUid, 'groupAttendance'),
                where('groupId', '==', grant.groupId)
              ),
              (snapshot) => {
                const items = snapshot.docs.map((item) => {
                  const raw = item.data() as AttendanceRecord;
                  const normalized = normalizeAttendanceRecord({
                    id: item.id,
                    studentId: grant.groupId ?? '',
                    date: raw.date,
                    status: raw.status,
                  });
                  return {
                    id: normalized.id,
                    date: normalized.date,
                    status: normalized.status,
                  };
                });
                update({ attendance: items, loading: false });
              },
              (error) => console.warn('[viewer dashboard] group attendance listener failed', error)
            )
          );
        }
      } else if (grant.studentId) {
        getDoc(doc(db, 'users', grant.tutorUid, 'students', grant.studentId))
          .then((snapshot) => {
            const studentData = snapshot.exists() ? (snapshot.data() as Student) : null;
            update({
              subject: studentData?.subject ?? null,
              color: studentData?.color ?? null,
              isGroup: false,
              loading: false,
            });
          })
          .catch((error) => {
            console.warn('[viewer dashboard] student read failed', error);
            update({ loading: false });
          });

        if (grant.sections.attendance) {
          cleanups.push(
            onSnapshot(
              query(
                collection(db, 'users', grant.tutorUid, 'attendance'),
                where('studentId', '==', grant.studentId)
              ),
              (snapshot) =>
                update({
                  attendance: snapshot.docs.map((item) => {
                    const normalized = normalizeAttendanceRecord({
                      id: item.id,
                      ...item.data(),
                    } as AttendanceRecord);
                    return {
                      id: normalized.id,
                      date: normalized.date,
                      status: normalized.status,
                    };
                  }),
                }),
              (error) => console.warn('[viewer dashboard] attendance listener failed', error)
            )
          );
        }

        if (grant.sections.payments) {
          cleanups.push(
            onSnapshot(
              query(
                collection(db, 'users', grant.tutorUid, 'payments'),
                where('studentId', '==', grant.studentId)
              ),
              (snapshot) =>
                update({
                  payments: snapshot.docs.map(
                    (item) => ({ id: item.id, ...item.data() }) as PaymentRecord
                  ),
                }),
              (error) => console.warn('[viewer dashboard] payment listener failed', error)
            )
          );
        }
      } else {
        update({ loading: false });
      }
    });

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [grants]);

  const activity = useMemo(
    () =>
      grants
        .flatMap((grant) =>
          (records[grant.tutorUid]?.attendance ?? []).map((record) => ({
            ...record,
            tutorUid: grant.tutorUid,
            tutorName: grant.tutorName,
          }))
        )
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    [grants, records]
  );

  const thisMonthRecords = useMemo(
    () =>
      Object.values(records)
        .flatMap((record) => record.attendance)
        .filter((record) => record.date.startsWith(currentMonthKey)),
    [records, currentMonthKey]
  );

  const taughtCount = thisMonthRecords.filter((record) => record.status === 'taught').length;
  const studentCancelledCount = thisMonthRecords.filter(
    (record) => record.status === 'studentCancelled'
  ).length;
  const missedCount =
    thisMonthRecords.length - taughtCount - studentCancelledCount;

  const firstName =
    grants[0]?.studentName?.split(/\s+/)[0] ||
    grants[0]?.groupName?.split(/\s+/)[0] ||
    user?.displayName?.split(/\s+/)[0] ||
    'Student';

  return (
    <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
      <Header
        title="Student portal"
        subtitle={firstName}
        serif
        rightAction={
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push({ pathname: '/tutorial', params: { role: 'student' } })}
              accessibilityRole="button"
              accessibilityLabel="View tutorial"
              style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
            >
              <Ionicons name="help-circle-outline" size={18} color={Colors.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => {
                clearRole();
                router.replace('/role-select');
              }}
              accessibilityRole="button"
              accessibilityLabel="Switch role"
              style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
            >
              <Ionicons name="swap-horizontal-outline" size={18} color={Colors.textSecondary} />
            </Pressable>
            <Pressable
              onPress={signOut}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
            >
              <Ionicons name="log-out-outline" size={18} color={Colors.textSecondary} />
            </Pressable>
          </View>
        }
      />

      <SegmentedControl
        options={TAB_OPTIONS}
        value={tab}
        onChange={setTab}
        style={styles.segment}
      />

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={Colors.textTertiary} />
          <Text style={styles.loadingText}>Loading shared activity…</Text>
        </View>
      ) : grants.length === 0 ? (
        <Card padded={false}>
          <EmptyState
            icon="people-outline"
            title="No shared records yet"
            subtitle="Ask your teacher to share your student or group record with the email on this account."
          />
        </Card>
      ) : tab === 'overview' ? (
        <>
          <Card elevated accentColor={Colors.primary} style={styles.summaryCard}>
            <View style={styles.summaryHead}>
              <Text style={styles.summaryLabel}>Recorded classes</Text>
              <Text style={styles.summaryMonth}>{currentMonthLabel}</Text>
            </View>
            <Text style={styles.summaryValue}>{thisMonthRecords.length}</Text>
            <View style={styles.summaryStats}>
              <View style={styles.summaryStat}>
                <Text style={[styles.statValue, { color: Colors.statusTaught }]}>{taughtCount}</Text>
                <Text style={styles.statLabel}>Taught</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={[styles.statValue, { color: Colors.statusMutualSkipped }]}>
                  {missedCount}
                </Text>
                <Text style={styles.statLabel}>Cancelled / skipped</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={styles.statValue}>{grants.length}</Text>
                <Text style={styles.statLabel}>Teachers</Text>
              </View>
            </View>
          </Card>

          <SectionHeader
            title="Your teachers"
            actionLabel={grants.length > 0 ? 'View all' : undefined}
            onActionPress={() => setTab('teachers')}
          />
          <View style={styles.teachersList}>
            {grants.slice(0, 3).map((grant) => (
              <TeacherCard
                key={grant.tutorUid}
                grant={grant}
                snapshot={records[grant.tutorUid]}
                currentMonthKey={currentMonthKey}
                unread={
                  objections.filter(
                    (item) => item.tutorUid === grant.tutorUid && item.unreadForViewer
                  ).length
                }
                onPress={() => router.push(`/viewer/${grant.tutorUid}`)}
              />
            ))}
          </View>

          <SectionHeader
            title="Recent activity"
            actionLabel={unreadCount ? `${unreadCount} unread` : undefined}
            onActionPress={unreadCount ? () => router.push('/objections') : undefined}
          />
          <Card padded={false} style={styles.sectionGap}>
            {activity.length === 0 ? (
              <EmptyState
                icon="calendar-outline"
                title="No recent activity"
                subtitle="Updates from your teachers will appear here."
                style={styles.emptyActivity}
              />
            ) : (
              activity.map((item, index) => {
                const meta = STATUS_META[item.status];
                return (
                  <ListRow
                    key={`${item.tutorUid}-${item.id}`}
                    leading={<StatusDot color={meta.color} size={8} />}
                    title={meta.label}
                    subtitle={item.tutorName}
                    meta={shortDate(item.date)}
                    showChevron
                    divider={index < activity.length - 1}
                    onPress={() => router.push(`/viewer/${item.tutorUid}`)}
                  />
                );
              })
            )}
          </Card>

          <Card padded={false}>
            <ListRow
              leading={<Ionicons name="chatbubbles-outline" size={20} color={Colors.textSecondary} />}
              title="Objections"
              subtitle="Questions and corrections with your teachers"
              trailing={
                unreadCount > 0 ? (
                  <Badge label={String(unreadCount)} color={Colors.statusMutualSkipped} />
                ) : undefined
              }
              showChevron
              onPress={() => router.push('/objections')}
            />
          </Card>
        </>
      ) : (
        <View style={styles.teachersList}>
          {grants.map((grant) => (
            <TeacherCard
              key={grant.tutorUid}
              grant={grant}
              snapshot={records[grant.tutorUid]}
              currentMonthKey={currentMonthKey}
              unread={
                objections.filter(
                  (item) => item.tutorUid === grant.tutorUid && item.unreadForViewer
                ).length
              }
              onPress={() => router.push(`/viewer/${grant.tutorUid}`)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

function TeacherCard({
  grant,
  snapshot,
  currentMonthKey,
  unread,
  onPress,
}: {
  grant: ViewerGrant;
  snapshot?: SharedSnapshot;
  currentMonthKey: string;
  unread: number;
  onPress: () => void;
}) {
  const attendanceList = snapshot?.attendance ?? [];
  const current = attendanceList.filter((record) => record.date.startsWith(currentMonthKey));
  const taught = current.filter((record) => record.status === 'taught').length;
  const latest = attendanceList.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const recordName = grant.groupId ? grant.groupName ?? 'Student group' : grant.studentName;
  const subtitleParts = [
    recordName,
    snapshot?.subject ?? null,
  ].filter(Boolean);
  const accessLabels = [
    grant.sections.attendance && 'Attendance',
    grant.sections.payments && 'Payments',
    grant.sections.reports && 'Reports',
  ].filter(Boolean) as string[];

  return (
    <Card onPress={onPress} padded={false}>
      <ListRow
        leading={
          <Avatar
            name={grant.tutorName}
            color={snapshot?.color}
            size={36}
            icon={grant.groupId ? 'people-outline' : undefined}
          />
        }
        title={grant.tutorName}
        subtitle={subtitleParts.join(' · ')}
        trailing={
          <View style={styles.teacherTrailing}>
            {grant.groupId ? <Badge label="Group" color={Colors.primary} /> : null}
            {unread > 0 ? <StatusDot color={Colors.statusMutualSkipped} size={8} /> : null}
          </View>
        }
        showChevron
        divider
      />
      <View style={styles.teacherFooter}>
        <View style={styles.teacherMetric}>
          <Text style={styles.teacherMetricValue}>
            {snapshot?.loading ? '—' : taught}
          </Text>
          <Text style={styles.teacherMetricLabel}>Taught this month</Text>
        </View>
        <View style={[styles.teacherMetric, styles.teacherMetricRight]}>
          <Text style={styles.teacherMetricValue}>
            {latest ? shortDate(latest.date) : '—'}
          </Text>
          <Text style={styles.teacherMetricLabel}>Latest update</Text>
        </View>
      </View>
      {accessLabels.length > 0 ? (
        <View style={styles.accessRow}>
          {accessLabels.map((label) => (
            <Badge key={label} label={label} color={Colors.textSecondary} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: {
    backgroundColor: Colors.surfaceElevated,
  },
  segment: {
    marginBottom: Spacing.lg,
  },
  loadingBox: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  loadingText: {
    ...Typography.caption,
    color: Colors.textTertiary,
  },
  summaryCard: {
    marginBottom: Spacing.xl,
  },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    ...Typography.caption,
  },
  summaryMonth: {
    ...Typography.micro,
  },
  summaryValue: {
    ...Typography.display,
    marginTop: Spacing.xs,
  },
  summaryStats: {
    flexDirection: 'row',
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  summaryStat: {
    flex: 1,
  },
  statValue: {
    fontFamily: Fonts.semibold,
    fontSize: 18,
    lineHeight: 24,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    ...Typography.micro,
    marginTop: 2,
  },
  teachersList: {
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  teacherTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  teacherFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  teacherMetric: {
    flex: 1,
  },
  teacherMetricRight: {
    alignItems: 'flex-end',
  },
  teacherMetricValue: {
    fontFamily: Fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  teacherMetricLabel: {
    ...Typography.micro,
    marginTop: 2,
  },
  accessRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  sectionGap: {
    marginBottom: Spacing.xl,
  },
  emptyActivity: {
    paddingVertical: Spacing.xl,
  },
});
