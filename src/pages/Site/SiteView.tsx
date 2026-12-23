import { useEffect } from "react";
import { Block, Site, safeUrl } from "./model";
import { BuyButton } from "./BuyButton";

export function SiteView({ site, code }: { site: Site; code: string }) {
  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${site.font.replace(/ /g, "+")}&display=swap`;
    document.head.appendChild(l);
    return () => l.remove();
  }, [site.font]);

  const phone = site.whatsapp.replace(/\D/g, "");
  const button = { background: site.accent, color: site.bg, borderRadius: site.radius };
  const cta = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-block px-5 py-2.5 font-semibold" style={button}>{label}</a>
  );
  const picture = (url: string, cls: string) =>
    safeUrl(url) && <img src={safeUrl(url)} alt="" className={cls} style={{ borderRadius: site.radius }} />;

  const render = (b: Block, index: number) => (
    <>
      {b.type === "hero" && picture(b.image, "mb-6 max-h-[28rem] w-full object-cover")}
      <h2 className="font-bold leading-tight" style={{ fontSize: `${(b.type === "hero" ? 2 : 1.3) + b.size * 0.3}rem` }}>{b.title}</h2>
      {b.text && <p className="mt-3 whitespace-pre-line opacity-80">{b.text}</p>}
      {b.type === "texto" && picture(b.image, "mt-4 w-full object-cover")}
      {b.type === "itens" && (
        <div className="mt-6 grid gap-4 text-left" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${b.cols === 1 ? 100 : b.cols === 2 ? 20 : 14}rem), 1fr))` }}>
          {b.items.map((i, n) => i.name && (
            <div key={n} className="flex flex-col gap-2 border p-4" style={{ borderColor: `${site.fg}22`, borderRadius: site.radius }}>
              {picture(i.image, "aspect-square w-full object-cover")}
              <h3 className="font-semibold">{i.name}</h3>
              <p className="flex-1 text-sm opacity-75">{i.desc}</p>
              {i.price && <p className="text-lg font-bold" style={{ color: site.accent }}>{i.price}</p>}
              {site.checkout && /[1-9]/.test(i.price) ? <BuyButton code={code} block={index} item={n} style={button} />
                : safeUrl(i.pay) ? cta(safeUrl(i.pay), "Comprar")
                : phone && cta(`https://wa.me/${phone}?text=${encodeURIComponent(`Olá! Tenho interesse em: ${i.name}`)}`, "Pedir no WhatsApp")}
            </div>
          ))}
        </div>
      )}
      {b.type === "links" && (
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {b.items.filter((i) => i.name && safeUrl(i.pay)).map((i, n) => <span key={n}>{cta(safeUrl(i.pay), i.name)}</span>)}
        </div>
      )}
      {b.type === "agenda" && <div className="mt-5">{cta(`${window.location.pathname}#/agendar/${code}`, "Agendar horário")}</div>}
    </>
  );

  return (
    <div style={{ background: site.bg, color: site.fg, fontFamily: `'${site.font}', sans-serif` }} className="min-h-full">
      {site.blocks.map((b, n) => (
        <section key={n} className="mx-auto max-w-5xl px-5 py-10" style={{ textAlign: b.align }}>{render(b, n)}</section>
      ))}
    </div>
  );
}
