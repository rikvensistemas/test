import { normalizeName, searchKey } from "../utils/text";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import { tcol, tdoc, getCurrentTenantId } from "../firebase/tenant";
import { sharedListener } from "./sharedListener";
import { Client } from "../types";

const clientsCol = () => tcol("clients");

export const ClientService = {
  /** Escuta a lista de clientes em tempo real (usado nas telas de listagem). */
  subscribeAll(callback: (rows: Client[]) => void) {
    return sharedListener<Client>(`${getCurrentTenantId()}/clients`, (next, fail) => {
      const q = query(clientsCol(), orderBy("fullName", "asc"));
      return onSnapshot(q, (snap) => {
        next(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Client[]);
      }, fail);
    }, callback);
  },

  async getById(id: string): Promise<Client | null> {
    const snap = await getDoc(tdoc("clients", id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as any) } as Client;
  },

  async create(data: Omit<Client, "id" | "createdAt" | "updatedAt">) {
    const ref = await addDoc(clientsCol(), {
      ...data,
      fullName: normalizeName(data.fullName),
      availableCredit: data.availableCredit ?? 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  },

  async update(id: string, data: Partial<Client>) {
    await updateDoc(tdoc("clients", id), {
      ...data,
      ...(data.fullName !== undefined ? { fullName: normalizeName(data.fullName) } : {}),
      updatedAt: serverTimestamp(),
    });
  },

  async remove(id: string) {
    // Pedidos (locação), ordens de serviço (oficina) e veículos (oficina) mantêm o histórico do cliente.
    for (const [colName, what] of [["orders", "pedidos"], ["serviceOrders", "ordens de serviço"], ["vehicles", "veículos cadastrados"], ["sales", "vendas"]] as const) {
      const used = await getDocs(query(tcol(colName), where("clientId", "==", id), limit(1)));
      if (!used.empty) {
        throw new Error(`Este cliente possui ${what} e não pode ser excluído. (O histórico dele precisa ser mantido.)`);
      }
    }
    await deleteDoc(tdoc("clients", id));
  },

  /** Filtro local — a lista completa já vem do listener em tempo real. */
  search(clients: Client[], term: string): Client[] {
    if (!term.trim()) return clients;
    const t = searchKey(term);
    return clients.filter((c) =>
      [c.fullName, c.cpf, c.phone, c.whatsapp, c.email, c.city]
        .filter(Boolean)
        .some((field) => searchKey(field).includes(t))
    );
  },
};
