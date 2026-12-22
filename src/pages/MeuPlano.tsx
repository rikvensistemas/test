import { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { billing, brl, period, Plan } from "../services/billing";

export default function MeuPlano() {
  const { tenant, user } = useAuth();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [email, setEmail] = useState(user?.email ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const lifetime = tenant?.plan === "active" && !tenant.paidUntil;

  useEffect(() => {
    if (!tenant || tenant.legacy || lifetime) return;
    billing("planos")({ code: tenant.id })
      .then((r) => { setPlans(r.data.plans); setCurrent(r.data.current); })
      .catch((e) => setMsg(e.message));
  }, [tenant?.id, lifetime]);

  if (!tenant) return null;
  const end = tenant.plan === "trial" ? tenant.trialEndsAt : tenant.paidUntil;
  const title = lifetime ? "Plano vitalício" : tenant.plan === "trial" ? "Teste grátis" : current ? `Plano ${current}` : "Assinatura ativa";

  async function pay(planId: string) {
    setBusy(true); setMsg("");
    try { window.location.href = (await billing("pagar")({ code: tenant!.id, email, planId })).data.url; }
    catch (e) { setMsg((e as Error).message); setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="card p-6">
        <h1 className="font-marca text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-mist-500">
          {lifetime ? "Seu acesso não vence. Não há nada a pagar."
            : end ? `${end.getTime() < Date.now() ? "Venceu em" : "Válido até"} ${end.toLocaleDateString("pt-BR")}.` : "Sem data de vencimento."}
        </p>
      </div>
      {!lifetime && !tenant.legacy && (
        <>
          <h2 className="font-bold">{tenant.plan === "trial" ? "Assinar um plano" : "Renovar ou mudar de plano"}</h2>
          <label className="block text-sm text-mist-500">E-mail para o pagamento
            <input className="input mt-1 w-full" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {!plans && !msg && <p className="text-mist-500">Carregando planos…</p>}
          {plans?.map((p) => (
            <div key={p.id} className="card flex flex-wrap items-center gap-3 p-4">
              <div>
                <p className="font-bold">{p.name}</p>
                <p className="text-sm text-mist-500">{brl(p.price)} {period(p.months)}</p>
              </div>
              <button className="btn-primary ml-auto" disabled={busy} onClick={() => pay(p.id)}>Pagar</button>
            </div>
          ))}
          {plans && !plans.length && <p>Nenhum plano disponível. Fale com a RIKVEN.</p>}
          <p className="text-sm text-mist-500">O tempo pago é somado ao que você ainda tem. A liberação é automática após a confirmação.</p>
        </>
      )}
      {msg && <p role="alert">{msg}</p>}
    </div>
  );
}
