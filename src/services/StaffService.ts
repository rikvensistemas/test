import { getDocs, limit, query, where } from "firebase/firestore";
import { tcol } from "../firebase/tenant";
import { StaffMember } from "../types";
import { makeCrud } from "./crud";

const crud = makeCrud<StaffMember>("staff", "name");

/** Profissionais (clínica) e mecânicos (oficina). */
export const StaffService = {
  ...crud,

  /** Quem já atendeu algo não pode sumir do histórico — nesse caso, só desativar. */
  async remove(id: string) {
    for (const col of ["appointments", "serviceOrders"]) {
      const used = await getDocs(query(tcol(col), where("staffId", "==", id), limit(1)));
      if (!used.empty) {
        throw new Error("Esta pessoa já tem atendimentos registrados e não pode ser excluída. Desative-a para tirá-la das listas.");
      }
    }
    await crud.remove(id);
  },
};
