import { doc, getDoc, increment, onSnapshot, orderBy, query, runTransaction, serverTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import { tcol, tdoc } from "../firebase/tenant";
import { Sale, SaleItem, SegmentPayment } from "../types";
import { round2, sumPayments } from "../utils/segmentPayments";
import { searchKey } from "../utils/text";
import { clean } from "./crud";

const col = () => tcol("sales");

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A gravação já fica salva no aparelho; não prende o caixa esperando o servidor. */
async function save(write: Promise<unknown>) {
  write.catch((e) => { console.error(e); window.alert("Uma alteração feita no caixa foi recusada pelo servidor. Confira as vendas e o estoque."); });
  if (navigator.onLine) await Promise.race([write, wait(3000)]);
}

/** Número provisório, único, para vendas feitas sem internet. */
const offlineNumber = () => `VD-OFF-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
const countersRef = () => tdoc("companySettings", "counters");

export function saleItemsTotal(items: SaleItem[]): number {
  return round2(items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unitValue) || 0), 0));
}

/** Total (itens − desconto) e quanto falta receber. */
export function saleTotals(items: SaleItem[], discount: number, amountPaid: number) {
  const totalValue = Math.max(0, round2(saleItemsTotal(items) - (Number(discount) || 0)));
  return { totalValue, openValue: round2(totalValue - (Number(amountPaid) || 0)) };
}

/** Lucro estimado da venda (preço − custo guardado na hora, menos desconto). */
export function saleProfit(sale: Sale): number {
  const cost = sale.items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.costValue) || 0), 0);
  return round2(sale.totalValue - cost);
}

/** Só mexe em produtos que ainda existem (um produto apagado não pode travar a venda). */
async function existingProductIds(ids: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  await Promise.all(
    ids.map(async (id) => {
      try {
        if ((await getDoc(tdoc("storeProducts", id))).exists()) found.add(id);
      } catch {
        // sem internet e fora do cache: o item veio da lista de produtos, então dá baixa
        found.add(id);
      }
    })
  );
  return found;
}

function qtyByProduct(items: SaleItem[]): Map<string, number> {
  const m = new Map<string, number>();
  items.forEach((i) => {
    if (i.productId) m.set(i.productId, (m.get(i.productId) || 0) + (Number(i.quantity) || 0));
  });
  return m;
}

export type SaleDraft = Pick<Sale, "date" | "clientId" | "clientName" | "items" | "discount" | "payments" | "sellerName" | "notes">;

export const SaleService = {
  subscribeAll(callback: (rows: Sale[]) => void) {
    return onSnapshot(query(col(), orderBy("number", "desc")), (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Sale[]);
    });
  },

  subscribeByClient(clientId: string, callback: (rows: Sale[]) => void) {
    return onSnapshot(query(col(), where("clientId", "==", clientId)), (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Sale[];
      rows.sort((a, b) => b.number.localeCompare(a.number));
      callback(rows);
    });
  },

  /** Próximo número (VD-000001) — atômico, não repete mesmo com dois caixas vendendo juntos. */
  async nextNumber(): Promise<string> {
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(countersRef());
      const next = (snap.exists() ? snap.data().lastSaleNumber || 0 : 0) + 1;
      tx.set(countersRef(), { lastSaleNumber: next }, { merge: true });
      return `VD-${String(next).padStart(6, "0")}`;
    });
  },

  /** Registra a venda e dá baixa no estoque, tudo na mesma gravação. */
  async create(draft: SaleDraft): Promise<Sale> {
    const number = navigator.onLine
      ? await Promise.race([this.nextNumber().catch(offlineNumber), wait(4000).then(offlineNumber)])
      : offlineNumber();
    const ref = doc(col());
    const amountPaid = round2(sumPayments(draft.payments));
    const { totalValue, openValue } = saleTotals(draft.items, draft.discount, amountPaid);
    const qty = qtyByProduct(draft.items);
    const valid = await existingProductIds([...qty.keys()]);

    const batch = writeBatch(db);
    batch.set(
      ref,
      clean({
        ...draft,
        number,
        totalValue,
        amountPaid,
        openValue,
        status: "concluida",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    qty.forEach((q, id) => {
      if (q > 0 && valid.has(id)) batch.update(tdoc("storeProducts", id), { quantity: increment(-q), updatedAt: serverTimestamp() });
    });
    await save(batch.commit());
    return { ...draft, id: ref.id, number, totalValue, amountPaid, openValue, status: "concluida" } as Sale;
  },

  /** Cancela a venda e devolve os produtos ao estoque. */
  async cancel(sale: Sale) {
    if (sale.status === "cancelada") return;
    const qty = qtyByProduct(sale.items);
    const valid = await existingProductIds([...qty.keys()]);
    const batch = writeBatch(db);
    batch.update(tdoc("sales", sale.id), { status: "cancelada", updatedAt: serverTimestamp() });
    qty.forEach((q, id) => {
      if (q > 0 && valid.has(id)) batch.update(tdoc("storeProducts", id), { quantity: increment(q), updatedAt: serverTimestamp() });
    });
    await save(batch.commit());
  },

  async addPayment(sale: Sale, payment: SegmentPayment) {
    const payments = [...(sale.payments || []), payment];
    const amountPaid = round2(sumPayments(payments));
    const { openValue } = saleTotals(sale.items, sale.discount, amountPaid);
    await save(updateDoc(tdoc("sales", sale.id), { payments, amountPaid, openValue, updatedAt: serverTimestamp() }));
  },

  async removePayment(sale: Sale, paymentId: string) {
    const payments = (sale.payments || []).filter((p) => p.id !== paymentId);
    const amountPaid = round2(sumPayments(payments));
    const { openValue } = saleTotals(sale.items, sale.discount, amountPaid);
    await save(updateDoc(tdoc("sales", sale.id), { payments, amountPaid, openValue, updatedAt: serverTimestamp() }));
  },

  search(sales: Sale[], term: string): Sale[] {
    if (!term.trim()) return sales;
    const t = searchKey(term);
    return sales.filter((s) => [s.number, s.clientName, s.sellerName].filter(Boolean).some((f) => searchKey(f).includes(t)));
  },
};
