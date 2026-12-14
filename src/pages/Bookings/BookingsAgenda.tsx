import React, { useMemo, useState } from "react";
import { ConfirmDialog } from "../../components/Modal";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Notice, SearchField } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { BookingsService } from "../../services/BookingService";
import { Booking, BookingConfig, BookingService, BookingStaff, BookingStatus } from "../../types";
import { dateBR, parseLocalDate, todayYMD } from "../../utils/dates";
import { brl, round2 } from "../../utils/segmentPayments";
import { BookingActionHandler, BookingCard } from "./BookingCard";
import { isLive, shiftDay } from "./bookingRules";
import { DayColumns } from "./DayColumns";
import { MonthView } from "./MonthView";
import { MoveModal } from "./MoveModal";
import { NewBookingModal } from "./NewBookingModal";
import { PaymentModal } from "./PaymentModal";
import { ReminderModal } from "./ReminderModal";

import { errorMessage } from "../../utils/errors";
type View = "dia" | "proximos" | "mes" | "pendentes";
type Layout = "auto" | "lista" | "colunas";

/**
 * Agenda de agendamentos com clientes. Cada pedaço mora no seu arquivo:
 *  - bookingRules.ts  → o que dá para fazer em cada status
 *  - BookingCard.tsx  → o cartão (botão principal + menu "⋯")
 *  - DayColumns.tsx   → o dia em colunas por profissional
 *  - MonthView.tsx    → calendário do mês
 *  - New/Move/Payment/ReminderModal.tsx → janelas
 * Este arquivo só junta tudo e guarda o estado da tela.
 */
