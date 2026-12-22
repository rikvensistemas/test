import { useEffect, useState } from "react";
import { DEFAULT_OFFER, getOffer, Offer, OfferCard, saveOffer } from "../../services/offer";
import { OfferView } from "../Landing/OfferSection";

const THEMES: Record<string, Partial<Offer>> = {
  Natal: { badge: "🎄 Oferta de Natal", bg: "#0f2a1d", fg: "#ffffff", accent: "#d4af37" },
  "Ano Novo": { badge: "🎆 Oferta de Ano Novo", bg: "#0b1330", fg: "#ffffff", accent: "#f5c542" },
  "Black Friday": { badge: "🔥 Black Friday", bg: "#0a0a0a", fg: "#ffffff", accent: "#ffcc00" },
  "Padrão": { badge: "Nossos planos", bg: "#111827", fg: "#ffffff", accent: "#cbd5e1" },
};

export function OffersTab() {
  const [o, setO] = useState<Offer | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { getOffer().then(setO).catch((e) => setMsg(e.message)); }, []);
  if (!o) return <p>{msg || "Carregando…"}</p>;
  const set = (p: Partial<Offer>) => { setO({ ...o, ...p }); setMsg(""); };
  const setCard = (i: number, p: Partial<OfferCard>) => set({ cards: o.cards.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const field = (label: string, value: string, on: (v: string) => void, type = "text") => (
    <label className="block text-sm">{label}<input className="input w-full" type={type} value={value} onChange={(e) => on(e.target.value)} /></label>
  );
  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-4">
        <label className="block font-bold"><input type="checkbox" checked={o.active} onChange={(e) => set({ active: e.target.checked })} /> Mostrar na página inicial</label>
        <div className="flex flex-wrap gap-2">{Object.entries(THEMES).map(([n, t]) => <button key={n} className="btn-secondary" onClick={() => set(t)}>{n}</button>)}</div>
        {field("Selo", o.badge, (badge) => set({ badge }))}
        {field("Título", o.title, (title) => set({ title }))}
        {field("Texto", o.text, (text) => set({ text }))}
        {field("Texto do botão", o.button, (button) => set({ button }))}
        {field("Válida até (vazio = sem prazo)", o.until, (until) => set({ until }), "date")}
        <div className="grid grid-cols-3 gap-2">
          {field("Cor do fundo", o.bg, (bg) => set({ bg }), "color")}
          {field("Cor do texto", o.fg, (fg) => set({ fg }), "color")}
          {field("Cor de destaque", o.accent, (accent) => set({ accent }), "color")}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {o.cards.map((c, i) => (
          <div key={i} className="card space-y-2 p-4">
            {field("Plano", c.name, (name) => setCard(i, { name }))}
            {field("Preço", c.price, (price) => setCard(i, { price }))}
            {field("Observação", c.note, (note) => setCard(i, { note }))}
            <label className="block text-sm">Vantagens (uma por linha)<textarea className="input w-full" rows={4} value={c.items} onChange={(e) => setCard(i, { items: e.target.value })} /></label>
            <label className="block text-sm"><input type="checkbox" checked={c.highlight} onChange={(e) => setCard(i, { highlight: e.target.checked })} /> Destacar</label>
            <button className="btn-ghost" onClick={() => set({ cards: o.cards.filter((_, j) => j !== i) })}>Remover</button>
          </div>
        ))}
      </div>
      <button className="btn-secondary" onClick={() => set({ cards: [...o.cards, { ...DEFAULT_OFFER.cards[0], name: "Novo plano" }] })}>Adicionar cartão</button>{" "}
      <button className="btn-primary" onClick={() => saveOffer(o).then(() => setMsg("Salvo!"), (e) => setMsg(e.message))}>Salvar oferta</button>
      <p>{msg}</p>
      <p className="text-sm">Prévia. O valor cobrado é o da aba Planos, então mantenha os dois iguais.</p>
      <OfferView o={o} />
    </div>
  );
}
