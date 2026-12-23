import { CSSProperties, useState } from "react";
import { billing } from "../../services/billing";

export function BuyButton({ code, block, item, style }: { code: string; block: number; item: number; style: CSSProperties }) {
  const [open, setOpen] = useState(false);
  const [buyer, setBuyer] = useState({ name: "", email: "", phone: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return <button className="px-5 py-2.5 font-semibold" style={style} onClick={() => setOpen(true)}>Comprar</button>;

  async function pay() {
    setBusy(true); setMsg("");
    try { window.location.href = (await billing("comprarSite")({ code, block, item, ...buyer })).data.url; }
    catch (e) { setMsg((e as Error).message); setBusy(false); }
  }
  return (
    <div className="space-y-2">
      {([["name", "Seu nome"], ["email", "E-mail"], ["phone", "WhatsApp"]] as const).map(([k, label]) => (
        <input key={k} className="w-full rounded-lg border bg-white px-3 py-2 text-black" placeholder={label} aria-label={label} value={buyer[k]} onChange={(e) => setBuyer({ ...buyer, [k]: e.target.value })} />
      ))}
      <button className="w-full px-5 py-2.5 font-semibold" style={style} disabled={busy} onClick={pay}>Ir para o pagamento</button>
      {msg && <p role="alert" className="text-sm">{msg}</p>}
    </div>
  );
}
