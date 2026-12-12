import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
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
    const received = round2(payments.filter((p) => p.date.startsWith(month)).reduce((s, p) => s + p.amount, 0));
    const toReceive = round2(orders.filter((o) => o.status === "pronto" || o.status === "entregue").reduce((s, o) => s + Math.max(0, o.openValue || 0), 0));
    const deliveredMonth = orders.filter((o) => o.status === "entregue" && (o.deliveredDate || "").startsWith(month)).length;
    return { open, byStatus, dueToday, received, toReceive, deliveredMonth };
  }, [orders, payments, today, month]);

  const lowParts = useMemo(() => parts.filter(PartService.isLow).sort((a, b) => a.quantity - b.quantity), [parts]);
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader title={`Olá${firstName ? `, ${firstName}` : ""}`} subtitle="Veja como está a oficina hoje." icon="wrench">
        {can("serviceOrders", "create") && <button className="btn-primary" onClick={() => navigate("/ordens-de-servico?novo=1")}><span aria-hidden="true">+</span> Nova OS</button>}
        {can("vehicles", "create") && <button className="btn-secondary" onClick={() => navigate("/veiculos?novo=1")}>Novo veículo</button>}
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="OS em aberto" value={d.open.length} tone="steel" icon="clipboardCheck" hint="Orçamento até pronto" onClick={() => navigate("/ordens-de-servico")} />
        <StatCard label="Prontas para retirada" value={d.byStatus("pronto").length} tone={d.byStatus("pronto").length ? "success" : "neutral"} icon="check" hint="Avise o cliente" onClick={() => navigate("/ordens-de-servico?status=pronto")} />
        <StatCard label="Entregas de hoje / atrasadas" value={d.dueToday.length} tone={d.dueToday.length ? "warn" : "neutral"} icon="clock" onClick={() => navigate("/ordens-de-servico")} />
        {can("financial", "view")
          ? <StatCard label="Recebido no mês" value={brl(d.received)} tone="success" icon="coins" hint={d.toReceive > 0 ? `${brl(d.toReceive)} a receber` : `${d.deliveredMonth} entregue(s)`} onClick={() => navigate("/financeiro")} />
          : <StatCard label="Entregues no mês" value={d.deliveredMonth} tone="neutral" icon="truck" />}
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
                      <li key={o.id} className="rounded-lg bg-ink-700/60 px-2.5 py-1.5 text-xs">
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
                  <button className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ink-700/60" onClick={() => navigate("/ordens-de-servico")}>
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
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="truncate text-mist-100">{p.name}</span>
                  <Pill tone={p.quantity <= 0 ? "danger" : "warn"}>{p.quantity} / mín. {p.minQuantity}</Pill>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
