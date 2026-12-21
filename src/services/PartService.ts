import { increment, serverTimestamp, updateDoc } from "firebase/firestore";
import { tdoc } from "../firebase/tenant";
import { Part } from "../types";
import { searchKey } from "../utils/text";
import { sameCode } from "../utils/barcode";
import { makeCrud } from "./crud";

const crud = makeCrud<Part>("parts", "name");

export const PartService = {
  ...crud,

  /** Entrada (+) ou saída (−) de estoque. Usa increment: duas pessoas ajustando juntas não se sobrescrevem. */
  async adjustStock(id: string, delta: number) {
    await updateDoc(tdoc("parts", id), { quantity: increment(delta), updatedAt: serverTimestamp() });
  },

  isLow(p: Part) {
    return (Number(p.quantity) || 0) <= (Number(p.minQuantity) || 0);
  },

  search(parts: Part[], term: string): Part[] {
    if (!term.trim()) return parts;
    const t = searchKey(term);
    return parts.filter((p) => sameCode(p.code, term) || [p.name, p.code, p.brand, p.supplier, p.location].filter(Boolean).some((f) => searchKey(f).includes(t)));
  },
};
