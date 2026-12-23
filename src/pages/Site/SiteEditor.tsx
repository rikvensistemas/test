import { useEffect, useState } from "react";
import { getDoc, setDoc } from "firebase/firestore";
import { tdoc } from "../../firebase/tenant";
import { useAuth } from "../../hooks/useAuth";
import { CloudinaryService } from "../../services/CloudinaryService";
import { SiteView } from "./SiteView";
import { GatewayCard } from "./GatewayCard";
import { Block, EMPTY, FONTS, Item, LABELS, Site, THEMES, block, item } from "./model";

export default function SiteEditor() {
  const { tenant } = useAuth();
  const [site, setSite] = useState<Site | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getDoc(tdoc("publicSite", "main"))
      .then((s) => setSite(s.exists() ? { ...EMPTY, ...(s.data() as Site) } : EMPTY))
      .catch(() => setMsg("Não foi possível carregar o site. Atualize a página."));
  }, [tenant?.id]);

  if (!tenant || !site) return <p>{msg || "Carregando…"}</p>;
  const link = `${window.location.origin}${window.location.pathname}#/site/${tenant.id}`;
  const set = (p: Partial<Site>) => setSite((s) => ({ ...s!, ...p }));
  const setBlock = (n: number, p: Partial<Block>) => setSite((s) => ({ ...s!, blocks: s!.blocks.map((b, i) => (i === n ? { ...b, ...p } : b)) }));
  const setItem = (n: number, k: number, p: Partial<Item>) =>
    setSite((s) => ({ ...s!, blocks: s!.blocks.map((b, i) => (i === n ? { ...b, items: b.items.map((it, j) => (j === k ? { ...it, ...p } : it)) } : b)) }));
  const move = (n: number, to: number) => {
    const blocks = [...site.blocks];
    const [b] = blocks.splice(n, 1);
    blocks.splice(to, 0, b);
    set({ blocks });
  };

  async function save(published: boolean) {
    setMsg("Salvando…");
    try {
      await setDoc(tdoc("publicSite", "main"), { ...site!, published });
      set({ published });
      setMsg(published ? "Publicado." : "Salvo. O site está fora do ar.");
    } catch { setMsg("Não foi possível salvar. Só administrador ou gerente pode editar."); }
  }

  const photo = (done: (url: string) => void) => (
    <input type="file" accept="image/*" aria-label="Enviar foto" onChange={async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      setMsg("Enviando foto…");
      try { done(await CloudinaryService.uploadImage(f)); setMsg("Foto enviada."); }
      catch (err) { setMsg((err as Error).message); }
    }} />
  );
  const field = (label: string, value: string, on: (v: string) => void) => (
    <input className="input w-full" placeholder={label} aria-label={label} value={value} onChange={(e) => on(e.target.value)} />
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[24rem_1fr]">
      <div className="space-y-4">
        <div className="card space-y-3 p-4">
          <h1 className="font-marca text-xl font-bold">Meu site externo</h1>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => save(true)}>Publicar</button>
            <button className="btn-secondary" onClick={() => save(false)}>Tirar do ar</button>
            {site.published && <button className="btn-secondary" onClick={() => navigator.clipboard.writeText(link).then(() => setMsg("Link copiado."))}>Copiar link</button>}
          </div>
          {site.published && <a className="block break-all text-sm underline" href={link} target="_blank" rel="noreferrer">{link}</a>}
          <p role="status" className="text-sm text-mist-500">{msg}</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(THEMES).map(([name, [bg, fg, accent, font]]) => (
              <button key={name} className="rounded-lg border px-3 py-1.5 text-sm font-semibold" style={{ background: bg, color: fg, borderColor: accent }} onClick={() => set({ theme: name, bg, fg, accent, font })}>{name}</button>
            ))}
          </div>
          <select className="input w-full" aria-label="Fonte" value={site.font} onChange={(e) => set({ font: e.target.value })}>{FONTS.map((f) => <option key={f}>{f}</option>)}</select>
          <div className="flex gap-3 text-sm">
            {(["bg", "fg", "accent"] as const).map((k, i) => (
              <label key={k}>{["Fundo", "Texto", "Destaque"][i]}<input type="color" className="block" value={site[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>
            ))}
          </div>
          <label className="block text-sm">Cantos arredondados<input type="range" min={0} max={32} className="w-full" value={site.radius} onChange={(e) => set({ radius: +e.target.value })} /></label>
          {field("WhatsApp com DDI e DDD (5575999999999)", site.whatsapp, (whatsapp) => set({ whatsapp }))}
        </div>

        <label className="card flex gap-2 p-4 text-sm">
          <input type="checkbox" checked={!!site.checkout} onChange={(e) => set({ checkout: e.target.checked })} />
          Vender com pagamento no site (conecte abaixo e clique em Publicar)
        </label>
        <GatewayCard code={tenant.id} />
        {site.blocks.map((b, n) => (
          <details key={n} className="card p-4">
            <summary className="cursor-pointer font-semibold">{LABELS[b.type]}: {b.title}</summary>
            <div className="mt-3 space-y-2">
              <div className="flex gap-3 text-sm underline">
                <button disabled={n === 0} onClick={() => move(n, n - 1)}>Subir</button>
                <button disabled={n === site.blocks.length - 1} onClick={() => move(n, n + 1)}>Descer</button>
                <button onClick={() => window.confirm("Remover este bloco?") && set({ blocks: site.blocks.filter((_, i) => i !== n) })}>Remover</button>
              </div>
              {field("Título", b.title, (title) => setBlock(n, { title }))}
              <textarea className="input w-full" rows={3} placeholder="Texto" aria-label="Texto" value={b.text} onChange={(e) => setBlock(n, { text: e.target.value })} />
              <label className="block text-sm">Tamanho do título<input type="range" min={0} max={5} className="w-full" value={b.size} onChange={(e) => setBlock(n, { size: +e.target.value })} /></label>
              <select className="input w-full" aria-label="Alinhamento" value={b.align} onChange={(e) => setBlock(n, { align: e.target.value as Block["align"] })}><option value="center">Centralizado</option><option value="left">À esquerda</option></select>
              {(b.type === "hero" || b.type === "texto") && photo((image) => setBlock(n, { image }))}
              {b.type === "itens" && <select className="input w-full" aria-label="Colunas" value={b.cols} onChange={(e) => setBlock(n, { cols: +e.target.value })}><option value={1}>Cartões largos</option><option value={2}>Cartões médios</option><option value={3}>Cartões pequenos</option></select>}
              {b.items.map((it, k) => (
                <div key={k} className="space-y-2 border-t pt-2">
                  {field(b.type === "links" ? "Nome (Instagram, Facebook…)" : "Nome do produto ou serviço", it.name, (name) => setItem(n, k, { name }))}
                  {b.type === "itens" && <>
                    {field("Descrição", it.desc, (desc) => setItem(n, k, { desc }))}
                    {field("Preço (R$ 35,00)", it.price, (price) => setItem(n, k, { price }))}
                    {photo((image) => setItem(n, k, { image }))}
                  </>}
                  {field(b.type === "links" ? "Link (https://…)" : "Link de pagamento, opcional (https://…)", it.pay, (pay) => setItem(n, k, { pay }))}
                  <button className="text-sm underline" onClick={() => setBlock(n, { items: b.items.filter((_, j) => j !== k) })}>Remover item</button>
                </div>
              ))}
              {(b.type === "itens" || b.type === "links") && <button className="btn-secondary" onClick={() => setBlock(n, { items: [...b.items, item()] })}>Adicionar item</button>}
            </div>
          </details>
        ))}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(LABELS) as Block["type"][]).map((t) => <button key={t} className="btn-secondary" onClick={() => set({ blocks: [...site.blocks, block(t)] })}>+ {LABELS[t]}</button>)}
        </div>
      </div>
      <div className="card max-h-[85vh] overflow-auto lg:sticky lg:top-4" aria-label="Prévia"><SiteView site={site} code={tenant.id} /></div>
    </div>
  );
}
