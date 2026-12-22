import { useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { app } from "../firebase/firebaseConfig";

type Plan = { id: string; name: string; price: number; months: number };
const fn = (name: string) => httpsCallable<object, any>(getFunctions(app, "southamerica-east1"), name);
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Renovar() {
  const [code, setCode] = useState("");
  const [data, setData] = useState<{ name: string; plans: Plan[] } | null>(null);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>) {
    setBusy(true); setMsg("");
    try { await task(); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-md space-y-3 p-4">
      <h1 className="text-xl font-bold">Renovar meu plano</h1>
      <input className="input w-full" placeholder="Código do painel" value={code} onChange={(e) => { setCode(e.target.value); setData(null); }} />
      <button className="btn-primary w-full" disabled={busy} onClick={() => run(async () => setData((await fn("planos")({ code })).data))}>Ver planos</button>
      {data && <p>Painel: <b>{data.name}</b></p>}
      {data && <input className="input w-full" type="email" placeholder="Seu e-mail" value={email} onChange={(e) => setEmail(e.target.value)} />}
      {data?.plans.map((p) => (
        <button key={p.id} className="card w-full p-4 text-left" disabled={busy} onClick={() => run(async () => { window.location.href = (await fn("pagar")({ code, email, planId: p.id })).data.url; })}>
          <b>{p.name}</b><br />{brl(p.price)} {p.months === 0 ? "(vitalício)" : `por ${p.months} ${p.months === 1 ? "mês" : "meses"}`}
        </button>
      ))}
      {data && !data.plans.length && <p>Nenhum plano disponível. Fale com a RIKVEN.</p>}
      {msg && <p role="alert">{msg}</p>}
      <p className="text-sm text-mist-500">Após a confirmação do pagamento, o acesso é liberado automaticamente. Depois é só entrar normalmente.</p>
    </div>
  );
}
