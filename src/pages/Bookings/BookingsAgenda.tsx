import React, { useEffect, useMemo, useState } from "react";
import { ConfirmDialog, Modal } from "../../components/Modal";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Field, Notice, Pill, SearchField } from "../../components/ui";
import type { BadgeTone } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { BookingsService } from "../../services/BookingService";
import {
  Booking,
  BookingConfig,
  BookingService,
  BookingStaff,
  BookingStatus,
  BOOKING_PAYMENT_STATUS_LABELS,
  BOOKING_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  SegmentPaymentMethod,
} from "../../types";
import { amountDueFor, formatPhone, makeBookingCode, staffForService, whatsappLink } from "../../utils/booking";
import { dateBR, parseLocalDate, todayYMD, toYMD } from "../../utils/dates";
import { endTime } from "../../utils/scheduling";
import { brl, newPaymentId, round2, SEGMENT_PAYMENT_METHODS } from "../../utils/segmentPayments";
import { SlotPicker } from "./SlotPicker";

const STATUS_TONE: Record<BookingStatus, BadgeTone> = {
  pendente: "champagne",
  confirmado: "steel",
  concluido: "success",
  faltou: "warn",
  cancelado: "danger",
};
const PAY_TONE: Record<Booking["paymentStatus"], BadgeTone> = { nao_exigido: "neutral", pendente: "warn", informado: "steel", pago: "success" };
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

type View = "dia" | "mes" | "pendentes";

function shiftDay(ymd: string, delta: number) {
  const d = parseLocalDate(ymd);
  d.setDate(d.getDate() + delta);
  return toYMD(d);
}

