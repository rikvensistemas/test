import { useEffect, useState } from "react";
import { limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { tcol } from "../../firebase/tenant";
import { billing, brl } from "../../services/billing";

export function GatewayCard({ code }: { code: string }) {
  const [info, setInfo] = useState<{ configured: boolean; webhook: string } | null>(null);
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState("");
  const [orders, setOrders] = useState<any[]>([]);

  async function call(extra: object, ok = "") {
    setMsg(ok ? "Salvando…" : "");
    try { setInfo((await billing("salvarGateway")({ code, ...extra })).data); setToken(""); setMsg(ok); }
    catch (e) { setMsg((e as Error).message); }
  }
  useEffect(() => { call({}); }, [code]);
  useEffect(() => onSnapshot(query(tcol("siteOrders"), orderBy("createdAt", "desc"), limit(30)),
    (s) => setOrders(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), [code]);

  return (
    <div className="card space-y-2 p-4">
      <h2 className="font-semibold">Receber pagamentos no site</h2>
      <button className="btn-primary w-full" onClick={async () => {
        setMsg("Abrindo o Mercado Pago…");
        try { window.location.href = (await billing("salvarGateway")({ code, connect: true })).data.url; }
        catch (e) { setMsg((e as Error).message); }
      }}>{info?.configured ? "Trocar conta do Mercado Pago" : "Conectar com Mercado Pago"}</button>
      <p className="text-sm text-mist-500">{info?.configured ? "Mercado Pago conectado." : "Entre na sua conta e autorize. Nada para copiar."}</p>
      <details><summary className="cursor-pointer text-sm">Conectar manualmente</summary>
      <input className="input w-full" type="password" autoComplete="off" placeholder="Access Token (APP_USR-…)" aria-label="Access Token" value={token} onChange={(e) => setToken(e.target.value)} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={!token} onClick={() => call({ token }, "Conectado.")}>Conectar</button>
        {info?.configured && <button className="btn-secondary" onClick={() => call({ remove: true }, "Desconectado.")}>Desconectar</button>}
      </div>
      {info && <p className="break-all text-sm">No Mercado Pago, em Webhooks (produção), marque o evento <b>Order</b> e cole:<br /><code>{info.webhook}</code></p>}
      </details>
      <p role="status" className="text-sm">{msg}</p>
      {orders.length > 0 && (
        <details><summary className="cursor-pointer font-semibold">Pedidos do site ({orders.length})</summary>
          {orders.map((o) => <p key={o.id} className="border-t py-1 text-sm">{o.status === "pago" ? "✅ Pago" : "⏳ Aguardando"} · {o.item} · {brl(o.price)}<br />{o.name} · {o.phone || o.email}</p>)}
        </details>
      )}
    </div>
  );
}
