import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Calendar } from 'react-native-calendars';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Header,
  ListRow,
  Screen,
  SectionHeader,
  StatusDot,
} from '../../components/ui';
import ObjectionSheet from '../../components/objections/ObjectionSheet';
import { db } from '../../config/firebase';
import { useViewer } from '../../context/ViewerContext';
import { useObjections } from '../../context/ObjectionsContext';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  ObjectionTarget,
  PaymentRecord,
  Student,
  StudentGroup,
  ViewerGrant,
} from '../../types';
import { formatObjectionTarget } from '../../utils/objections';
import { isSameMonth, isSameYear, toDateKey, toMonthKey } from '../../utils/date';
import { STATUS_CYCLE_ORDER, STATUS_META, normalizeAttendanceRecord } from '../../utils/attendance';
import {
  computeGroupMemberEarningsForMonth,
  computeStudentEarningsForMonth,
  computeStudentEarningsLifetime,
  listActiveMonthKeys,
} from '../../utils/earnings';
import {
  generateAndShareGroupMemberMonthlyReport,
  generateAndShareLifetimeReport,
  generateAndShareMonthlyReport,
  generateAndShareYearlyReport,
} from '../../utils/report';
import { chunkArray } from '../../utils/ledger';
import { formatMoney } from '../../utils/format';
import { CURRENCY_SYMBOL, Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

function summarize(records: AttendanceRecord[]) {
  return {
    taught: records.filter((record) => record.status === 'taught').length,
    studentCancelled: records.filter((record) => record.status === 'studentCancelled').length,
    missing: records.filter(
      (record) => record.status === 'teacherCancelled' || record.status === 'mutualSkipped'
    ).length,
  };
}

function buildMarkedDates(
  records: Array<{ date: string; status: AttendanceRecord['status'] }>,
  todayKey: string
) {
  const marks: Record<string, any> = {};
  records.forEach((record) => {
    const meta = STATUS_META[record.status];
    const isToday = record.date === todayKey;
    marks[record.date] = {
      marked: true,
      dotColor: meta.color,
      customStyles: {
        container: {
          borderRadius: Radius.sm,
          borderWidth: isToday ? 1 : 0,
          borderColor: isToday ? Colors.primary : 'transparent',
          backgroundColor: 'transparent',
        },
        text: {
          color: Colors.textPrimary,
          fontFamily: Fonts.medium,
        },
      },
    };
  });

  if (!marks[todayKey]) {
    marks[todayKey] = {
      customStyles: {
        container: {
          borderRadius: Radius.sm,
          borderWidth: 1,
          borderColor: Colors.primary,
          backgroundColor: 'transparent',
        },
        text: {
          color: Colors.textPrimary,
          fontFamily: Fonts.semibold,
        },
      },
    };
  }

  return marks;
}

const calendarTheme = {
  backgroundColor: 'transparent',
  calendarBackground: 'transparent',
  textSectionTitleColor: Colors.textTertiary,
  dayTextColor: Colors.textPrimary,
  textDisabledColor: Colors.textTertiary,
  todayTextColor: Colors.primary,
  monthTextColor: Colors.textPrimary,
  arrowColor: Colors.textSecondary,
  textDayFontFamily: Fonts.regular,
  textMonthFontFamily: Fonts.semibold,
  textDayHeaderFontFamily: Fonts.medium,
  textDayFontSize: 14,
  textMonthFontSize: 15,
  textDayHeaderFontSize: 12,
};

function GroupViewer({ grant, tutorUid }: { grant: ViewerGrant; tutorUid: string }) {
  const router = useRouter();
  const [group, setGroup] = useState<StudentGroup | null>(null);
  const [members, setMembers] = useState<GroupStudent[]>([]);
  const [attendance, setAttendance] = useState<GroupAttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [currencySymbol, setCurrencySymbol] = useState(CURRENCY_SYMBOL);
  const [viewedMonth, setViewedMonth] = useState(() => new Date());
  const [exportingMemberId, setExportingMemberId] = useState<string | null>(null);

  const memberIds = grant.studentIds ?? [];
  const memberKey = memberIds.join('|');
  const todayKey = toDateKey(new Date());
  const monthKey = toMonthKey(viewedMonth);

  useEffect(() => {
    if (!grant.groupId) return;
    getDoc(doc(db, 'users', tutorUid, 'groups', grant.groupId)).then((snapshot) => {
      setGroup(
        snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as StudentGroup) : null
      );
    });
    Promise.all(
      memberIds.map(async (studentId) => {
        const groupStudent = await getDoc(doc(db, 'users', tutorUid, 'groupStudents', studentId));
        if (groupStudent.exists()) {
          return { id: groupStudent.id, ...groupStudent.data() } as GroupStudent;
        }
        const legacyStudent = await getDoc(doc(db, 'users', tutorUid, 'students', studentId));
        if (legacyStudent.exists()) {
          const legacy = legacyStudent.data() as Student;
          return {
            id: legacyStudent.id,
            groupId: grant.groupId!,
            name: legacy.name,
            discount: 0,
            isActive: legacy.isActive,
            color: legacy.color,
            createdAt: legacy.createdAt,
            viewerEmail: legacy.viewerEmail,
            subject: legacy.subject,
            rateType: legacy.rateType,
            rate: legacy.rate,
            daysPerWeek: legacy.daysPerWeek,
            daysPerMonth: legacy.daysPerMonth,
          } as GroupStudent;
        }
        return null;
      })
    ).then((items) => setMembers(items.filter((item): item is GroupStudent => item !== null)));

    getDoc(doc(db, 'users', tutorUid))
      .then((snapshot) => setCurrencySymbol(snapshot.data()?.currencySymbol ?? CURRENCY_SYMBOL))
      .catch(() => undefined);
  }, [grant.groupId, tutorUid, memberKey]);

  useEffect(() => {
    if (!grant.groupId || (!grant.sections.attendance && !grant.sections.reports)) return;
    return onSnapshot(
      query(
        collection(db, 'users', tutorUid, 'groupAttendance'),
        where('groupId', '==', grant.groupId)
      ),
      (snapshot) =>
        setAttendance(
          snapshot.docs.map(
            (item) =>
              ({ id: item.id, memberAttendance: {}, ...item.data() }) as GroupAttendanceRecord
          )
        )
    );
  }, [grant.groupId, grant.sections.attendance, grant.sections.reports, tutorUid]);

  useEffect(() => {
    if (!grant.sections.payments || memberIds.length === 0) return;
    // Chunk memberIds to stay safely under Firestore's 30-item limit for `in` queries.
    const chunks = chunkArray(memberIds, 30);
    const byChunk = new Map<number, PaymentRecord[]>();
    const unsubscribers = chunks.map((chunk, chunkIndex) =>
      onSnapshot(
        query(collection(db, 'users', tutorUid, 'payments'), where('studentId', 'in', chunk)),
        (snapshot) => {
          byChunk.set(
            chunkIndex,
            snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as PaymentRecord)
          );
          const merged = Array.from(byChunk.values()).flat();
          setPayments(merged);
        }
      )
    );
    return () => unsubscribers.forEach((unsub) => unsub());
  }, [grant.sections.payments, tutorUid, memberKey]);

  const markedDates = useMemo(
    () => buildMarkedDates(attendance, todayKey),
    [attendance, todayKey]
  );

  const exportMemberReport = async (member: GroupStudent) => {
    if (!group || exportingMemberId) return;
    setExportingMemberId(member.id);
    try {
      const paid =
        grant.sections.payments &&
        payments.some((payment) => payment.studentId === member.id && payment.month === monthKey);
      await generateAndShareGroupMemberMonthlyReport(
        group,
        member,
        viewedMonth,
        attendance,
        paid,
        currencySymbol
      );
    } catch (error) {
      console.error('Viewer group member report error:', error);
      Alert.alert(
        'Export failed',
        error instanceof Error && error.message
          ? error.message
          : 'Could not generate this student report. Please try again.'
      );
    } finally {
      setExportingMemberId(null);
    }
  };

  const monthLabel = viewedMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
      <Header
        title={grant.groupName ?? group?.name ?? 'Shared group'}
        subtitle={`${group?.subject ? `${group.subject} · ` : ''}${members.length} students · ${grant.tutorName}`}
        serif
        onBack={() => router.back()}
        rightAction={<Badge label="Read-only" color={Colors.primary} />}
      />

      {grant.sections.attendance ? (
        <Card padded={false} style={styles.sectionGap}>
          <Calendar
            current={toDateKey(viewedMonth)}
            onMonthChange={(value) => setViewedMonth(new Date(value.year, value.month - 1, 1))}
            markingType="custom"
            markedDates={markedDates}
            style={styles.calendar}
            theme={calendarTheme}
          />
          <View style={styles.legend}>
            {STATUS_CYCLE_ORDER.map((status) => (
              <View key={status} style={styles.legendItem}>
                <StatusDot color={STATUS_META[status].color} size={8} />
                <Text style={styles.legendText}>{STATUS_META[status].label}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : (
        <Card style={styles.sectionGap}>
          <Text style={styles.lockedText}>Attendance is not shared for this group.</Text>
        </Card>
      )}

      {grant.sections.payments || grant.sections.reports ? (
        <>
          <SectionHeader title={`Members · ${monthLabel}`} />
          <Card padded={false}>
            {members.map((student, index) => {
              const payment = payments.find(
                (p) => p.studentId === student.id && p.month === monthKey
              );
              const isPaid = Boolean(payment);
              const computed = group
                ? computeGroupMemberEarningsForMonth(
                    group,
                    student,
                    grant.groupId!,
                    attendance,
                    viewedMonth.getFullYear(),
                    viewedMonth.getMonth()
                  )
                : 0;
              const amount =
                isPaid && payment?.amountPaid !== undefined ? payment.amountPaid : computed;
              const isLegacy = isPaid && payment?.amountPaid === undefined;
              const paymentLabel =
                amount === 0
                  ? 'No due'
                  : isLegacy
                    ? 'Paid · Legacy'
                    : isPaid
                      ? 'Paid'
                      : 'Pending';
              const paymentColor =
                amount === 0
                  ? Colors.textTertiary
                  : isPaid
                    ? Colors.statusTaught
                    : Colors.statusMutualSkipped;

              return (
                <ListRow
                  key={student.id}
                  leading={<Avatar name={student.name} color={student.color} size={36} />}
                  title={student.name}
                  subtitle={
                    grant.sections.payments
                      ? `${formatMoney(amount, currencySymbol)}${student.discount > 0 ? ` · ${formatMoney(student.discount, currencySymbol)} discount` : ''}`
                      : undefined
                  }
                  trailing={
                    <View style={styles.memberTrailing}>
                      {grant.sections.reports ? (
                        <Pressable
                          onPress={() => exportMemberReport(student)}
                          disabled={exportingMemberId !== null}
                          hitSlop={8}
                          style={({ pressed }) => [styles.iconMini, pressed && styles.pressed]}
                        >
                          <Ionicons
                            name={
                              exportingMemberId === student.id
                                ? 'hourglass-outline'
                                : 'download-outline'
                            }
                            size={16}
                            color={Colors.textSecondary}
                          />
                        </Pressable>
                      ) : null}
                      {grant.sections.payments ? (
                        <Badge
                          label={paymentLabel}
                          color={paymentColor}
                          backgroundColor={amount === 0 ? Colors.surfaceElevated : undefined}
                        />
                      ) : null}
                    </View>
                  }
                  divider={index < members.length - 1}
                />
              );
            })}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

export default function ViewerScreen() {
  const { tutorUid } = useLocalSearchParams<{ tutorUid: string }>();
  const router = useRouter();
  const { grants, loading: grantsLoading } = useViewer();
  const { objections, raiseObjection } = useObjections();

  const grant = grants.find((item) => item.tutorUid === tutorUid);

  const [student, setStudent] = useState<Student | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [currencySymbol, setCurrencySymbol] = useState(CURRENCY_SYMBOL);
  const [exporting, setExporting] = useState(false);
  const [viewedMonth, setViewedMonth] = useState(() => new Date());
  const [objectionTarget, setObjectionTarget] = useState<ObjectionTarget | null>(null);

  const studentId = grant?.studentId;
  const canSeeAttendance = grant?.sections.attendance ?? false;
  const canSeePayments = grant?.sections.payments ?? false;
  const canSeeReports = grant?.sections.reports ?? false;
  const todayKey = toDateKey(new Date());

  useEffect(() => {
    if (!tutorUid || !studentId) return;
    getDoc(doc(db, 'users', tutorUid, 'students', studentId))
      .then((snap) =>
        setStudent(snap.exists() ? ({ ...(snap.data() as Student), id: snap.id }) : null)
      )
      .catch((error) => console.warn('[viewer] student read failed', error));

    getDoc(doc(db, 'users', tutorUid))
      .then((snap) => {
        const symbol = snap.data()?.currencySymbol;
        if (symbol) setCurrencySymbol(symbol);
      })
      .catch(() => undefined);
  }, [tutorUid, studentId]);

  useEffect(() => {
    if (!tutorUid || !studentId || (!canSeeAttendance && !canSeeReports)) {
      setAttendance([]);
      return;
    }
    return onSnapshot(
      query(collection(db, 'users', tutorUid, 'attendance'), where('studentId', '==', studentId)),
      (snapshot) =>
        setAttendance(
          snapshot.docs.map((d) =>
            normalizeAttendanceRecord({ id: d.id, ...d.data() } as AttendanceRecord)
          )
        ),
      (error) => console.warn('[viewer] attendance listener error', error)
    );
  }, [tutorUid, studentId, canSeeAttendance, canSeeReports]);

  useEffect(() => {
    if (!tutorUid || !studentId || !canSeePayments) {
      setPayments([]);
      return;
    }
    return onSnapshot(
      query(collection(db, 'users', tutorUid, 'payments'), where('studentId', '==', studentId)),
      (snapshot) =>
        setPayments(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRecord)),
      (error) => console.warn('[viewer] payments listener error', error)
    );
  }, [tutorUid, studentId, canSeePayments]);

  const markedDates = useMemo(
    () => buildMarkedDates(attendance, todayKey),
    [attendance, todayKey]
  );

  const stats = useMemo(() => {
    const now = new Date();
    return {
      month: summarize(attendance.filter((a) => isSameMonth(a.date, now.getFullYear(), now.getMonth()))),
      year: summarize(attendance.filter((a) => isSameYear(a.date, now.getFullYear()))),
      lifetime: summarize(attendance),
    };
  }, [attendance]);

  const paymentRows = useMemo(() => {
    if (!student) return [];
    return listActiveMonthKeys(attendance, student.id)
      .slice()
      .reverse()
      .map((monthKey) => {
        const [year, month] = monthKey.split('-').map(Number);
        const payment = payments.find(
          (p) => p.studentId === student.id && p.month === monthKey
        );
        const isPaid = Boolean(payment);
        const computed = computeStudentEarningsForMonth(student, attendance, year, month - 1);
        const amount = isPaid && payment?.amountPaid !== undefined ? payment.amountPaid : computed;
        const isLegacy = isPaid && payment?.amountPaid === undefined;
        return {
          monthKey,
          label: new Date(year, month - 1, 1).toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
          }),
          amount,
          paid: isPaid,
          isLegacy,
        };
      });
  }, [student, attendance, payments]);

  const studentObjections = useMemo(
    () => objections.filter((item) => item.tutorUid === tutorUid && item.studentId === studentId),
    [objections, tutorUid, studentId]
  );

  useEffect(() => {
    if (!grantsLoading && !grant) router.replace('/viewer');
  }, [grantsLoading, grant, router]);

  if (grant?.groupId) return <GroupViewer grant={grant} tutorUid={tutorUid} />;

  if (grantsLoading || !grant) {
    return (
      <Screen animate={false} contentContainerStyle={styles.centered}>
        <ActivityIndicator size="small" color={Colors.textTertiary} />
        <Text style={styles.loadingText}>Loading…</Text>
      </Screen>
    );
  }

  const handleExport = async (mode: 'month' | 'year' | 'lifetime') => {
    if (!student || exporting) return;
    setExporting(true);
    try {
      if (mode === 'month') {
        const amountDue = computeStudentEarningsForMonth(
          student,
          attendance,
          viewedMonth.getFullYear(),
          viewedMonth.getMonth()
        );
        await generateAndShareMonthlyReport(
          student,
          viewedMonth,
          attendance,
          amountDue,
          currencySymbol
        );
      } else if (mode === 'year') {
        await generateAndShareYearlyReport(
          student,
          new Date().getFullYear(),
          attendance,
          payments,
          currencySymbol
        );
      } else {
        await generateAndShareLifetimeReport(student, attendance, payments, currencySymbol);
      }
    } catch (error) {
      console.error('Viewer report export error:', error);
      Alert.alert(
        'Export failed',
        error instanceof Error && error.message
          ? error.message
          : 'Could not generate the PDF. Please try again.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleRaiseObjection = async (body: string) => {
    if (!objectionTarget || !studentId) return;
    const objectionId = await raiseObjection({
      tutorUid,
      studentId,
      studentName: grant.studentName,
      target: objectionTarget,
      body,
    });
    router.push(`/objections/${objectionId}`);
  };

  return (
    <View style={styles.root}>
      <Screen scroll safeBottom bottomPadding={Spacing.xxl}>
        <Header
          title={grant.studentName}
          subtitle={`${student?.subject ? `${student.subject} · ` : ''}Shared by ${grant.tutorName}`}
          serif
          onBack={() => router.back()}
          rightAction={<Badge label="Read-only" color={Colors.textSecondary} />}
        />

        {canSeeAttendance ? (
          <>
            <Card padded={false} style={styles.sectionGap}>
              <Calendar
                current={toDateKey(viewedMonth)}
                onMonthChange={(value) => setViewedMonth(new Date(value.year, value.month - 1, 1))}
                markingType="custom"
                markedDates={markedDates}
                onDayPress={(day) => {
                  const record = attendance.find((item) => item.date === day.dateString);
                  setObjectionTarget({
                    type: 'attendance',
                    date: day.dateString,
                    month: null,
                    statusAtReport: record?.status ?? null,
                  });
                }}
                style={styles.calendar}
                theme={calendarTheme}
              />
              <View style={styles.legend}>
                {STATUS_CYCLE_ORDER.map((status) => (
                  <View key={status} style={styles.legendItem}>
                    <StatusDot color={STATUS_META[status].color} size={8} />
                    <Text style={styles.legendText}>{STATUS_META[status].label}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.hint}>Tap any date to raise an objection if something looks off.</Text>
            </Card>

            <SectionHeader title="Attendance history" />
            <Card padded={false} style={styles.sectionGap}>
              <HistoryRow label="This month" {...stats.month} divider />
              <HistoryRow label="This year" {...stats.year} divider />
              <HistoryRow label="Lifetime" {...stats.lifetime} />
            </Card>
          </>
        ) : (
          <Card style={styles.sectionGap}>
            <Text style={styles.lockedText}>Attendance is not shared for this record.</Text>
          </Card>
        )}

        {canSeePayments ? (
          <>
            <SectionHeader title="Payment history" />
            <Card padded={false} style={styles.sectionGap}>
              {paymentRows.length === 0 ? (
                <EmptyState
                  icon="wallet-outline"
                  title="No billed months yet"
                  style={styles.emptyBlock}
                />
              ) : (
                paymentRows.map((row, index) => (
                  <ListRow
                    key={row.monthKey}
                    title={row.label}
                    subtitle={formatMoney(row.amount, currencySymbol)}
                    trailing={
                      <Badge
                        label={row.isLegacy ? 'Paid · Legacy' : row.paid ? 'Paid' : 'Pending'}
                        color={row.paid ? Colors.statusTaught : Colors.statusMutualSkipped}
                      />
                    }
                    divider={index < paymentRows.length - 1 || Boolean(student)}
                    onPress={() =>
                      setObjectionTarget({
                        type: 'payment',
                        date: null,
                        month: row.monthKey,
                        statusAtReport: row.paid ? 'paid' : 'due',
                      })
                    }
                  />
                ))
              )}
              {student ? (
                <View style={styles.lifetimeTotal}>
                  <Text style={styles.lifetimeLabel}>Lifetime total</Text>
                  <Text style={styles.lifetimeValue}>
                    {formatMoney(
                      computeStudentEarningsLifetime(student, attendance, payments),
                      currencySymbol
                    )}
                  </Text>
                </View>
              ) : null}
            </Card>
          </>
        ) : null}

        {canSeeReports && student ? (
          <>
            <SectionHeader title="Reports" />
            <View style={styles.reportActions}>
              <Button
                title={
                  exporting
                    ? 'Generating…'
                    : `Download ${viewedMonth.toLocaleDateString('en-US', { month: 'long' })} PDF`
                }
                variant="secondary"
                loading={exporting}
                onPress={() => handleExport('month')}
                icon={<Ionicons name="download-outline" size={18} color={Colors.textPrimary} />}
              />
              <View style={styles.reportRow}>
                <Button
                  title="Yearly PDF"
                  variant="secondary"
                  disabled={exporting}
                  onPress={() => handleExport('year')}
                  style={styles.flex}
                />
                <Button
                  title="Lifetime PDF"
                  variant="secondary"
                  disabled={exporting}
                  onPress={() => handleExport('lifetime')}
                  style={styles.flex}
                />
              </View>
            </View>
          </>
        ) : null}

        <SectionHeader title="Objections" />
        <Card padded={false}>
          <ListRow
            leading={<Ionicons name="chatbubbles-outline" size={18} color={Colors.textSecondary} />}
            title="My objections"
            subtitle={
              studentObjections.length === 0
                ? 'No objections raised yet'
                : `${studentObjections.length} ${studentObjections.length === 1 ? 'thread' : 'threads'}`
            }
            showChevron
            divider={studentObjections.length > 0}
            onPress={() => router.push({ pathname: '/objections', params: { studentId } })}
          />
          {studentObjections.slice(0, 2).map((item, index, arr) => {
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
                title={formatObjectionTarget(item.target)}
                meta={item.status[0].toUpperCase() + item.status.slice(1)}
                showChevron
                divider={index < arr.length - 1}
                onPress={() => router.push(`/objections/${item.id}`)}
              />
            );
          })}
        </Card>
      </Screen>

      <ObjectionSheet
        visible={objectionTarget !== null}
        target={objectionTarget}
        onCancel={() => setObjectionTarget(null)}
        onSend={handleRaiseObjection}
      />
    </View>
  );
}

function HistoryRow({
  label,
  taught,
  studentCancelled,
  missing,
  divider = false,
}: {
  label: string;
  taught: number;
  studentCancelled: number;
  missing: number;
  divider?: boolean;
}) {
  return (
    <View style={[styles.historyRow, divider && styles.historyDivider]}>
      <Text style={styles.historyLabel}>{label}</Text>
      <View style={styles.historyMetrics}>
        <View style={styles.historyMetric}>
          <Text style={[styles.historyValue, { color: Colors.statusTaught }]}>{taught}</Text>
          <Text style={styles.historyMeta}>Taught</Text>
        </View>
        <View style={styles.historyMetric}>
          <Text style={[styles.historyValue, { color: Colors.statusStudentCancelled }]}>
            {studentCancelled}
          </Text>
          <Text style={styles.historyMeta}>SC</Text>
        </View>
        <View style={styles.historyMetric}>
          <Text style={[styles.historyValue, { color: Colors.statusTeacherCancelled }]}>
            {missing}
          </Text>
          <Text style={styles.historyMeta}>Due</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  loadingText: {
    ...Typography.caption,
    color: Colors.textTertiary,
  },
  sectionGap: {
    marginBottom: Spacing.xl,
  },
  calendar: {
    paddingHorizontal: Spacing.xs,
    paddingTop: Spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  legendText: {
    ...Typography.micro,
    color: Colors.textSecondary,
  },
  hint: {
    ...Typography.micro,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  lockedText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  memberTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconMini: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.65,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
  },
  historyDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  historyLabel: {
    ...Typography.bodyMedium,
    fontSize: 14,
  },
  historyMetrics: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  historyMetric: {
    alignItems: 'flex-end',
    minWidth: 36,
  },
  historyValue: {
    fontFamily: Fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  historyMeta: {
    ...Typography.micro,
  },
  emptyBlock: {
    paddingVertical: Spacing.xl,
  },
  lifetimeTotal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
    backgroundColor: Colors.surfaceElevated,
  },
  lifetimeLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  lifetimeValue: {
    fontFamily: Fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  reportActions: {
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  reportRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