export function BookingsAgenda({
  bookings,
  services,
  staff,
  config,
}: {
  bookings: Booking[];
  services: BookingService[];
  staff: BookingStaff[];
  config: BookingConfig;
}) {
  const { user, can } = useAuth();
  const canEdit = can("bookings", "edit");
  const canDelete = can("bookings", "delete");

  const [view, setView] = useState<View>("dia");
  const [layout, setLayout] = useState<Layout>("auto");
  const [day, setDay] = useState(todayYMD());
  const [month, setMonth] = useState(todayYMD().slice(0, 7));
  const [staffFilter, setStaffFilter] = useState("");
  const [term, setTerm] = useState("");
  const [showOff, setShowOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [newOpen, setNewOpen] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const [moving, setMoving] = useState<Booking | null>(null);
  const [payFor, setPayFor] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Booking | null>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);

  const today = todayYMD();
  const tomorrow = shiftDay(today, 1);
  const monthNow = today.slice(0, 7);
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const colorOf = (id: string) => staffById.get(id)?.color || "#64748b";
  const activeStaff = staff.filter((s) => s.active);

  const match = (b: Booking) => {
    if (staffFilter && b.staffId !== staffFilter) return false;
    const q = term.trim().toLowerCase();
    if (!q) return true;
    return b.clientName.toLowerCase().includes(q) || b.clientPhone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "§") || b.code.toLowerCase().includes(q) || b.serviceName.toLowerCase().includes(q);
  };

  const stats = useMemo(() => {
    const live = bookings.filter(isLive);
    const weekEnd = shiftDay(today, 7);
    return {
      today: live.filter((b) => b.date === today).length,
      pending: bookings.filter((b) => b.status === "pendente").length,
      week: live.filter((b) => b.date >= today && b.date <= weekEnd).length,
      received: round2(bookings.filter((b) => b.status !== "cancelado").flatMap((b) => b.payments || []).filter((p) => p.date.startsWith(monthNow)).reduce((s, p) => s + p.amount, 0)),
    };
  }, [bookings, today, monthNow]);

  /* eslint-disable react-hooks/exhaustive-deps */
  const dayList = useMemo(
    () => bookings.filter((b) => b.date === day && match(b) && (showOff || isLive(b))).sort((a, b) => a.time.localeCompare(b.time)),
    [bookings, day, staffFilter, term, showOff]
  );
  const pendingList = useMemo(
    () => bookings.filter((b) => b.status === "pendente" && match(b)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    [bookings, staffFilter, term]
  );
  const nextList = useMemo(() => {
    const end = shiftDay(today, 7);
    return bookings.filter((b) => isLive(b) && b.date >= today && b.date <= end && match(b)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }, [bookings, today, staffFilter, term]);
  const tomorrowList = useMemo(
    () =>
      bookings
        .filter((b) => b.date === tomorrow && (b.status === "pendente" || b.status === "confirmado") && (!staffFilter || b.staffId === staffFilter))
        .sort((a, b) => a.time.localeCompare(b.time)),
    [bookings, tomorrow, staffFilter]
  );
  const countByDay = useMemo(() => {
    const m = new Map<string, { live: number; pending: number }>();
    bookings.filter((b) => isLive(b) && match(b)).forEach((b) => {
      const c = m.get(b.date) || { live: 0, pending: 0 };
      c.live++;
      if (b.status === "pendente") c.pending++;
      m.set(b.date, c);
    });
    return m;
  }, [bookings, staffFilter, term]);
  /* eslint-enable react-hooks/exhaustive-deps */

  const paying = bookings.find((b) => b.id === payFor) || null;
  const effectiveLayout = layout === "auto" ? (activeStaff.length > 1 ? "colunas" : "lista") : layout;

  async function run(id: string, fn: () => Promise<void>) {
    setError(null);
    setBusyId(id);
    try {
      await fn();
    } catch (e: unknown) {
      setError(errorMessage(e) === "SLOT_TAKEN" ? "Esse horário já está ocupado por outro agendamento." : errorMessage(e).includes("permission") ? "Você não tem permissão para esta ação." : errorMessage(e) || "Não foi possível concluir.");
    } finally {
      setBusyId(null);
    }
  }
  const setStatus = (b: Booking, status: BookingStatus) => run(b.id, () => BookingsService.setStatus(b, status));

  /** Todo clique em botão/menu de um cartão passa por aqui. */
  const onAction: BookingActionHandler = (action, b) => {
    switch (action) {
      case "confirmar":
      case "reativar":
        return void setStatus(b, "confirmado");
      case "concluir":
        return void setStatus(b, "concluido");
      case "faltou":
        return void setStatus(b, "faltou");
      case "remarcar":
        return setMoving(b);
      case "pagamento":
        return setPayFor(b.id);
      case "cancelar":
        return setToCancel(b);
      case "excluir":
        return setToDelete(b);
      case "whatsapp":
        return;
    }
  };

  const cardList = (list: Booking[], showDate?: boolean) => (
    <ul className="space-y-3">
      {list.map((b) => (
        <BookingCard key={b.id} booking={b} showDate={showDate} color={colorOf(b.staffId)} busy={busyId === b.id} canEdit={canEdit} canDelete={canDelete} onAction={onAction} />
      ))}
    </ul>
  );

  const VIEWS: [View, string][] = [
    ["dia", "Dia"],
    ["proximos", "Próximos 7 dias"],
    ["mes", "Mês"],
    ["pendentes", `Pendentes${stats.pending ? ` (${stats.pending})` : ""}`],
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Hoje" value={stats.today} tone="steel" icon="calendarCheck" hint="agendamentos ativos · toque para ver" onClick={() => { setDay(today); setView("dia"); }} />
        <StatCard label="Aguardando confirmação" value={stats.pending} tone={stats.pending ? "champagne" : "neutral"} icon="clock" hint={stats.pending ? "toque para ver" : "nada pendente"} onClick={() => setView("pendentes")} />
        <StatCard label="Próximos 7 dias" value={stats.week} tone="neutral" icon="calendar" hint="toque para ver a lista" onClick={() => setView("proximos")} />
        {can("financial", "view") || can("bookings", "edit") ? <StatCard label="Recebido no mês" value={brl(stats.received)} tone="success" icon="coins" hint="pagamentos de agendamentos" /> : <span />}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap rounded-xl border border-ink-600 bg-ink-800 p-0.5" role="tablist" aria-label="Modo de visualização">
          {VIEWS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === k ? "bg-steel text-on-diamond" : "text-mist-500 hover:text-mist-100"}`}>
              {l}
            </button>
          ))}
        </div>
        <select value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} className="!w-auto" aria-label="Filtrar por profissional">
          <option value="">Toda a equipe</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <SearchField value={term} onChange={setTerm} placeholder="Cliente, telefone ou código…" className="min-w-[200px] flex-1 sm:max-w-xs" />
        {can("bookings", "create") && (
          <button className="btn-primary ml-auto" onClick={() => setNewOpen(true)}>
            <span aria-hidden="true">+</span> Novo agendamento
          </button>
        )}
      </div>

      {error && <Notice tone="danger">{error}</Notice>}

      {view === "dia" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary !px-3" onClick={() => setDay(shiftDay(day, -1))} aria-label="Dia anterior">
              ‹
            </button>
            <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="!w-44" aria-label="Dia" />
            <button className="btn-secondary !px-3" onClick={() => setDay(shiftDay(day, 1))} aria-label="Próximo dia">
              ›
            </button>
            {day !== today && (
              <button className="btn-ghost text-sm" onClick={() => setDay(today)}>
                Hoje
              </button>
            )}
            <p className="text-sm font-semibold capitalize text-mist-100">{parseLocalDate(day).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}</p>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {canEdit && tomorrowList.length > 0 && (
                <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => setRemindOpen(true)}>
                  Lembrar amanhã ({tomorrowList.length})
                </button>
              )}
              {activeStaff.length > 1 && (
                <div className="inline-flex rounded-lg border border-ink-600 bg-ink-800 p-0.5" role="group" aria-label="Forma de exibir o dia">
                  {([["colunas", "Colunas"], ["lista", "Lista"]] as const).map(([k, l]) => (
                    <button key={k} aria-pressed={effectiveLayout === k} onClick={() => setLayout(k)} className={`rounded-md px-2.5 py-1 text-xs font-semibold ${effectiveLayout === k ? "bg-steel text-on-diamond" : "text-mist-500 hover:text-mist-100"}`}>
                      {l}
                    </button>
                  ))}
                </div>
              )}
              <label className="flex items-center gap-2 text-xs !mb-0 text-mist-500">
                <input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} className="!w-auto" /> Mostrar cancelados e faltas
              </label>
            </div>
          </div>
          {dayList.length === 0 ? (
            <div className="card">
              <EmptyState icon="calendar" title="Nenhum agendamento neste dia" text="Quando um cliente agendar pelo link, ele aparece aqui na hora." />
            </div>
          ) : effectiveLayout === "colunas" ? (
            <DayColumns bookings={dayList} staff={staff} onlyStaffId={staffFilter || undefined} colorOf={colorOf} busyId={busyId} canEdit={canEdit} canDelete={canDelete} onAction={onAction} />
          ) : (
            cardList(dayList)
          )}
        </section>
      )}

      {view === "proximos" && (
        <section className="space-y-3">
          {nextList.length === 0 ? (
            <div className="card">
              <EmptyState icon="calendar" title="Nada nos próximos 7 dias" text="Os agendamentos dos próximos dias aparecem aqui, em ordem." />
            </div>
          ) : (
            cardList(nextList, true)
          )}
        </section>
      )}

      {view === "pendentes" && (
        <section className="space-y-3">
          {pendingList.length === 0 ? (
            <div className="card">
              <EmptyState icon="check" title="Nada aguardando confirmação" text="Agendamentos feitos pela página que precisam da sua aprovação aparecem aqui." />
            </div>
          ) : (
            cardList(pendingList, true)
          )}
        </section>
      )}

      {view === "mes" && (
        <MonthView
          month={month}
          onMonthChange={setMonth}
          today={today}
          countByDay={countByDay}
          onPickDay={(d) => {
            setDay(d);
            setView("dia");
          }}
        />
      )}

      <NewBookingModal open={newOpen} onClose={() => setNewOpen(false)} services={services} staff={staff} config={config} defaultDate={view === "dia" ? day : today} onCreated={(d) => { setDay(d); setView("dia"); }} />
      <MoveModal booking={moving} onClose={() => setMoving(null)} staff={staff} config={config} services={services} />
      <PaymentModal booking={paying} onClose={() => setPayFor(null)} userName={user?.name} onError={setError} />
      <ReminderModal open={remindOpen} onClose={() => setRemindOpen(false)} date={tomorrow} bookings={tomorrowList} />

      <ConfirmDialog
        open={!!toCancel}
        danger
        title="Cancelar agendamento?"
        message={toCancel ? `${toCancel.clientName} — ${toCancel.serviceName}, ${dateBR(toCancel.date)} às ${toCancel.time}. O horário volta a ficar livre na página. Avise o cliente se precisar.` : ""}
        onCancel={() => setToCancel(null)}
        onConfirm={() => {
          const b = toCancel;
          setToCancel(null);
          if (b) setStatus(b, "cancelado");
        }}
      />
      <ConfirmDialog
        open={!!toDelete}
        danger
        title="Excluir de vez?"
        message="O agendamento some do histórico e não dá para desfazer. Para só liberar o horário, prefira Cancelar."
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          const b = toDelete;
          setToDelete(null);
          if (b) run(b.id, () => BookingsService.remove(b));
        }}
      />
    </div>
  );
}
