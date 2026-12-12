import { getDocs, limit, query, where } from "firebase/firestore";
import { tcol } from "../firebase/tenant";
import { Vehicle } from "../types";
import { searchKey } from "../utils/text";
import { makeCrud } from "./crud";

const crud = makeCrud<Vehicle>("vehicles", "plate");

/** Placa sempre em maiúsculas e sem traço/espaço (ABC-1D23 -> ABC1D23). */
export function normalizePlate(value: string): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
}

/** Para exibir: ABC-1234 (modelo antigo) ou ABC1D23 (Mercosul). */
export function formatPlate(value: string): string {
  const p = normalizePlate(value);
  return /^[A-Z]{3}\d{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p;
}

export const VehicleService = {
  ...crud,

  async create(data: Omit<Vehicle, "id" | "createdAt" | "updatedAt">) {
    return crud.create({ ...data, plate: normalizePlate(data.plate) });
  },

  async update(id: string, data: Partial<Vehicle>) {
    return crud.update(id, data.plate !== undefined ? { ...data, plate: normalizePlate(data.plate) } : data);
  },

  async remove(id: string) {
    const used = await getDocs(query(tcol("serviceOrders"), where("vehicleId", "==", id), limit(1)));
    if (!used.empty) throw new Error("Este veículo tem ordens de serviço e não pode ser excluído. (O histórico precisa ser mantido.)");
    await crud.remove(id);
  },

  search(vehicles: Vehicle[], term: string): Vehicle[] {
    if (!term.trim()) return vehicles;
    const t = searchKey(term).replace(/[^a-z0-9 ]/g, "");
    return vehicles.filter((v) =>
      [v.plate, v.brand, v.model, v.clientName, v.color, v.chassis].filter(Boolean).some((f) => searchKey(f).includes(t))
    );
  },
};
