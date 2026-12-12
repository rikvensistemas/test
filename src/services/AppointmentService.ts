import { onSnapshot, query, updateDoc, where, serverTimestamp } from "firebase/firestore";
import { tcol, tdoc } from "../firebase/tenant";
import { Appointment, AppointmentStatus, SegmentPayment } from "../types";
import { round2, sumPayments } from "../utils/segmentPayments";
import { makeCrud } from "./crud";

const crud = makeCrud<Appointment>("appointments", "date", "desc");

export const AppointmentService = {
  ...crud,

  /** Consultas de um paciente (mais recentes primeiro). Ordena aqui para não exigir índice composto. */
  subscribeByPatient(patientId: string, callback: (rows: Appointment[]) => void) {
    return onSnapshot(query(tcol("appointments"), where("patientId", "==", patientId)), (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Appointment[];
      rows.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
      callback(rows);
    });
  },

  async setStatus(id: string, status: AppointmentStatus) {
    await updateDoc(tdoc("appointments", id), { status, updatedAt: serverTimestamp() });
  },

  async addPayment(appt: Appointment, payment: SegmentPayment) {
    const payments = [...(appt.payments || []), payment];
    await updateDoc(tdoc("appointments", appt.id), { payments, amountPaid: round2(sumPayments(payments)), updatedAt: serverTimestamp() });
  },

  async removePayment(appt: Appointment, paymentId: string) {
    const payments = (appt.payments || []).filter((p) => p.id !== paymentId);
    await updateDoc(tdoc("appointments", appt.id), { payments, amountPaid: round2(sumPayments(payments)), updatedAt: serverTimestamp() });
  },
};
