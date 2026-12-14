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
import { PartService } from "../../services/PartService";
import { OPEN_STATUSES } from "../../services/ServiceOrderService";
import { formatPlate } from "../../services/VehicleService";
import { Part, ServiceOrderStatus, SERVICE_ORDER_STATUS_LABELS } from "../../types";
import { dateBR, isOverdue, todayYMD } from "../../utils/dates";
import { brl, round2 } from "../../utils/segmentPayments";
import { SERVICE_ORDER_TONE } from "../../utils/statusTones";

const BOARD: ServiceOrderStatus[] = ["orcamento", "aprovado", "em_execucao", "aguardando_peca", "pronto"];

export default function WorkshopDashboard() {
  const navigate = useNavigate();
  const [drill, setDrill] = useState<DrillDown | null>(null);
  const per = usePeriod();
  const go = (to: string) => () => navigate(to);
  const { user, can } = useAuth();
  const { orders, payments } = useSegmentPayments("oficina");
  const [parts, setParts] = useState<Part[]>([]);
  useEffect(() => PartService.subscribeAll(setParts), []);

  const today = todayYMD();
  const month = today.slice(0, 7);

  const d = useMemo(() => {
    const open = orders.filter((o) => OPEN_STATUSES.includes(o.status));
    const byStatus = (s: ServiceOrderStatus) => orders.filter((o) => o.status === s);
    const dueToday = open.filter((o) => o.expectedDate && o.expectedDate <= today).sort((a, b) => (a.expectedDate || "").localeCompare(b.expectedDate || ""));
    const received = round2(payments.filter((p) => per.has(p.date)).reduce((s, p) => s + p.amount, 0));
    const toReceive = round2(orders.filter((o) => o.status === "pronto" || o.status === "entregue").reduce((s, o) => s + Math.max(0, o.openValue || 0), 0));
    const deliveredMonth = orders.filter((o) => o.status === "entregue" && per.has(o.deliveredDate)).length;
    return { open, byStatus, dueToday, received, toReceive, deliveredMonth };
  }, [orders, payments, today, month, per.start, per.end]);

  const lowParts = useMemo(() => parts.filter(PartService.isLow).sort((a, b) => a.quantity - b.quantity), [parts]);
  const showOS = (title: string, list: typeof orders) => () => setDrill({ title, subtitle: `${list.length} ordem(ns) de serviço`, rows: list.map((o) => ({
    label: `${o.number} · ${o.clientName}`,
    sub: `${SERVICE_ORDER_STATUS_LABELS[o.status]} · ${formatPlate(o.vehiclePlate)} · ${o.vehicleDesc}${o.expectedDate ? ` · previsão ${dateBR(o.expectedDate)}` : ""}`,
    value: can("financial", "view") ? brl(o.totalValue) : "", openLabel: "Abrir OS", onOpen: go(`/ordens-de-servico?buscar=${encodeURIComponent(o.number)}`),
  })) });
  const showReceived = () => { const list = payments.filter((p) => per.has(p.date)); setDrill({ title: `Recebido ${per.label}`, subtitle: `${list.length} pagamento(s) · total ${brl(d.received)}`, rows: list.map((p) => ({ label: `${p.who} · ${p.what}`, sub: dateBR(p.date), value: brl(p.amount), onOpen: go("/financeiro") })) }); };
  const openPart = (name: string) => can("parts", "view") ? go(`/pecas?buscar=${encodeURIComponent(name)}`) : undefined;
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader title={`Olá${firstName ? `, ${firstName}` : ""}`} subtitle="Veja como está a oficina hoje." icon="wrench">
        {can("serviceOrders", "create") && <button className="btn-primary" onClick={() => navigate("/ordens-de-servico?novo=1")}><span aria-hidden="true">+</span> Nova OS</button>}
        {can("vehicles", "create") && <button className="btn-secondary" onClick={() => navigate("/veiculos?novo=1")}>Novo veículo</button>}
      </PageHeader>

      <QuickNav items={[["serviceOrders","/ordens-de-servico","clipboardCheck","Ordens de serviço","Orçar e acompanhar"],["vehicles","/veiculos","wrench","Veículos","Histórico por placa"],["clients","/clientes","users","Clientes","Buscar e cadastrar"],["parts","/pecas","package","Peças","Estoque e fotos"],["catalog","/servicos","tag","Serviços","Mão de obra"]]} />
      <PeriodFilter p={per} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="OS em aberto" value={d.open.length} tone="steel" icon="clipboardCheck" hint="Orçamento até pronto" onClick={showOS("OS em aberto", d.open)} />
        <StatCard label="Prontas para retirada" value={d.byStatus("pronto").length} tone={d.byStatus("pronto").length ? "success" : "neutral"} icon="check" hint="Avise o cliente" onClick={showOS("Prontas para retirada", d.byStatus("pronto"))} />
        <StatCard label="Entregas de hoje / atrasadas" value={d.dueToday.length} tone={d.dueToday.length ? "warn" : "neutral"} icon="clock" onClick={showOS("Entregas de hoje / atrasadas", d.dueToday)} />
        {can("financial", "view")
          ? <StatCard label={`Recebido ${per.label}`} value={brl(d.received)} tone="success" icon="coins" hint={d.toReceive > 0 ? `${brl(d.toReceive)} a receber` : `${d.deliveredMonth} entregue(s)`} onClick={showReceived} />
          : <StatCard label="Entregues no período" value={d.deliveredMonth} tone="neutral" icon="truck" />}
      </div>

      <section aria-label="Quadro de ordens de serviço">
        <h2 className="mb-3 font-display text-lg text-mist-100">Quadro de OS</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {BOARD.map((s) => {
            const list = d.byStatus(s);
            return (
              <div key={s} className="card flex flex-col p-3">
                <button className="mb-2 flex items-center justify-between text-left" onClick={() => navigate(`/ordens-de-servico?status=${s}`)}>
                  <span className="text-xs font-bold uppercase tracking-wider text-mist-500">{SERVICE_ORDER_STATUS_LABELS[s]}</span>
                  <Pill tone={SERVICE_ORDER_TONE[s]}>{list.length}</Pill>
                </button>
                {list.length === 0 ? <p className="py-3 text-center text-xs text-mist-700">—</p> : (
                  <ul className="space-y-1.5">
                    {list.slice(0, 4).map((o) => (
                      <li key={o.id} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={showOS(`${o.number} · ${o.clientName}`, [o])} className="cursor-pointer rounded-lg bg-ink-700/60 px-2.5 py-1.5 text-xs">
                        <span className="font-mono font-bold text-mist-100">{formatPlate(o.vehiclePlate)}</span>
                        <span className="block truncate text-mist-500">{o.clientName}</span>
                      </li>
                    ))}
                    {list.length > 4 && <li className="text-center text-[11px] text-mist-500">+{list.length - 4}</li>}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card" aria-label="Entregas">
          <header className="border-b border-ink-600 px-4 py-3"><h2 className="font-display text-lg text-mist-100">Entregas de hoje e atrasadas</h2></header>
          {d.dueToday.length === 0 ? <EmptyState icon="clock" title="Nenhuma entrega pendente" /> : (
            <ul className="divide-y divide-ink-600">
              {d.dueToday.slice(0, 8).map((o) => (
                <li key={o.id}>
                  <button className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ink-700/60" onClick={showOS(`${o.number} · ${o.clientName}`, [o])}>
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-mist-100">{o.number} · {o.clientName}</span><span className="block truncate text-xs text-mist-500">{formatPlate(o.vehiclePlate)} · {o.vehicleDesc}</span></span>
                    <span className={`shrink-0 text-xs font-semibold ${isOverdue(o.expectedDate) ? "text-danger" : "text-warn"}`}>{isOverdue(o.expectedDate) ? `atrasada (${dateBR(o.expectedDate)})` : "hoje"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-label="Estoque baixo">
          <header className="flex items-center justify-between border-b border-ink-600 px-4 py-3">
            <h2 className="font-display text-lg text-mist-100">Peças com estoque baixo</h2>
            {lowParts.length > 0 && can("parts", "view") && <button className="text-sm font-semibold text-steel hover:underline" onClick={() => navigate("/pecas?baixo=1")}>Ver todas →</button>}
          </header>
          {lowParts.length === 0 ? <EmptyState icon="package" title="Estoque em dia" text="Nenhuma peça no mínimo ou abaixo." /> : (
            <ul className="divide-y divide-ink-600">
              {lowParts.slice(0, 8).map((p) => (
                <li key={p.id} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={openPart(p.name)} className="cursor-pointer hover:bg-ink-700/60 flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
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
