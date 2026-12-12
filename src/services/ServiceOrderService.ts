import {
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import { tcol, tdoc } from "../firebase/tenant";
import { SegmentPayment, ServiceOrder, ServiceOrderItem, ServiceOrderStatus } from "../types";
import { searchKey } from "../utils/text";
import { todayYMD } from "../utils/dates";
import { round2, sumPayments } from "../utils/segmentPayments";
import { orderTotals, partsDelta } from "../utils/serviceOrderTotals";
import { clean } from "./crud";

const col = () => tcol("serviceOrders");
const countersRef = () => tdoc("companySettings", "counters");

/**
 * Em quais status a OS já "pegou" as peças do estoque.
 * Orçamento e aprovado ainda não consomem nada; a partir da execução, sim.
 * Cancelando (ou voltando para orçamento), as peças voltam para o estoque.
 */
export const STOCK_STATUSES: ServiceOrderStatus[] = ["em_execucao", "aguardando_peca", "pronto", "entregue"];

/** OS ainda em andamento (não entregue nem cancelada). */
export const OPEN_STATUSES: ServiceOrderStatus[] = ["orcamento", "aprovado", "em_execucao", "aguardando_peca", "pronto"];

type OrderDraft = Omit<ServiceOrder, "id" | "number" | "createdAt" | "updatedAt" | "stockDeducted" | "totalValue" | "openValue" | "amountPaid" | "payments">;

/** Só mexe em peças que ainda existem (uma peça apagada não pode travar a OS). */
async function existingPartIds(ids: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  await Promise.all(
    ids.map(async (id) => {
      const snap = await getDoc(tdoc("parts", id));
      if (snap.exists()) found.add(id);
    })
  );
  return found;
}

/**
 * Descobre o que fazer no estoque quando a OS muda e devolve o ajuste por peça
 * (positivo = sai do estoque, negativo = volta) e o novo valor de stockDeducted.
 */
function planStock(old: ServiceOrder | null, nextItems: ServiceOrderItem[], nextStatus: ServiceOrderStatus) {
  const wasDeducted = old?.stockDeducted === true;
  const shouldDeduct = STOCK_STATUSES.includes(nextStatus);
  const adjust = new Map<string, number>();

  const addAll = (items: ServiceOrderItem[], sign: 1 | -1) =>
    items.forEach((i) => {
      if (i.kind !== "peca" || !i.refId) return;
      adjust.set(i.refId, (adjust.get(i.refId) || 0) + sign * (Number(i.quantity) || 0));
    });

  if (wasDeducted && shouldDeduct) {
    partsDelta(old!.items, nextItems).forEach((v, k) => adjust.set(k, v));
  } else if (!wasDeducted && shouldDeduct) {
    addAll(nextItems, 1);
  } else if (wasDeducted && !shouldDeduct) {
    addAll(old!.items, -1);
  }
  return { adjust, stockDeducted: shouldDeduct };
}

export const ServiceOrderService = {
  subscribeAll(callback: (rows: ServiceOrder[]) => void) {
    return onSnapshot(query(col(), orderBy("number", "desc")), (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ServiceOrder[]);
    });
  },

  /** Ordens de um cliente ou veículo (para o histórico). */
  subscribeBy(field: "clientId" | "vehicleId", id: string, callback: (rows: ServiceOrder[]) => void) {
    return onSnapshot(query(col(), where(field, "==", id)), (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ServiceOrder[];
      rows.sort((a, b) => b.number.localeCompare(a.number));
      callback(rows);
    });
  },

  /** Próximo número sequencial (OS-000001) — atômico, não repete mesmo com duas pessoas criando juntas. */
  async nextNumber(): Promise<string> {
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(countersRef());
      const current = snap.exists() ? snap.data().lastServiceOrderNumber || 0 : 0;
      const next = current + 1;
      tx.set(countersRef(), { lastServiceOrderNumber: next }, { merge: true });
      return `OS-${String(next).padStart(6, "0")}`;
    });
  },

  async create(draft: OrderDraft): Promise<string> {
    const number = await this.nextNumber();
    const ref = doc(col());
    const { totalValue, openValue } = orderTotals(draft.items, draft.discount, 0);
    const { adjust, stockDeducted } = planStock(null, draft.items, draft.status);
    const valid = await existingPartIds([...adjust.keys()]);

    const batch = writeBatch(db);
    batch.set(
      ref,
      clean({
        ...draft,
        number,
        payments: [],
        amountPaid: 0,
        totalValue,
        openValue,
        stockDeducted,
        deliveredDate: draft.status === "entregue" ? draft.deliveredDate || todayYMD() : undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    adjust.forEach((qty, partId) => {
      if (qty !== 0 && valid.has(partId)) batch.update(tdoc("parts", partId), { quantity: increment(-qty), updatedAt: serverTimestamp() });
    });
    await batch.commit();
    return ref.id;
  },

  /**
   * Salva alterações de uma OS existente. Se mudaram itens ou status, o estoque
   * de peças é acertado na MESMA gravação — ou tudo grava, ou nada.
   */
  async save(old: ServiceOrder, patch: Partial<OrderDraft>) {
    const items = patch.items ?? old.items;
    const status = patch.status ?? old.status;
    const discount = patch.discount ?? old.discount;
    const { totalValue, openValue } = orderTotals(items, discount, old.amountPaid || 0);
    const { adjust, stockDeducted } = planStock(old, items, status);
    const valid = await existingPartIds([...adjust.keys()]);

    const deliveredDate =
      status === "entregue" ? patch.deliveredDate || old.deliveredDate || todayYMD() : status === "cancelado" ? old.deliveredDate : undefined;

    const batch = writeBatch(db);
    batch.update(
      tdoc("serviceOrders", old.id),
      clean({
        ...patch,
        items,
        status,
        discount,
        totalValue,
        openValue,
        stockDeducted,
        deliveredDate: deliveredDate ?? "",
        updatedAt: serverTimestamp(),
      })
    );
    adjust.forEach((qty, partId) => {
      if (qty !== 0 && valid.has(partId)) batch.update(tdoc("parts", partId), { quantity: increment(-qty), updatedAt: serverTimestamp() });
    });
    await batch.commit();
  },

  async changeStatus(order: ServiceOrder, status: ServiceOrderStatus) {
    await this.save(order, { status });
  },

  async addPayment(order: ServiceOrder, payment: SegmentPayment) {
    const payments = [...(order.payments || []), payment];
    const amountPaid = round2(sumPayments(payments));
    const { openValue } = orderTotals(order.items, order.discount, amountPaid);
    await updateDoc(tdoc("serviceOrders", order.id), { payments, amountPaid, openValue, updatedAt: serverTimestamp() });
  },

  async removePayment(order: ServiceOrder, paymentId: string) {
    const payments = (order.payments || []).filter((p) => p.id !== paymentId);
    const amountPaid = round2(sumPayments(payments));
    const { openValue } = orderTotals(order.items, order.discount, amountPaid);
    await updateDoc(tdoc("serviceOrders", order.id), { payments, amountPaid, openValue, updatedAt: serverTimestamp() });
  },

  search(orders: ServiceOrder[], term: string): ServiceOrder[] {
    if (!term.trim()) return orders;
    const t = searchKey(term).replace(/[^a-z0-9 ]/g, "");
    return orders.filter((o) =>
      [o.number, o.clientName, o.vehiclePlate, o.vehicleDesc, o.complaint, o.staffName].filter(Boolean).some((f) => searchKey(f).replace(/[^a-z0-9 ]/g, "").includes(t))
    );
  },
};
