import { useEffect, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../firebase/firebaseConfig";

type Plan = { id: string; name: string; price: number; months: number; installments: number; pix: boolean; cartao: boolean; boleto: boolean; active: boolean; only: string[] };
const base = { pix: true, cartao: true, boleto: false, active: true, only: [] as string[] };
const DEFAULTS: Plan[] = [
  { ...base, id: "mensal", name: "Mensal", price: 250, months: 1, installments: 1 },
  { ...base, id: "anual", name: "Anual (12x de 99,99)", price: 1199.88, months: 12, installments: 12 },
  { ...base, id: "vitalicio", name: "Vitalício", price: 4997, months: 0, installments: 12 },
];
const ref = () => doc(db, "platformMeta", "_planos");

export function PlansTab() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { getDoc(ref()).then((s) => setPlans(s.data()?.plans ?? DEFAULTS)).catch((e) => setMsg(e.message)); }, []);
  if (!plans) return <p>{msg || "Carregando…"}</p>;
  const set = (i: number, patch: Partial<Plan>) => setPlans(plans.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const num = (i: number, key: "price" | "months" | "installments", label: string) => (
    <label className="text-sm">{label}<input className="input w-full" type="number" min="0" step="0.01" value={plans[i][key]} onChange={(e) => set(i, { [key]: Number(e.target.value) })} /></label>
  );
  return (
    <div className="space-y-3">
      {plans.map((p, i) => (
        <div key={p.id} className="card grid gap-2 p-4 sm:grid-cols-4">
          <label className="text-sm">Nome<input className="input w-full" value={p.name} onChange={(e) => set(i, { name: e.target.value })} /></label>
          {num(i, "price", "Valor total (R$)")}{num(i, "months", "Meses (0 = vitalício)")}{num(i, "installments", "Máx. parcelas")}
          <label className="text-sm sm:col-span-4">Só para estes códigos (vazio = todos; separe por vírgula)
            <input className="input w-full" value={p.only.join(",")} onChange={(e) => set(i, { only: e.target.value.toLowerCase().replace(/\s/g, "").split(",") })} />
          </label>
          <div className="flex flex-wrap gap-4 text-sm sm:col-span-4">
            {(["pix", "cartao", "boleto", "active"] as const).map((k) => (
              <label key={k}><input type="checkbox" checked={p[k]} onChange={(e) => set(i, { [k]: e.target.checked })} /> {{ pix: "Pix", cartao: "Cartão", boleto: "Boleto", active: "Plano ativo" }[k]}</label>
            ))}
          </div>
        </div>
      ))}
      <button className="btn-secondary" onClick={() => setPlans([...plans, { ...base, id: `p${Date.now()}`, name: "Novo plano", price: 0, months: 1, installments: 1 }])}>Novo plano</button>{" "}
      <button className="btn-primary" onClick={() => setDoc(ref(), { plans: plans.map((p) => ({ ...p, only: p.only.filter(Boolean) })) }).then(() => setMsg("Salvo!"), (e) => setMsg(e.message))}>Salvar</button>
      <p>{msg}</p>
    </div>
  );
}
