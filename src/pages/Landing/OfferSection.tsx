import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getOffer, Offer } from "../../services/offer";

export function OfferView({ o }: { o: Offer }) {
  return (
    <section id="ofertas" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-14 sm:px-6">
      <p className="text-sm font-semibold text-mist-500">{o.badge}</p>
      <h2 className="mt-1 font-marca text-2xl font-bold sm:text-3xl">{o.title}</h2>
      <p className="mt-2 max-w-xl whitespace-pre-line text-mist-500">{o.text}</p>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {o.cards.map((c, i) => (
          <div key={i} className="card flex flex-col p-5" style={c.highlight ? { borderColor: o.accent, borderWidth: 2 } : undefined}>
            <h3 className="font-semibold text-mist-300">{c.name}</h3>
            <p className="mt-2 font-marca text-3xl font-bold">{c.price}</p>
            <p className="text-sm text-mist-500">{c.note}</p>
            <ul className="my-4 flex-1 space-y-1 text-sm text-mist-300">{c.items.split("\n").filter(Boolean).map((t) => <li key={t}>✓ {t}</li>)}</ul>
            <Link to="/renovar" className={c.highlight ? "btn-primary justify-center" : "btn-secondary justify-center"}>{o.button}</Link>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm text-mist-500">
        <Link to="/criar-painel" className="underline">Ainda não tem painel? Comece pelo teste grátis</Link>
        {o.until && <span className="block">Oferta válida até {o.until.split("-").reverse().join("/")}</span>}
      </p>
    </section>
  );
}

export function OfferSection() {
  const [o, setO] = useState<Offer | null>(null);
  useEffect(() => { getOffer().then(setO).catch(() => {}); }, []);
  const expired = !!o?.until && new Date(`${o.until}T23:59:59`) < new Date();
  return o?.active && !expired ? <OfferView o={o} /> : null;
}
