import { getDocs, limit, query, where } from "firebase/firestore";
import { tcol } from "../firebase/tenant";
import { Patient } from "../types";
import { normalizeName, searchKey } from "../utils/text";
import { makeCrud } from "./crud";

const crud = makeCrud<Patient>("patients", "fullName");

export const PatientService = {
  ...crud,

  async create(data: Omit<Patient, "id" | "createdAt" | "updatedAt">) {
    return crud.create({ ...data, fullName: normalizeName(data.fullName) });
  },

  async update(id: string, data: Partial<Patient>) {
    return crud.update(id, data.fullName !== undefined ? { ...data, fullName: normalizeName(data.fullName) } : data);
  },

  /** O histórico de saúde precisa ser mantido: paciente com atendimento não é excluído. */
  async remove(id: string) {
    for (const col of ["appointments", "medicalRecords"]) {
      const used = await getDocs(query(tcol(col), where("patientId", "==", id), limit(1)));
      if (!used.empty) {
        throw new Error("Este paciente tem consultas ou prontuário registrados e não pode ser excluído. (O histórico precisa ser mantido.)");
      }
    }
    await crud.remove(id);
  },

  search(patients: Patient[], term: string): Patient[] {
    if (!term.trim()) return patients;
    const t = searchKey(term);
    return patients.filter((p) =>
      [p.fullName, p.cpf, p.phone, p.whatsapp, p.email, p.insurance].filter(Boolean).some((f) => searchKey(f).includes(t))
    );
  },
};
