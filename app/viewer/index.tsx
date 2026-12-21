import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import {
  AttendanceStrip,
  Avatar,
  Badge,
  Card,
  EmptyState,
  Header,
  ListRow,
  Screen,
  SectionHeader,
  SegmentedControl,
  Sheet,
  SplitBar,
  StatusDot,
} from '../../components/ui';
import ViewerAttendanceChart from '../../components/viewer/ViewerAttendanceChart';
import { db } from '../../config/firebase';
import { useViewer } from '../../context/ViewerContext';
import { useAuth } from '../../context/AuthContext';
import { useObjections } from '../../context/ObjectionsContext';
import { useRole } from '../../context/RoleContext';
import { AttendanceRecord, PaymentRecord, Student, StudentGroup, ViewerGrant } from '../../types';
import { normalizeAttendanceRecord, STATUS_META } from '../../utils/attendance';
import { toMonthKey } from '../../utils/date';
import { chunkArray } from '../../utils/ledger';
import { getGrantStudentIds } from '../../utils/objections';
import {
  buildViewerMonthlySeries,
  getRecentStatuses,
  isGrantPaidForMonth,
  resolveOverallPaymentStatus,
  summarizeAttendanceStatuses,
  ViewerAttendanceItem,
} from '../../utils/viewerSummary';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

interface SharedSnapshot {
  subject: string | null;
  color: string | null;
  isGroup: boolean;
  attendance: ViewerAttendanceItem[];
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [records, setRecords] = useState<Record<string, SharedSnapshot>>({});