const isLive = (b: Booking) => b.status !== "cancelado" && b.status !== "faltou";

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
  const [view, setView] = useState<View>("dia");
  const [day, setDay] = useState(todayYMD());
  const [month, setMonth] = useState(todayYMD().slice(0, 7));
  const [staffFilter, setStaffFilter] = useState("");
  const [term, setTerm] = useState("");
  const [showOff, setShowOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [newOpen, setNewOpen] = useState(false);
  const [moving, setMoving] = useState<Booking | null>(null);
  const [payFor, setPayFor] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Booking | null>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);

  const today = todayYMD();
  const monthNow = today.slice(0, 7);
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const color = (id: string) => staffById.get(id)?.color || "#64748b";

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

  const dayList = useMemo(
    () => bookings.filter((b) => b.date === day && match(b) && (showOff || isLive(b))).sort((a, b) => a.time.localeCompare(b.time)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings, day, staffFilter, term, showOff]
  );
  const pendingList = useMemo(
    () => bookings.filter((b) => b.status === "pendente" && match(b)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings, staffFilter, term]
  );

  const paying = bookings.find((b) => b.id === payFor) || null;

  async function run(id: string, fn: () => Promise<void>) {
    setError(null);
    setBusyId(id);
    try {
      await fn();
    } catch (e: any) {
      setError(e?.message === "SLOT_TAKEN" ? "Esse horário já está ocupado por outro agendamento." : e?.message?.includes("permission") ? "Você não tem permissão para esta ação." : e?.message || "Não foi possível concluir.");
    } finally {
      setBusyId(null);
    }
  }

  const setStatus = (b: Booking, status: BookingStatus) => run(b.id, () => BookingsService.setStatus(b, status));
  const canEdit = can("bookings", "edit");

  /* ------------------------------ cartão de um agendamento ------------------------------ */
  function Card({ b, showDate }: { b: Booking; showDate?: boolean }) {
    const dueLeft = Math.max(0, round2((b.amountDue || 0) - (b.amountPaid || 0)));
    return (
      <li className={`card relative overflow-hidden p-4 ${isLive(b) ? "" : "opacity-70"}`}>
        <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: color(b.staffId) }} aria-hidden="true" />
        <div className="flex flex-wrap items-start justify-between gap-3 pl-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-mist-100">
              {showDate && <span className="mr-2 text-steel">{dateBR(b.date)}</span>}
              {b.time} – {endTime(b.time, b.durationMin)}
              <span className="ml-2 font-normal text-mist-500">· {b.durationMin} min</span>
            </p>
            <p className="mt-0.5 truncate text-base font-bold text-mist-100">{b.clientName}</p>
            <p className="text-sm text-mist-300">
              {b.serviceName} <span className="text-mist-500">· com {b.staffName}</span>
            </p>
            <p className="mt-0.5 text-xs text-mist-500">
              {b.clientPhone}
              {b.clientEmail ? ` · ${b.clientEmail}` : ""} · cód. <span className="font-mono">{b.code}</span> · {b.source === "link" ? "pela página" : "pelo painel"}
            </p>
            {b.notes && <p className="mt-1 rounded-md bg-ink-700 px-2 py-1 text-xs text-mist-300">“{b.notes}”</p>}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Pill tone={STATUS_TONE[b.status]}>{BOOKING_STATUS_LABELS[b.status]}</Pill>
            {b.paymentStatus !== "nao_exigido" && <Pill tone={PAY_TONE[b.paymentStatus]}>{BOOKING_PAYMENT_STATUS_LABELS[b.paymentStatus]}</Pill>}
            {b.price > 0 && (
              <span className="text-xs text-mist-500">
                {brl(b.price)}
                {b.amountDue > 0 && ` · exigido ${brl(b.amountDue)}`}
                {b.amountPaid > 0 && ` · pago ${brl(b.amountPaid)}`}
              </span>
            )}
          </div>
        </div>

        {canEdit && (
          <div className="mt-3 flex flex-wrap gap-1.5 pl-2">
            {b.status === "pendente" && (
              <button className="btn-primary !px-3 !py-1.5 text-xs" disabled={busyId === b.id} onClick={() => setStatus(b, "confirmado")}>
                Confirmar
              </button>
            )}
            {b.status === "confirmado" && (
              <button className="btn-primary !px-3 !py-1.5 text-xs" disabled={busyId === b.id} onClick={() => setStatus(b, "concluido")}>
                Concluir
              </button>
            )}
            {b.status === "confirmado" && (
              <button className="btn-secondary !px-3 !py-1.5 text-xs" disabled={busyId === b.id} onClick={() => setStatus(b, "faltou")}>
                Faltou
              </button>
            )}
            {isLive(b) && b.status !== "concluido" && (
              <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => setMoving(b)}>
                Remarcar
              </button>
            )}
            {(b.price > 0 || b.amountDue > 0 || b.amountPaid > 0) && b.status !== "cancelado" && (
              <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => setPayFor(b.id)}>
                Pagamento
              </button>
            )}
            <a className="btn-secondary !px-3 !py-1.5 text-xs" target="_blank" rel="noreferrer" href={whatsappLink(b.clientPhone, `Olá, ${b.clientName.split(" ")[0]}! Sobre o seu agendamento de ${b.serviceName} em ${dateBR(b.date)} às ${b.time}: `)}>
              WhatsApp
            </a>
            {(b.status === "cancelado" || b.status === "faltou" || b.status === "concluido") && (
              <button className="btn-ghost !px-3 !py-1.5 text-xs" disabled={busyId === b.id} onClick={() => setStatus(b, "confirmado")}>
                Reativar
              </button>
            )}
            {isLive(b) && b.status !== "concluido" && (
              <button className="btn-ghost !px-3 !py-1.5 text-xs text-danger" onClick={() => setToCancel(b)}>
                Cancelar
              </button>
            )}
            {can("bookings", "delete") && (
              <button className="btn-ghost !px-3 !py-1.5 text-xs text-danger" onClick={() => setToDelete(b)}>
                Excluir
              </button>
            )}
            {dueLeft > 0 && b.status !== "cancelado" && b.paymentStatus !== "nao_exigido" && <span className="self-center text-xs text-warn">Falta receber {brl(dueLeft)}</span>}
          </div>
        )}
      </li>
    );
  }

  /* ------------------------------ mês ------------------------------ */
  const [my, mm] = month.split("-").map(Number);
  const monthCells = useMemo(() => {
    const first = new Date(my, mm - 1, 1);
    const n = new Date(my, mm, 0).getDate();
    const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: n }, (_, i) => toYMD(new Date(my, mm - 1, i + 1)))];
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [my, mm]);
  const countByDay = useMemo(() => {
    const m = new Map<string, { live: number; pending: number }>();
    bookings.filter((b) => isLive(b) && match(b)).forEach((b) => {
      const c = m.get(b.date) || { live: 0, pending: 0 };
      c.live++;
      if (b.status === "pendente") c.pending++;
      m.set(b.date, c);
    });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, staffFilter, term]);

  const shiftMonth = (d: number) => {
    const n = new Date(my, mm - 1 + d, 1);
    setMonth(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Hoje" value={stats.today} tone="steel" icon="calendarCheck" hint="agendamentos ativos" onClick={() => { setDay(today); setView("dia"); }} />
        <StatCard label="Aguardando confirmação" value={stats.pending} tone={stats.pending ? "champagne" : "neutral"} icon="clock" hint={stats.pending ? "toque para ver" : "nada pendente"} onClick={() => setView("pendentes")} />
        <StatCard label="Próximos 7 dias" value={stats.week} tone="neutral" icon="calendar" />
        {can("financial", "view") || can("bookings", "edit") ? <StatCard label="Recebido no mês" value={brl(stats.received)} tone="success" icon="coins" hint="pagamentos de agendamentos" /> : <span />}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-ink-600 bg-ink-800 p-0.5" role="tablist" aria-label="Modo de visualização">
          {([
            ["dia", "Dia"],
            ["mes", "Mês"],
            ["pendentes", `Pendentes${stats.pending ? ` (${stats.pending})` : ""}`],
          ] as [View, string][]).map(([k, l]) => (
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
            <label className="ml-auto flex items-center gap-2 text-xs !mb-0 text-mist-500">
              <input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} className="!w-auto" /> Mostrar cancelados e faltas
            </label>
          </div>
          {dayList.length === 0 ? (
            <div className="card">
              <EmptyState icon="calendar" title="Nenhum agendamento neste dia" text="Quando um cliente agendar pelo link, ele aparece aqui na hora." />
            </div>
          ) : (
            <ul className="space-y-3">
              {dayList.map((b) => (
                <Card key={b.id} b={b} />
              ))}
            </ul>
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
            <ul className="space-y-3">
              {pendingList.map((b) => (
                <Card key={b.id} b={b} showDate />
              ))}
            </ul>
          )}
        </section>
      )}

      {view === "mes" && (
        <section className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <button className="btn-secondary !px-3" onClick={() => shiftMonth(-1)} aria-label="Mês anterior">
              ‹
            </button>
            <p className="font-display text-lg text-mist-100">
              {MONTHS[mm - 1]} {my}
            </p>
            <button className="btn-secondary !px-3" onClick={() => shiftMonth(1)} aria-label="Próximo mês">
              ›
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((w) => (
              <span key={w} className="py-1 text-[11px] font-bold uppercase text-mist-700">
                {w}
              </span>
            ))}
            {monthCells.map((d, i) => {
              if (!d) return <span key={i} />;
              const c = countByDay.get(d);
              return (
                <button
                  key={d}
                  onClick={() => {
                    setDay(d);
                    setView("dia");
                  }}
                  className={`min-h-[56px] rounded-xl border p-1.5 text-left transition hover:border-steel/60 ${d === today ? "border-steel/60 bg-steel/10" : "border-ink-600 bg-ink-800"}`}
                >
                  <span className="block text-xs font-semibold text-mist-300">{Number(d.slice(8))}</span>
                  {c && (
                    <span className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="rounded-full bg-steel px-1.5 text-[10px] font-bold text-on-diamond">{c.live}</span>
                      {c.pending > 0 && <span className="rounded-full bg-champagne/25 px-1.5 text-[10px] font-bold text-champagne">{c.pending}⏳</span>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ------------------------------ novo / remarcar ------------------------------ */}
      <NewBookingModal open={newOpen} onClose={() => setNewOpen(false)} services={services} staff={staff} config={config} defaultDate={view === "dia" ? day : today} onCreated={(d) => { setDay(d); setView("dia"); }} />
      <MoveModal booking={moving} onClose={() => setMoving(null)} staff={staff} config={config} services={services} />

      {/* ------------------------------ pagamento ------------------------------ */}
      <PaymentModal booking={paying} onClose={() => setPayFor(null)} userName={user?.name} onError={setError} />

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

/* ====================================================================== */

function NewBookingModal({
  open,
  onClose,
  services,
  staff,
  config,
  defaultDate,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  services: BookingService[];
  staff: BookingStaff[];
  config: BookingConfig;
  defaultDate: string;
  onCreated: (date: string) => void;
}) {
  const active = services.filter((s) => s.active);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("");
  const [price, setPrice] = useState(0);
  const [status, setStatus] = useState<BookingStatus>("confirmado");
  const [notes, setNotes] = useState("");
  const [valid, setValid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setPhone("");
    setServiceId("");
    setStaffId("");
    setDate(defaultDate);
    setTime("");
    setPrice(0);
    setStatus("confirmado");
    setNotes("");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const service = active.find((s) => s.id === serviceId) || null;
  const options = service ? staffForService(service, staff) : staff.filter((s) => s.active);
  const person = staff.find((s) => s.id === staffId) || null;

  function pickService(id: string) {
    setServiceId(id);
    const s = active.find((x) => x.id === id);
    setPrice(s?.price || 0);
    if (s) {
      const list = staffForService(s, staff);
      if (list.length === 1) setStaffId(list[0].id);
      else if (!list.some((p) => p.id === staffId)) setStaffId("");
    }
    setTime("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Informe o nome do cliente.");
    if (phone.replace(/\D/g, "").length < 10) return setError("Informe o telefone com DDD.");
    if (!service) return setError("Escolha o tipo de agendamento.");
    if (!person) return setError("Escolha quem vai atender.");
    if (!valid) return setError("Escolha um horário livre.");
    setSaving(true);
    try {
      const due = Math.min(price, amountDueFor({ ...service, price }));
      await BookingsService.createManual({
        code: makeBookingCode(),
        clientName: name.trim(),
        clientPhone: formatPhone(phone),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        serviceId: service.id,
        serviceName: service.name,
        staffId: person.id,
        staffName: person.name,
        date,
        time,
        durationMin: service.durationMin,
        bufferMin: service.bufferMin || 0,
        price,
        amountDue: due,
        paymentStatus: due > 0 ? "pendente" : "nao_exigido",
        status,
        source: "painel",
      });
      onCreated(date);
      onClose();
    } catch (err: any) {
      setError(err?.message === "SLOT_TAKEN" ? "Esse horário acabou de ser ocupado. Escolha outro." : err?.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Novo agendamento" wide>
      <form onSubmit={save} className="space-y-4">
        {active.length === 0 && <Notice tone="warn">Cadastre pelo menos um tipo de agendamento (aba “Tipos de agendamento”) para poder agendar.</Notice>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome do cliente">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
          </Field>
          <Field label="Telefone / WhatsApp">
            <input value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} inputMode="tel" placeholder="(00) 00000-0000" />
          </Field>
          <Field label="Tipo de agendamento">
            <select value={serviceId} onChange={(e) => pickService(e.target.value)}>
              <option value="">Escolha…</option>
              {active.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.durationMin} min{s.price > 0 ? ` · ${brl(s.price)}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quem atende">
            <select value={staffId} onChange={(e) => { setStaffId(e.target.value); setTime(""); }}>
              <option value="">Escolha…</option>
              {options.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dia">
            <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} />
          </Field>
          <Field label="Valor (R$)">
            <input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(Number(e.target.value) || 0)} />
          </Field>
        </div>
        <SlotPicker service={service} staff={person} config={config} date={date} time={time} onTime={setTime} onValid={(ok) => setValid(ok)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Situação">
            <select value={status} onChange={(e) => setStatus(e.target.value as BookingStatus)}>
              <option value="confirmado">Confirmado</option>
              <option value="pendente">Aguardando confirmação</option>
            </select>
          </Field>
          <Field label="Observações">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
          </Field>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn-primary" disabled={saving || active.length === 0}>
            {saving ? "Salvando…" : "Agendar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MoveModal({
  booking,
  onClose,
  staff,
  config,
  services,
}: {
  booking: Booking | null;
  onClose: () => void;
  staff: BookingStaff[];
  config: BookingConfig;
  services: BookingService[];
}) {
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [valid, setValid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setStaffId(booking.staffId);
    setDate(booking.date);
    setTime(booking.time);
    setError(null);
  }, [booking]);

  if (!booking) return null;
  const service = services.find((s) => s.id === booking.serviceId) || null;
  const options = service ? staffForService(service, staff) : staff.filter((s) => s.active);
  const person = staff.find((s) => s.id === staffId) || null;
  const unchanged = staffId === booking.staffId && date === booking.date && time === booking.time;

  async function save() {
    if (!booking || !person) return;
    setSaving(true);
    setError(null);
    try {
      await BookingsService.reschedule(booking, { staffId: person.id, staffName: person.name, date, time });
      onClose();
    } catch (err: any) {
      setError(err?.message === "SLOT_TAKEN" ? "Esse horário acabou de ser ocupado. Escolha outro." : err?.message || "Não foi possível remarcar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Remarcar agendamento">
      <p className="mb-4 text-sm text-mist-500">
        {booking.clientName} · {booking.serviceName} · hoje marcado para {dateBR(booking.date)} às {booking.time}
      </p>
      <div className="space-y-3">
        <Field label="Quem atende">
          <select value={staffId} onChange={(e) => { setStaffId(e.target.value); setTime(""); }}>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Novo dia">
          <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setTime(""); }} />
        </Field>
        <SlotPicker service={booking} staff={person} config={config} date={date} time={time} onTime={setTime} ignore={booking} onValid={(ok) => setValid(ok)} />
        {error && <Notice tone="danger">{error}</Notice>}
        <p className="text-xs text-mist-500">Avise o cliente da mudança (botão WhatsApp no cartão).</p>
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn-primary" disabled={saving || !valid || unchanged} onClick={save}>
            {saving ? "Salvando…" : "Remarcar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function PaymentModal({ booking, onClose, userName, onError }: { booking: Booking | null; onClose: () => void; userName?: string; onError: (m: string) => void }) {
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<SegmentPaymentMethod>("pix");

  useEffect(() => {
    if (!booking) return;
    const target = booking.amountDue > 0 ? booking.amountDue : booking.price;
    setAmount(Math.max(0, round2(target - (booking.amountPaid || 0))));
    setMethod("pix");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?.id]);

  if (!booking) return null;
  const b = booking;

  async function add() {
    if (amount <= 0) return;
    try {
      await BookingsService.addPayment(b, { id: newPaymentId(), date: todayYMD(), amount: round2(amount), method, registeredByName: userName });
      setAmount(0);
    } catch (e: any) {
      onError(e?.message || "Não foi possível registrar o pagamento.");
    }
  }

  return (
    <Modal open onClose={onClose} title="Pagamento do agendamento">
      <p className="text-sm text-mist-300">
        {b.clientName} · {b.serviceName}
      </p>
      <div className="my-4 grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-xl bg-ink-700 p-2">
          <p className="text-[11px] text-mist-500">Valor</p>
          <p className="font-bold text-mist-100">{brl(b.price)}</p>
        </div>
        <div className="rounded-xl bg-ink-700 p-2">
          <p className="text-[11px] text-mist-500">Exigido</p>
          <p className="font-bold text-mist-100">{brl(b.amountDue || 0)}</p>
        </div>
        <div className="rounded-xl bg-success/10 p-2">
          <p className="text-[11px] text-mist-500">Recebido</p>
          <p className="font-bold text-success">{brl(b.amountPaid || 0)}</p>
        </div>
      </div>

      {(b.payments || []).length > 0 && (
        <ul className="mb-4 divide-y divide-ink-600 rounded-xl border border-ink-600">
          {b.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="text-mist-300">
                {dateBR(p.date)} · {PAYMENT_METHOD_LABELS[p.method]}
                {p.registeredByName ? ` · ${p.registeredByName}` : ""}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-semibold text-mist-100">{brl(p.amount)}</span>
                <button className="btn-ghost !px-2 !py-0.5 text-xs text-danger" onClick={() => BookingsService.removePayment(b, p.id).catch((e) => onError(e?.message || "Erro"))}>
                  remover
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor recebido (R$)">
          <input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value) || 0)} />
        </Field>
        <Field label="Forma">
          <select value={method} onChange={(e) => setMethod(e.target.value as SegmentPaymentMethod)}>
            {SEGMENT_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {b.status === "pendente" && b.amountDue > 0 && <p className="mt-2 text-xs text-mist-500">Ao receber o valor exigido, o agendamento é confirmado automaticamente.</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>
          Fechar
        </button>
        <button className="btn-primary" disabled={amount <= 0} onClick={add}>
          Registrar pagamento
        </button>
      </div>
    </Modal>
  );
}
