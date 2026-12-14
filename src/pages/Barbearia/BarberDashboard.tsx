import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { DrillDown, DrillDownModal } from "../../components/DrillDownModal";
import { PeriodFilter, usePeriod } from "../../components/PeriodFilter";
import { QuickNav } from "../../components/QuickNav";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Pill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { BookingConfigService, BookingsService } from "../../services/BookingService";
import { Booking, BookingConfig, BOOKING_STATUS_LABELS } from "../../types";
import { dateBR, todayYMD } from "../../utils/dates";
import { endTime } from "../../utils/scheduling";
import { brl, round2 } from "../../utils/segmentPayments";

export default function BarberDashboard() {
  const navigate = useNavigate();
  const [drill, setDrill] = useState<DrillDown | null>(null);
  const per = usePeriod();
  const go = (to: string) => () => navigate(to);
  const { user, can } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [config, setConfig] = useState<BookingConfig | null | undefined>(undefined);
  useEffect(() => BookingsService.subscribeAll(setBookings), []);
  useEffect(() => BookingConfigService.subscribe(setConfig), []);

  const today = todayYMD();
  const month = today.slice(0, 7);
  const d = useMemo(() => {
    const live = bookings.filter((b) => b.status !== "cancelado" && b.status !== "faltou");
    const todayList = live.filter((b) => b.date === today).sort((a, b) => a.time.localeCompare(b.time));
    const monthDone = bookings.filter((b) => b.status === "concluido" && per.has(b.date));
    const received = round2(bookings.filter((b) => b.status !== "cancelado").flatMap((b) => b.payments || []).filter((p) => per.has(p.date)).reduce((s, p) => s + p.amount, 0));
    const next = live.filter((b) => b.date > today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 5);
    const noShows = bookings.filter((b) => b.status === "faltou" && per.has(b.date)).length;
    return { todayList, pending: bookings.filter((b) => b.status === "pendente").length, done: monthDone.length, received, next, noShows };
  }, [bookings, today, month, per.start, per.end]);

  const showB = (title: string, list: Booking[]) => () => setDrill({ title, subtitle: `${list.length} agendamento(s)`, rows: list.map((b) => ({
    label: b.clientName, sub: `${dateBR(b.date)} ${b.time} · ${b.serviceName} · ${b.staffName} · ${BOOKING_STATUS_LABELS[b.status]}`,
    value: "", openLabel: "Abrir agenda", onOpen: go("/agendamentos-clientes"),
  })) });
  const showReceived = () => { const list = bookings.filter((b) => b.status !== "cancelado").flatMap((b) => (b.payments || []).filter((p) => per.has(p.date)).map((p) => ({ b, p }))); setDrill({ title: `Recebido ${per.label}`, subtitle: `${list.length} pagamento(s) · total ${brl(d.received)}`, rows: list.map(({ b, p }) => ({ label: `${b.clientName} · ${b.serviceName}`, sub: dateBR(p.date), value: brl(p.amount), onOpen: go("/financeiro") })) }); };
  const first = (user?.name || "").split(" ")[0];
  return (
    <div className="space-y-6">
      <PageHeader title={`Olá${first ? `, ${first}` : ""}`} subtitle="Sua agenda de hoje e o que precisa de atenção." icon="scissors">
        {can("bookings", "create") && <button className="btn-primary" onClick={() => navigate("/agendamentos-clientes")}><span aria-hidden="true">+</span> Agenda</button>}
      </PageHeader>

      {config !== undefined && !config?.enabled && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-champagne/40 p-4">
          <p className="text-sm text-mist-300"><strong className="text-mist-100">Sua página de agendamento ainda não está no ar.</strong> Cadastre serviços e equipe e ligue a página para receber agendamentos pelo link.</p>
          <button className="btn-primary" onClick={() => navigate("/agendamentos-clientes")}>Configurar agora</button>
        </div>
      )}

      <QuickNav items={[["bookings","/agendamentos-clientes","calendarCheck","Agenda","Horários e serviços"],["clients","/clientes","users","Clientes","Histórico"],["financial","/financeiro","coins","Financeiro","Recebimentos"],["expenses","/despesas","cash","Despesas","Saídas"]]} />
      <PeriodFilter p={per} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Atendimentos hoje" value={d.todayList.length} tone="steel" icon="calendarCheck" onClick={showB("Atendimentos hoje", d.todayList)} />
        <StatCard label="Aguardando confirmação" value={d.pending} tone={d.pending ? "champagne" : "neutral"} icon="clock" onClick={showB("Aguardando confirmação", bookings.filter((b) => b.status === "pendente"))} />
        <StatCard label={`Concluídos ${per.label}`} value={d.done} tone="success" icon="check" hint={d.noShows ? `${d.noShows} falta(s)` : undefined} onClick={showB(`Concluídos ${per.label}`, bookings.filter((b) => b.status === "concluido" && per.has(b.date)))} />
        {can("financial", "view") ? <StatCard label={`Recebido ${per.label}`} value={brl(d.received)} tone="success" icon="coins" onClick={showReceived} /> : <span />}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="mb-3 font-display text-lg text-mist-100">Hoje</h2>
          {d.todayList.length === 0 ? <EmptyState icon="calendar" title="Nada marcado para hoje" /> : (
            <ul className="divide-y divide-ink-600">
              {d.todayList.map((b) => (
                <li key={b.id} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={showB(b.clientName, [b])} className="cursor-pointer hover:bg-ink-700/60 flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span><strong className="text-mist-100">{b.time}–{endTime(b.time, b.durationMin)}</strong> · {b.clientName}<span className="block text-xs text-mist-500">{b.serviceName} · {b.staffName}</span></span>
                  <Pill tone={b.status === "pendente" ? "champagne" : b.status === "concluido" ? "success" : "steel"}>{BOOKING_STATUS_LABELS[b.status]}</Pill>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card p-4">
          <h2 className="mb-3 font-display text-lg text-mist-100">Próximos</h2>
          {d.next.length === 0 ? <EmptyState icon="calendar" title="Sem agendamentos futuros" /> : (
            <ul className="divide-y divide-ink-600">
              {d.next.map((b) => (
                <li key={b.id} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={showB(b.clientName, [b])} className="cursor-pointer hover:bg-ink-700/60 py-2.5 text-sm"><strong className="text-mist-100">{dateBR(b.date)} · {b.time}</strong> · {b.clientName}<span className="block text-xs text-mist-500">{b.serviceName} · {b.staffName}</span></li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <DrillDownModal drillDown={drill} onClose={() => setDrill(null)} />
    </div>
  );
}
