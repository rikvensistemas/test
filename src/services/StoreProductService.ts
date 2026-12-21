import { increment, serverTimestamp, updateDoc } from "firebase/firestore";
import { tdoc } from "../firebase/tenant";
import { StoreProduct } from "../types";
import { searchKey } from "../utils/text";
import { sameCode } from "../utils/barcode";
import { makeCrud } from "./crud";

const crud = makeCrud<StoreProduct>("storeProducts", "name");

/** Produtos da loja (estoque do balcão). */
export const StoreProductService = {
  ...crud,

  /** Entrada (+) ou saída (−) manual de estoque. */
  async adjustStock(id: string, delta: number) {
    await updateDoc(tdoc("storeProducts", id), { quantity: increment(delta), updatedAt: serverTimestamp() });
  },

  isLow(p: StoreProduct) {
    return (Number(p.quantity) || 0) <= (Number(p.minQuantity) || 0);
  },

  search(products: StoreProduct[], term: string): StoreProduct[] {
    if (!term.trim()) return products;
    const t = searchKey(term);
    return products.filter((p) => sameCode(p.code, term) || [p.name, p.code, p.category].filter(Boolean).some((f) => searchKey(f).includes(t)));
  },
};
