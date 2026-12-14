import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { DrillDown, DrillDownModal } from "../../components/DrillDownModal";
import { PeriodFilter, usePeriod } from "../../components/PeriodFilter";
import { QuickNav } from "../../components/QuickNav";
import { CloudinaryService } from "../../services/CloudinaryService";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Pill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useSegmentPayments } from "../../hooks/useSegmentPayments";
import { saleProfit } from "../../services/SaleService";
import { StoreProductService } from "../../services/StoreProductService";
import { StoreProduct } from "../../types";
import { dateBR, todayYMD } from "../../utils/dates";
import { brl, round2 } from "../../utils/segmentPayments";

export default function StoreDashboard() {
  const navigate = useNavigate();
  const [drill, setDrill] = useState<DrillDown | null>(null);
  const per = usePeriod();
  const go = (to: string) => () => navigate(to);
  const { user, can } = useAuth();
  const { sales, payments } = useSegmentPayments("loja");
  const [products, setProducts] = useState<StoreProduct[]>([]);
  useEffect(() => StoreProductService.subscribeAll(setProducts), []);

  const today = todayYMD();
  const month = today.slice(0, 7);

  const d = useMemo(() => {
    const live = sales.filter((s) => s.status !== "cancelada");
    const todaySales = live.filter((s) => per.has(s.date));
    const monthSales = live.filter((s) => per.has(s.date));
    const todayTotal = round2(todaySales.reduce((a, s) => a + s.totalValue, 0));
    const received = round2(payments.filter((p) => per.has(p.date)).reduce((a, p) => a + p.amount, 0));
    const toReceive = round2(live.reduce((a, s) => a + Math.max(0, s.openValue || 0), 0));
    const profit = round2(monthSales.reduce((a, s) => a + saleProfit(s), 0));
    const ticket = todaySales.length ? round2(todayTotal / todaySales.length) : 0;

    const sold = new Map<string, { name: string; qty: number; total: number }>();
    monthSales.forEach((s) => s.items.forEach((i) => {
      const k = i.productId || i.name;
      const cur = sold.get(k) || { name: i.name, qty: 0, total: 0 };
      cur.qty += i.quantity;
      cur.total += i.quantity * i.unitValue;
      sold.set(k, cur);
    }));
    const top = [...sold.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
    return { todaySales, todayTotal, received, toReceive, profit, ticket, top, latest: live.slice(0, 6) };
  }, [sales, payments, today, month, per.start, per.end]);

  const low = useMemo(() => products.filter((p) => p.active !== false && StoreProductService.isLow(p)).sort((a, b) => a.quantity - b.quantity), [products]);
  const showSales = (title: string, list: typeof sales) => () => setDrill({ title, subtitle: `${list.length} venda(s)`, rows: list.map((s) => ({
    label: `${s.number} · ${s.clientName}`, sub: `${dateBR(s.date)}${s.openValue > 0.009 ? ` · falta ${brl(s.openValue)}` : ""}`,
    value: brl(s.totalValue), openLabel: "Abrir venda", onOpen: go(`/vendas?buscar=${encodeURIComponent(s.number)}`),
  })) });
  const showReceived = () => { const list = payments.filter((p) => per.has(p.date)); setDrill({ title: `Recebido ${per.label}`, subtitle: `${list.length} pagamento(s) · total ${brl(d.received)}`, rows: list.map((p) => ({ label: `${p.who} · ${p.what}`, sub: dateBR(p.date), value: brl(p.amount), onOpen: go(`/vendas?buscar=${encodeURIComponent(p.what)}`) })) }); };
  const openProduct = (name: string) => can("storeProducts", "view") ? go(`/produtos?buscar=${encodeURIComponent(name)}`) : undefined;
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader title={`Olá${firstName ? `, ${firstName}` : ""}`} subtitle="Veja como está a loja hoje." icon="store">
        {can("sales", "create") && <button className="btn-primary" onClick={() => navigate("/vendas?nova=1")}><span aria-hidden="true">+</span> Nova venda</button>}
        {can("storeProducts", "create") && <button className="btn-secondary" onClick={() => navigate("/produtos?novo=1")}>Novo produto</button>}
      </PageHeader>

      <QuickNav items={[["sales","/vendas","cart","Vendas","Vender e consultar"],["storeProducts","/produtos","package","Produtos","Estoque e fotos"],["clients","/clientes","users","Clientes","Buscar e cadastrar"],["financial","/financeiro","coins","Financeiro","Recebimentos"]]} />
      <PeriodFilter p={per} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={`Vendido ${per.label}`} value={brl(d.todayTotal)} tone="steel" icon="cart" hint={`${d.todaySales.length} venda(s)${d.ticket ? ` · ticket ${brl(d.ticket)}` : ""}`} onClick={showSales(`Vendido ${per.label}`, d.todaySales)} />
        {can("financial", "view")
          ? <StatCard label={`Recebido ${per.label}`} value={brl(d.received)} tone="success" icon="coins" hint={`Lucro estimado ${brl(d.profit)}`} onClick={showReceived} />
          : <StatCard label="Vendas no período" value={sales.filter((s) => s.status !== "cancelada" && per.has(s.date)).length} tone="neutral" icon="receipt" />}
        <StatCard label="A receber (fiado)" value={brl(d.toReceive)} tone={d.toReceive > 0 ? "warn" : "neutral"} icon="cash" hint={d.toReceive > 0 ? "Vendas com saldo em aberto" : "Nada pendente"} onClick={showSales("A receber (fiado)", sales.filter((s) => s.status !== "cancelada" && s.openValue > 0.009))} />
        <StatCard label="Estoque baixo" value={low.length} tone={low.length > 0 ? "warn" : "neutral"} icon="alert" hint="Produtos no mínimo ou abaixo" onClick={can("storeProducts", "view") ? () => navigate("/produtos?baixo=1") : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-1" aria-label="Últimas vendas">
          <header className="flex items-center justify-between border-b border-ink-600 px-4 py-3">
            <h2 className="font-display text-lg text-mist-100">Últimas vendas</h2>
            <button className="text-sm font-semibold text-steel hover:underline" onClick={() => navigate("/vendas")}>Ver todas →</button>
          </header>
          {d.latest.length === 0 ? <EmptyState icon="cart" title="Nenhuma venda ainda" /> : (
            <ul className="divide-y divide-ink-600">
              {d.latest.map((s) => (
                <li key={s.id} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={showSales(`${s.number} · ${s.clientName}`, [s])} className="cursor-pointer hover:bg-ink-700/60 flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0"><span className="block truncate font-semibold text-mist-100">{s.number} · {s.clientName}</span><span className="text-xs text-mist-500">{dateBR(s.date)}</span></span>
                  <span className="shrink-0 text-right"><b>{brl(s.totalValue)}</b>{s.openValue > 0.009 && <span className="block text-[11px] text-warn">falta {brl(s.openValue)}</span>}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-label="Mais vendidos">
          <header className="border-b border-ink-600 px-4 py-3"><h2 className="font-display text-lg text-mist-100">Mais vendidos no período</h2></header>
          {d.top.length === 0 ? <EmptyState icon="tag" title="Sem vendas no período" /> : (
            <ol className="divide-y divide-ink-600">
              {d.top.map((t, i) => (
                <li key={t.name} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={showSales(`Vendas com ${t.name}`, sales.filter((s) => s.status !== "cancelada" && per.has(s.date) && s.items.some((i) => i.name === t.name)))} className="cursor-pointer hover:bg-ink-700/60 flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-steel/10 text-xs font-bold text-steel">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-mist-100">{t.name}</span>
                  <span className="shrink-0 text-xs text-mist-500">{t.qty} un · {brl(t.total)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card" aria-label="Estoque baixo">
          <header className="border-b border-ink-600 px-4 py-3"><h2 className="font-display text-lg text-mist-100">Repor estoque</h2></header>
          {low.length === 0 ? <EmptyState icon="package" title="Estoque em dia" text="Nenhum produto no mínimo ou abaixo." /> : (
            <ul className="divide-y divide-ink-600">
              {low.slice(0, 7).map((p) => (
                <li key={p.id} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={openProduct(p.name)} className="cursor-pointer hover:bg-ink-700/60 flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="flex min-w-0 items-center gap-2">{p.photoUrl && <img src={CloudinaryService.thumb(p.photoUrl, 64)} alt="" className="h-8 w-8 rounded object-cover" />}<span className="truncate text-mist-100">{p.name}</span></span>
                  <Pill tone={p.quantity <= 0 ? "danger" : "warn"}>{p.quantity} / mín. {p.minQuantity}</Pill>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <DrillDownModal drillDown={drill} onClose={() => setDrill(null)} />
    </div>
  );
}
