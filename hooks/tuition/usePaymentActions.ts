import { Dispatch, SetStateAction, useCallback } from 'react';
import {
  AttendanceRecord,
  GroupAttendanceRecord,
  GroupStudent,
  PaymentRecord,
  Student,
  StudentGroup,
} from '../../types';
import { saveLocalPayments } from '../../repositories/localStorage';
import { QueuedMutationPayload } from '../../sync/types';
import { buildPaymentPayload } from '../../utils/tuitionDomain';

interface UsePaymentActionsParams {
  uid: string | null;
  students: Student[];
  groups: StudentGroup[];
  groupStudents: GroupStudent[];
  attendance: AttendanceRecord[];
  groupAttendance: GroupAttendanceRecord[];
  payments: PaymentRecord[];
  setPayments: Dispatch<SetStateAction<PaymentRecord[]>>;
  enqueueMutation: (payload: QueuedMutationPayload) => void;
}

export function usePaymentActions({
  uid,
  students,
  groups,
  groupStudents,
  attendance,
  groupAttendance,
  payments,
  setPayments,
  enqueueMutation,
}: UsePaymentActionsParams) {
  const markPaid = useCallback(
    async (studentId: string, month: string, customSnapshot?: Partial<PaymentRecord>) => {
      const { paymentId, payload } = buildPaymentPayload({
        studentId,
        month,
        students,
        groups,
        groupStudents,
        attendance,
        groupAttendance,
        customSnapshot,
      });

      if (!uid) {
        const existingIdx = payments.findIndex((p) => p.id === paymentId);
        const updated =
          existingIdx >= 0
            ? payments.map((item, idx) =>
                idx === existingIdx ? { ...item, ...payload, id: paymentId } : item
              )
            : [...payments, { id: paymentId, ...payload }];
        setPayments(updated);
        await saveLocalPayments(updated);
        return;
      }

      enqueueMutation({
        kind: 'payment.upsert',
        docId: paymentId,
        payment: payload,
      });
    },
    [
      uid,
      payments,
      students,
      groups,
      groupStudents,
      attendance,
      groupAttendance,
      setPayments,
      enqueueMutation,
    ]
  );

  const markPending = useCallback(
    async (studentId: string, month: string) => {
      const paymentId = `${studentId}_${month}`;

      if (!uid) {
        const updated = payments.filter((p) => p.id !== paymentId);
        setPayments(updated);
        await saveLocalPayments(updated);
        return;
      }

      enqueueMutation({
        kind: 'payment.delete',
        docId: paymentId,
        studentId,
        month,
      });
    },
    [uid, payments, setPayments, enqueueMutation]
  );

  return { markPaid, markPending };
}
