import { increment, serverTimestamp, writeBatch, doc } from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import { tcol, tdoc } from "../firebase/tenant";
import { SegmentPaymentMethod, Part } from "../types";
import { newPaymentId, round2 } from "../utils/segmentPayments";
import { todayYMD } from "../utils/dates";
import { makeCrud } from "./crud";

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
}

export interface Sale {
  id: string;
  clientName: string;
  items: SaleItem[];
  total: number;
  method: SegmentPaymentMethod;
  date: string;
}

export const describeSale = (s: Sale) => s.items.map((i) => `${i.quantity}x ${i.name}`).join(", ");

export const SaleService = {
  subscribeAll: makeCrud<Sale>("sales", "date", "desc").subscribeAll,

  /** Grava a venda e baixa o estoque juntos. */
  async create(items: SaleItem[], method: SegmentPaymentMethod, clientName: string) {
    const batch = writeBatch(db);
    batch.set(doc(tcol("sales"), newPaymentId()), {
      clientName: clientName.trim() || "Consumidor", items, method, date: todayYMD(),
      total: round2(items.reduce((t, i) => t + i.price * i.quantity, 0)), createdAt: serverTimestamp(),
    });
    items.forEach((i) => batch.update(tdoc("parts", i.productId), { quantity: increment(-i.quantity), updatedAt: serverTimestamp() }));
    await batch.commit();
  },

  /** Apaga a venda e devolve os produtos ao estoque (produto já excluído é ignorado). */
  async cancel(sale: Sale, existingIds: string[]) {
    const batch = writeBatch(db);
    batch.delete(tdoc("sales", sale.id));
    sale.items.filter((i) => existingIds.includes(i.productId))
      .forEach((i) => batch.update(tdoc("parts", i.productId), { quantity: increment(i.quantity), updatedAt: serverTimestamp() }));
    await batch.commit();
  },
};
