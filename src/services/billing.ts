import { useEffect, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { app } from "../firebase/firebaseConfig";

export type Plan = { id: string; name: string; price: number; months: number };
export const billing = (name: string) => httpsCallable<object, any>(getFunctions(app, "southamerica-east1"), name);
export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const period = (m: number) => (m === 0 ? "pagamento único" : m === 1 ? "por mês" : `por ${m} meses`);

/** Menor mensalidade avulsa e menor plano anual, para a página inicial. */
export function usePrices() {
  const [plans, setPlans] = useState<Plan[]>([]);
  useEffect(() => { billing("precos")({}).then((r) => setPlans(r.data.plans)).catch(() => {}); }, []);
  const cheapest = (m: number) => plans.filter((p) => p.months === m).sort((a, b) => a.price - b.price)[0];
  return { monthly: cheapest(1), yearly: cheapest(12) };
}