  const now = new Date();
  const currentMonthKey = toMonthKey(now);
  const currentMonthLabel = now.toLocaleDateString('en-US', {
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

        if (grant.sections.payments) {
          const memberIds = getGrantStudentIds(grant);
          if (memberIds.length > 0) {
            const byChunk = new Map<number, PaymentRecord[]>();
            chunkArray(memberIds, 30).forEach((chunk, chunkIndex) => {
              cleanups.push(
                onSnapshot(
                  query(
                    collection(db, 'users', grant.tutorUid, 'payments'),
                    where('studentId', 'in', chunk)
                  ),
                  (snapshot) => {
                    byChunk.set(
                      chunkIndex,
                      snapshot.docs.map(
                        (item) => ({ id: item.id, ...item.data() }) as PaymentRecord
                      )
                    );
                    update({ payments: Array.from(byChunk.values()).flat() });
                  },
                  (error) =>
                    console.warn('[viewer dashboard] group payment listener failed', error)
                )
              );
            });
          }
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

  const allAttendance = useMemo(
    () =>
      Object.values(records).flatMap((record) => record.attendance),
    [records]
  );

  const monthSummary = useMemo(
    () =>
      summarizeAttendanceStatuses(
        allAttendance.filter((item) => item.date.startsWith(currentMonthKey))
      ),
    [allAttendance, currentMonthKey]
  );

  const monthlySeries = useMemo(
    () => buildViewerMonthlySeries(allAttendance, now, 6),
    [allAttendance, currentMonthKey]
  );

  const paymentStatesByTutor = useMemo(() => {
    const map: Record<string, 'hidden' | 'paid' | 'pending'> = {};
    grants.forEach((grant) => {
      map[grant.tutorUid] = isGrantPaidForMonth({
        paymentsShared: grant.sections.payments,
        payments: records[grant.tutorUid]?.payments ?? [],
        monthKey: currentMonthKey,
        studentIds: getGrantStudentIds(grant),
      });
    });
    return map;
  }, [grants, records, currentMonthKey]);

  const overallPaymentState = useMemo(
    () => resolveOverallPaymentStatus(Object.values(paymentStatesByTutor)),
    [paymentStatesByTutor]
  );

  const activity = useMemo(
    () =>
      grants
        .flatMap((grant) =>
          (records[grant.tutorUid]?.attendance ?? []).map((record) => ({
            ...record,
            tutorUid: grant.tutorUid,
            tutorName: grant.tutorName,
            recordName: grant.groupId ? grant.groupName ?? 'Group' : grant.studentName,
          }))
        )
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5),
    [grants, records]
  );

  const firstName =
    grants[0]?.studentName?.split(/\s+/)[0] ||
    grants[0]?.groupName?.split(/\s+/)[0] ||
    user?.displayName?.split(/\s+/)[0] ||
    'Student';

  const paymentLabel =
    overallPaymentState === 'paid'
      ? 'Paid'
      : overallPaymentState === 'pending'
        ? 'Pending'
        : '—';
  const paymentColor =
    overallPaymentState === 'paid'
      ? Colors.statusTaught
      : overallPaymentState === 'pending'
        ? Colors.brass
        : Colors.textTertiary;

  return (
    <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
      <Header
        title={`Hi, ${firstName}`}
        subtitle={`${currentMonthLabel} · Student portal`}
        serif
        rightAction={
          <Pressable
            onPress={() => setMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Open portal menu"
            hitSlop={6}
            style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
          >
            <Ionicons name="ellipsis-horizontal" size={20} color={Colors.textPrimary} />
          </Pressable>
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
          <Text style={styles.loadingText}>Opening your portal…</Text>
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
          {/* Hero Moment — Monthly Attendance & Payment Register */}
          <Card elevated accentColor={Colors.primary} padded={false} style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.heroTitleRow}>
                <Text style={styles.heroLabel}>Attendance rate</Text>
                <Text style={styles.heroMonth}>
                  {monthSummary.total} {monthSummary.total === 1 ? 'class' : 'classes'}
                </Text>
              </View>

              <Text style={styles.heroValue}>
                {monthSummary.ratePercent !== null ? `${monthSummary.ratePercent}%` : '—'}
              </Text>

              <View style={styles.splitSection}>
                <SplitBar
                  height={7}
                  segments={[
                    { value: monthSummary.taught, color: Colors.statusTaught },
                    { value: monthSummary.studentCancelled, color: Colors.statusStudentCancelled },
                    { value: monthSummary.teacherCancelled, color: Colors.statusTeacherCancelled },
                    { value: monthSummary.mutualSkipped, color: Colors.statusMutualSkipped },
                  ]}
                />
                <View style={styles.splitLegend}>
                  <LegendStat color={Colors.statusTaught} label="Taught" count={monthSummary.taught} />
                  <LegendStat
                    color={Colors.statusStudentCancelled}
                    label="Stu. cancel"
                    count={monthSummary.studentCancelled}
                  />
                  <LegendStat
                    color={Colors.statusTeacherCancelled}
                    label="Makeup"
                    count={monthSummary.teacherCancelled}
                  />
                  <LegendStat
                    color={Colors.statusMutualSkipped}
                    label="Skipped"
                    count={monthSummary.mutualSkipped}
                  />
                </View>
              </View>
            </View>

            <View style={styles.stripRow}>
              <View style={styles.stripCell}>
                <Text style={[styles.stripValue, { color: Colors.statusTaught }]}>
                  {monthSummary.taught}
                </Text>
                <Text style={styles.stripLabel}>Taught</Text>
              </View>
              <View style={[styles.stripCell, styles.stripBorder]}>
                <Text
                  style={[
                    styles.stripValue,
                    monthSummary.teacherCancelled > 0 && { color: Colors.statusTeacherCancelled },
                  ]}
                >
                  {monthSummary.teacherCancelled}
                </Text>
                <Text style={styles.stripLabel}>Makeup due</Text>
              </View>
              <View style={[styles.stripCell, styles.stripBorder]}>
                <Text style={[styles.stripValue, { color: paymentColor }]}>{paymentLabel}</Text>
                <Text style={styles.stripLabel}>This month</Text>
              </View>
            </View>
          </Card>

          {unreadCount > 0 ? (
            <Card padded={false} style={styles.sectionGap}>
              <ListRow
                leading={<Ionicons name="chatbubbles-outline" size={20} color={Colors.brass} />}
                title="Replies from teacher"
                subtitle={
                  unreadCount === 1
                    ? '1 thread has a new update'
                    : `${unreadCount} threads have new updates`
                }
                trailing={
                  <Badge
                    label={String(unreadCount)}
                    color={Colors.brass}
                    backgroundColor={Colors.brassSurface}
                  />
                }
                showChevron
                onPress={() => router.push('/objections')}
              />
            </Card>
          ) : null}

          <ViewerAttendanceChart data={monthlySeries} />

          <SectionHeader
            title="Your teachers"
            actionLabel={grants.length > 2 ? 'View all' : undefined}
            onActionPress={() => setTab('teachers')}
          />
          <View style={styles.teachersList}>
            {grants.slice(0, 3).map((grant) => (
              <TeacherCard
                key={grant.tutorUid}
                grant={grant}
                snapshot={records[grant.tutorUid]}
                currentMonthKey={currentMonthKey}
                paymentState={paymentStatesByTutor[grant.tutorUid] ?? 'hidden'}
                unread={
                  objections.filter(
                    (item) => item.tutorUid === grant.tutorUid && item.unreadForViewer
                  ).length
                }
                onPress={() => router.push(`/viewer/${grant.tutorUid}`)}
              />
            ))}
          </View>

          <SectionHeader title="Recent activity" />
          <Card padded={false} style={styles.sectionGap}>
            {activity.length === 0 ? (
              <EmptyState
                icon="calendar-outline"
                title="No recent activity"
                subtitle="Class updates from your teachers will appear here."
                style={styles.emptyActivity}
              />
            ) : (
              activity.map((item, index) => {
                const meta = STATUS_META[item.status];
                return (
                  <ListRow
                    key={`${item.tutorUid}-${item.id}`}
                    leading={<StatusDot color={meta.color} size={8} />}
                    title={item.recordName}
                    subtitle={item.tutorName}
                    trailing={
                      <View style={styles.activityTrailing}>
                        <Badge label={meta.label} color={meta.color} backgroundColor={meta.dim} />
                        <Text style={styles.activityDate}>{shortDate(item.date)}</Text>
                      </View>
                    }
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
              subtitle="Ask about a class date or payment month"
              trailing={
                unreadCount > 0 ? (
                  <Badge
                    label={String(unreadCount)}
                    color={Colors.brass}
                    backgroundColor={Colors.brassSurface}
                  />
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
              paymentState={paymentStatesByTutor[grant.tutorUid] ?? 'hidden'}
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

      {/* Clean Portal Menu Sheet */}
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <Text style={styles.sheetTitle}>Student portal</Text>
        <Text style={styles.sheetSubtitle}>{user?.email ?? 'Read-only account'}</Text>
        <Card padded={false} style={styles.sheetMenuCard}>
          <ListRow
            leading={<Ionicons name="book-outline" size={18} color={Colors.textSecondary} />}
            title="View tutorial"
            subtitle="How your read-only portal works"
            showChevron
            divider
            onPress={() => {
              setMenuOpen(false);
              router.push({ pathname: '/tutorial', params: { role: 'student' } });
            }}
          />
          <ListRow
            leading={
              <Ionicons name="swap-horizontal-outline" size={18} color={Colors.textSecondary} />
            }
            title="Switch role"
            subtitle="Change between student and teacher view"
            showChevron
            divider
            onPress={() => {
              setMenuOpen(false);
              clearRole();
              router.replace('/role-select');
            }}
          />
          <ListRow
            leading={
              <Ionicons name="log-out-outline" size={18} color={Colors.statusTeacherCancelled} />
            }
            title="Sign out"
            onPress={() => {
              setMenuOpen(false);
              signOut();
            }}
          />
        </Card>
      </Sheet>
    </Screen>
  );
}

function LegendStat({
  color,
  label,
  count,
}: {
  color: string;
  label: string;
  count: number;
}) {
  return (
    <View style={styles.legendStat}>
      <StatusDot color={color} size={6} />
      <Text style={styles.legendLabel}>{label}</Text>
      <Text style={styles.legendCount}>{count}</Text>
    </View>
  );
}

function TeacherCard({
  grant,
  snapshot,
  currentMonthKey,
  paymentState,
  unread,
  onPress,
}: {
  grant: ViewerGrant;
  snapshot?: SharedSnapshot;
  currentMonthKey: string;
  paymentState: 'hidden' | 'paid' | 'pending';
  unread: number;
  onPress: () => void;
}) {
  const attendanceList = snapshot?.attendance ?? [];
  const current = attendanceList.filter((record) => record.date.startsWith(currentMonthKey));
  const taught = current.filter((record) => record.status === 'taught').length;
  const recentDots = getRecentStatuses(attendanceList, 5);
  const latest = attendanceList.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const recordName = grant.groupId ? grant.groupName ?? 'Student group' : grant.studentName;
  const subtitleParts = [
    recordName,
    snapshot?.subject ?? null,
    grant.groupId ? 'Group' : 'Individual',
  ].filter(Boolean);

  return (
    <Card onPress={onPress} padded={false}>
      <View style={styles.teacherTop}>
        <Avatar
          name={grant.tutorName}
          color={snapshot?.color}
          size={40}
          icon={grant.groupId ? 'people-outline' : undefined}
        />
        <View style={styles.teacherCopy}>
          <View style={styles.teacherTitleRow}>
            <Text style={styles.teacherName} numberOfLines={1}>
              {grant.tutorName}
            </Text>
            {unread > 0 ? <StatusDot color={Colors.brass} size={8} /> : null}
          </View>
          <Text style={styles.teacherSubtitle} numberOfLines={1}>
            {subtitleParts.join(' · ')}
          </Text>
        </View>
        {paymentState !== 'hidden' ? (
          <Badge
            label={paymentState === 'paid' ? 'Paid' : 'Pending'}
            color={paymentState === 'paid' ? Colors.statusTaught : Colors.brass}
            backgroundColor={
              paymentState === 'paid' ? Colors.statusTaughtSurface : Colors.brassSurface
            }
          />
        ) : (
          <Ionicons name="chevron-forward" size={16} color={Colors.textTertiary} />
        )}
      </View>

      <View style={styles.teacherFooter}>
        <View style={styles.teacherStripWrap}>
          {recentDots.length > 0 ? (
            <AttendanceStrip statuses={recentDots} slots={5} size={6} />
          ) : (
            <Text style={styles.teacherMeta}>No classes yet</Text>
          )}
          <Text style={styles.teacherMeta}>
            {snapshot?.loading ? '—' : `${taught} taught this mo`}
          </Text>
        </View>
        <Text style={styles.teacherLatest}>
          {latest ? `Latest ${shortDate(latest.date)}` : '—'}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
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
  heroCard: {
    marginBottom: Spacing.xl,
    overflow: 'hidden',
  },
  heroTop: {
    padding: Spacing.lg,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    ...Typography.caption,
  },
  heroMonth: {
    ...Typography.mono,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  heroValue: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 40,
    lineHeight: 46,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: Spacing.xs,
  },
  splitSection: {
    marginTop: Spacing.md,
    gap: Spacing.sm + 2,
  },
  splitLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  legendStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendLabel: {
    ...Typography.micro,
    color: Colors.textTertiary,
  },
  legendCount: {
    fontFamily: Fonts.monoMedium,
    fontSize: 11,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  stripRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  stripCell: {
    flex: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  stripBorder: {
    borderLeftWidth: 1,
    borderLeftColor: Colors.borderSubtle,
  },
  stripValue: {
    fontFamily: Fonts.monoMedium,
    fontSize: 15,
    lineHeight: 20,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  stripLabel: {
    ...Typography.micro,
    marginTop: 2,
  },
  teachersList: {
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  teacherTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  teacherCopy: {
    flex: 1,
    minWidth: 0,
  },
  teacherTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  teacherName: {
    fontFamily: Fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  teacherSubtitle: {
    ...Typography.caption,
    marginTop: 1,
  },
  teacherFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  teacherStripWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  teacherMeta: {
    ...Typography.micro,
    color: Colors.textSecondary,
  },
  teacherLatest: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  activityTrailing: {
    alignItems: 'flex-end',
    gap: 4,
  },
  activityDate: {
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textTertiary,
  },
  sectionGap: {
    marginBottom: Spacing.xl,
  },
  emptyActivity: {
    paddingVertical: Spacing.xl,
  },
  sheetTitle: {
    ...Typography.h1,
    fontFamily: Fonts.serifMedium,
  },
  sheetSubtitle: {
    ...Typography.caption,
    marginTop: 2,
    marginBottom: Spacing.lg,
  },
  sheetMenuCard: {
    marginBottom: Spacing.xs,
  },
});
