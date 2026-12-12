import { onSnapshot, query, where } from "firebase/firestore";
import { tcol } from "../firebase/tenant";
import { MedicalRecord } from "../types";
import { makeCrud } from "./crud";

const crud = makeCrud<MedicalRecord>("medicalRecords", "date", "desc");

export const MedicalRecordService = {
  ...crud,

  /** Prontuário de um paciente, do mais recente para o mais antigo. */
  subscribeByPatient(patientId: string, callback: (rows: MedicalRecord[]) => void) {
    return onSnapshot(query(tcol("medicalRecords"), where("patientId", "==", patientId)), (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as MedicalRecord[];
      rows.sort((a, b) => b.date.localeCompare(a.date));
      callback(rows);
    });
  },
};
