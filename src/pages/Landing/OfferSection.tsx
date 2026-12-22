import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getOffer, Offer } from "../../services/offer";

export function OfferView({ o }: { o: Offer }) {
  return (
    <section id="ofertas" className="px-4 py-12" style={{ background: o.bg, color: o.fg }}>
      <div className="mx-auto max-w-5xl text-center">
        <p className="text-sm font-bold" style={{ color: o.accent }}>{o.badge}</p>
        <h2 className="mt-2 font-marca text-3xl font-bold">{o.title}</h2>
        <p className="mt-2 whitespace-pre-line">{o.text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          {o.cards.map((c, i) => (
            <div key={i} className="flex w-72 flex-col rounded-2xl border-2 p-5" style={{ borderColor: c.highlight ? o.accent : "transparent", background: "rgba(127,127,127,.15)" }}>
              <h3 className="font-bold">{c.name}</h3>
              <p className="mt-2 text-3xl font-bold" style={{ color: o.accent }}>{c.price}</p>
              <p className="text-sm">{c.note}</p>
              <ul className="my-4 flex-1 space-y-1 text-sm">{c.items.split("\n").filter(Boolean).map((t) => <li key={t}>✓ {t}</li>)}</ul>
              <Link to="/renovar" className="rounded-xl px-4 py-2 font-bold text-black" style={{ background: o.accent }}>{o.button}</Link>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm"><Link to="/criar-painel" className="underline">Ainda não tem painel? Comece pelo teste grátis</Link></p>
        {o.until && <p className="mt-2 text-sm">Oferta válida até {o.until.split("-").reverse().join("/")}</p>}
      </div>
    </section>
  );
}

export function OfferSection() {
  const [o, setO] = useState<Offer | null>(null);
  useEffect(() => { getOffer().then(setO).catch(() => {}); }, []);
  const expired = !!o?.until && new Date(`${o.until}T23:59:59`) < new Date();
  return o?.active && !expired ? <OfferView o={o} /> : null;
}
