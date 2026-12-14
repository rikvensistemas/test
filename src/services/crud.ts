import { addDoc, deleteDoc, onSnapshot, orderBy, OrderByDirection, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { tcol, tdoc, getCurrentTenantId } from "../firebase/tenant";
import { sharedListener } from "./sharedListener";

/** O Firestore recusa campos com valor `undefined` — tira todos antes de gravar. */
export function clean<T extends Record<string, any>>(data: T): T {
  const out: Record<string, any> = {};
  Object.entries(data).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out as T;
}

/**
 * CRUD genérico de uma coleção do painel ativo (tenants/{codigo}/{nome}).
 * Os serviços da clínica e da oficina usam isto e só acrescentam o que é
 * específico de cada um (buscas, regras de exclusão, estoque...).
 */
export function makeCrud<T extends { id: string }>(name: string, orderField: string, direction: OrderByDirection = "asc") {
  return {
    subscribeAll(callback: (rows: T[]) => void) {
      return sharedListener<T>(`${getCurrentTenantId()}/${name}`, (next, fail) => {
        const q = query(tcol(name), orderBy(orderField, direction));
        return onSnapshot(q, (snap) => {
          next(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as T[]);
        }, fail);
      }, callback);
    },

    async create(data: Omit<T, "id" | "createdAt" | "updatedAt">) {
      const ref = await addDoc(tcol(name), { ...clean(data as any), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      return ref.id;
    },

    async update(id: string, data: Partial<T>) {
      await updateDoc(tdoc(name, id), { ...clean(data as any), updatedAt: serverTimestamp() });
    },

    async remove(id: string) {
      await deleteDoc(tdoc(name, id));
    },
  };
}
