import React, { useEffect, useMemo, useState } from "react";
import { NfseBox } from "../Central/NfseBox";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, Pill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { AppointmentService } from "../../services/AppointmentService";
import { CatalogItemService } from "../../services/CatalogItemService";
import { PatientService } from "../../services/PatientService";
import { StaffService } from "../../services/StaffService";
import {
  Appointment,
  AppointmentStatus,
  APPOINTMENT_STATUS_LABELS,
  CatalogItem,
  Patient,
  PAYMENT_METHOD_LABELS,
  SegmentPaymentMethod,
  StaffMember,
} from "../../types";
import { dateBR, parseLocalDate, todayYMD, toYMD } from "../../utils/dates";
import { endTime, findAppointmentConflict } from "../../utils/scheduling";
import { brl, newPaymentId, round2, SEGMENT_PAYMENT_METHODS } from "../../utils/segmentPayments";
import { APPOINTMENT_TONE } from "../../utils/statusTones";

import { errorMessage } from "../../utils/errors";
type Form = {
  patientId: string;
  staffId: string;
  serviceId: string;
  serviceName: string;
  date: string;
  time: string;
  durationMin: number;
  status: AppointmentStatus;
  price: number;
  discount: number;
  notes: string;
};

const emptyForm = (date: string): Form => ({
  patientId: "",
  staffId: "",
  serviceId: "",
  serviceName: "",
  date,
  time: "09:00",
  durationMin: 30,
  status: "agendado",
  price: 0,
  discount: 0,
  notes: "",
});

function netValue(a: Pick<Appointment, "price" | "discount">) {
  return Math.max(0, round2((a.price || 0) - (a.discount || 0)));
}

function shiftDay(ymd: string, delta: number) {
  const d = parseLocalDate(ymd);
  d.setDate(d.getDate() + delta);
  return toYMD(d);
}

export default function AppointmentsPage() {
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const [params, setParams] = useSearchParams();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [services, setServices] = useState<CatalogItem[]>([]);

  const [day, setDay] = useState(todayYMD());
  const [staffFilter, setStaffFilter] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [form, setForm] = useState<Form>(emptyForm(todayYMD()));
  const [patientTerm, setPatientTerm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [payFor, setPayFor] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<SegmentPaymentMethod>("pix");
  const [toDelete, setToDelete] = useState<Appointment | null>(null);

  useEffect(() => AppointmentService.subscribeAll(setAppointments), []);
  useEffect(() => PatientService.subscribeAll(setPatients), []);
  useEffect(() => StaffService.subscribeAll(setStaff), []);
  useEffect(() => CatalogItemService.subscribeAll(setServices), []);

  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);
  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);
  const staffColor = (id: string) => staff.find((s) => s.id === id)?.color || "#4a515d";

  // Atalhos vindos de outras telas (?novo=1&paciente=ID&data=...).
  useEffect(() => {
    const date = params.get("data");
    if (date) setDay(date);
    if (params.get("novo") === "1" && can("appointments", "create")) {
      openCreate(date || day, params.get("paciente") || "");
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const dayList = useMemo(
    () =>
      appointments
        .filter((a) => a.date === day && (!staffFilter || a.staffId === staffFilter))
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, day, staffFilter]
  );

  const summary = useMemo(() => {
    const live = dayList.filter((a) => a.status !== "cancelado" && a.status !== "faltou");
    return {
      total: live.length,
      done: dayList.filter((a) => a.status === "concluido").length,
      expected: live.reduce((s, a) => s + netValue(a), 0),
    };
  }, [dayList]);

  const payingAppt = appointments.find((a) => a.id === payFor) || null;

  /* ------------------------------ formulário ------------------------------ */

  function openCreate(date = day, patientId = "") {
    setEditing(null);
    setForm({ ...emptyForm(date), patientId, staffId: activeStaff.length === 1 ? activeStaff[0].id : "" });
    setPatientTerm("");
    setError(null);
    setFormOpen(true);
  }

  function openEdit(a: Appointment) {
    setEditing(a);
    setForm({
      patientId: a.patientId,
      staffId: a.staffId,
      serviceId: a.serviceId || "",
      serviceName: a.serviceName,
      date: a.date,
      time: a.time,
      durationMin: a.durationMin,
      status: a.status,
      price: a.price,
      discount: a.discount || 0,
      notes: a.notes || "",
    });
    setPatientTerm("");
    setError(null);
    setFormOpen(true);
  }

  function pickService(id: string) {
    const svc = services.find((s) => s.id === id);
    if (!svc) return setForm({ ...form, serviceId: "" });
    setForm({ ...form, serviceId: svc.id, serviceName: svc.name, price: svc.price, durationMin: svc.durationMin });
  }

  const conflict = useMemo(() => {
    if (!form.staffId || !form.date || !form.time) return null;
    return findAppointmentConflict(appointments, {
      staffId: form.staffId,
      date: form.date,
      time: form.time,
      durationMin: form.durationMin,
      ignoreId: editing?.id,
    });
  }, [appointments, form.staffId, form.date, form.time, form.durationMin, editing]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const patient = patients.find((p) => p.id === form.patientId);
    const person = staff.find((s) => s.id === form.staffId);
    if (!patient) return setError("Escolha o paciente.");
    if (!person) return setError("Escolha o profissional.");
    if (!form.serviceName.trim()) return setError("Informe o procedimento.");
    if (form.durationMin < 5) return setError("A duração precisa ser de pelo menos 5 minutos.");
    if (form.discount > form.price) return setError("O desconto não pode ser maior que o valor.");
    if (conflict) {
      return setError(
        `${person.name} já tem ${conflict.patientName} às ${conflict.time} (até ${endTime(conflict.time, conflict.durationMin)}). Escolha outro horário.`
      );
    }

    setSaving(true);
    try {
      const data = {
        patientId: patient.id,
        patientName: patient.fullName,
        patientPhone: patient.phone,
        staffId: person.id,
        staffName: person.name,
        serviceId: form.serviceId || undefined,
        serviceName: form.serviceName.trim(),
        date: form.date,
        time: form.time,
        durationMin: form.durationMin,
        status: form.status,
        price: form.price,
        discount: form.discount,
        notes: form.notes,
      };
      if (editing) {
        await AppointmentService.update(editing.id, data);
      } else {
        await AppointmentService.create({ ...data, payments: [], amountPaid: 0 });
      }
      setDay(form.date);
      setFormOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar a consulta.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!toDelete) return;
    await AppointmentService.remove(toDelete.id);
    setToDelete(null);
  }

  /* ------------------------------ pagamentos ------------------------------ */

  function openPay(a: Appointment) {
    setPayFor(a.id);
    setPayAmount(Math.max(0, round2(netValue(a) - (a.amountPaid || 0))));
    setPayMethod("pix");
  }

  async function addPayment() {
    if (!payingAppt || payAmount <= 0) return;
    await AppointmentService.addPayment(payingAppt, {
      id: newPaymentId(),
      date: todayYMD(),
      amount: round2(payAmount),
      method: payMethod,
      registeredByName: user?.name,
    });
    const rest = Math.max(0, round2(netValue(payingAppt) - (payingAppt.amountPaid || 0) - payAmount));
    setPayAmount(rest);
  }

  /* -------------------------------- tela -------------------------------- */

  const patientMatches = useMemo(() => PatientService.search(patients, patientTerm).slice(0, 50), [patients, patientTerm]);
  const isToday = day === todayYMD();

  return (
    <div className="space-y-5">
      <PageHeader title="Agenda de consultas" subtitle="Horários por profissional, sem choque de agenda." icon="calendar">
        {can("appointments", "create") && (
          <button className="btn-primary" onClick={() => openCreate()}>
            <span aria-hidden="true">+</span> Nova consulta
          </button>
        )}
      </PageHeader>

      {/* Navegação do dia */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="seg">
          <button className="seg-item" onClick={() => setDay(shiftDay(day, -1))} aria-label="Dia anterior">
            ‹
          </button>
          <button className={`seg-item ${isToday ? "seg-item-active" : ""}`} onClick={() => setDay(todayYMD())}>
            Hoje
          </button>
          <button className="seg-item" onClick={() => setDay(shiftDay(day, 1))} aria-label="Próximo dia">
            ›
          </button>
        </div>
        <div>
          <label htmlFor="agenda-dia">Dia</label>
          <input id="agenda-dia" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </div>
        <div className="min-w-[180px]">
          <label htmlFor="agenda-prof">Profissional</label>
          <select id="agenda-prof" value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)}>
            <option value="">Todos</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <p className="ml-auto text-sm text-mist-500 first-letter:uppercase">
          {parseLocalDate(day).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })} · {summary.total} consulta(s)
          {summary.expected > 0 && <> · previsto {brl(summary.expected)}</>}
        </p>
      </div>

      {/* Lista do dia */}
      {dayList.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="calendar"
            title="Nenhuma consulta neste dia"
            text={staffFilter ? "Nenhuma consulta para este profissional." : "Agende a primeira consulta do dia."}
            action={can("appointments", "create") ? <button className="btn-primary" onClick={() => openCreate()}>Agendar consulta</button> : undefined}
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {dayList.map((a) => {
            const net = netValue(a);
            const open = round2(net - (a.amountPaid || 0));
            return (
              <li key={a.id} className="card flex flex-wrap items-stretch gap-x-5 gap-y-3 p-4" style={{ borderLeft: `4px solid ${staffColor(a.staffId)}` }}>
                <div className="w-20 shrink-0">
                  <p className="font-display text-xl text-mist-100">{a.time}</p>
                  <p className="text-xs text-mist-500">até {endTime(a.time, a.durationMin)}</p>
                </div>

                <div className="min-w-0 flex-1 basis-56">
                  <button className="text-left font-semibold text-mist-100 hover:text-steel" onClick={() => navigate(`/pacientes?paciente=${a.patientId}`)}>
                    {a.patientName}
                  </button>
                  <p className="text-sm text-mist-300">{a.serviceName}</p>
                  <p className="text-xs text-mist-500">
                    {a.staffName}
                    {a.patientPhone ? ` · ${a.patientPhone}` : ""}
                  </p>
                  {a.notes && <p className="mt-1 text-xs italic text-mist-500">“{a.notes}”</p>}
                </div>

                <div className="flex flex-col items-start gap-1.5">
                  <Pill tone={APPOINTMENT_TONE[a.status]}>{APPOINTMENT_STATUS_LABELS[a.status]}</Pill>
                  <p className="text-sm font-semibold text-mist-100">{brl(net)}</p>
                  {net > 0 && (open <= 0 ? <Pill tone="success">Pago</Pill> : <span className="text-xs text-warn">falta {brl(open)}</span>)}
                </div>

                <div className="flex flex-wrap items-center gap-2 self-center">
                  {can("appointments", "edit") && (
                    <select
                      aria-label="Mudar situação"
                      className="!w-auto !py-1.5 text-xs"
                      value={a.status}
                      onChange={(e) => AppointmentService.setStatus(a.id, e.target.value as AppointmentStatus)}
                    >
                      {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  )}
                  {can("appointments", "edit") && net > 0 && (
                    <button className="btn-secondary !px-2.5 !py-1.5 text-xs" onClick={() => openPay(a)}>
                      Pagamento
                    </button>
                  )}
                  {can("appointments", "edit") && (
                    <button className="btn-ghost !px-2.5 !py-1.5 text-xs" onClick={() => openEdit(a)}>
                      Editar
                    </button>
                  )}
                  {can("appointments", "delete") && (
                    <button className="btn-ghost !px-2.5 !py-1.5 text-xs text-danger" onClick={() => setToDelete(a)}>
                      Excluir
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Formulário */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Editar consulta" : "Nova consulta"} wide>
        <form onSubmit={save} className="space-y-5">
          {editing && <NfseBox orderId={editing.id} name={editing.patientName} description={editing.serviceName} value={editing.price - (editing.discount || 0)} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="ap-patient-search">Paciente *</label>
              <div className="grid gap-2 sm:grid-cols-2">
                <input id="ap-patient-search" value={patientTerm} onChange={(e) => setPatientTerm(e.target.value)} placeholder="Digite para filtrar..." autoComplete="off" />
                <select required value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} aria-label="Paciente">
                  <option value="">Selecione...</option>
                  {form.patientId && !patientMatches.some((p) => p.id === form.patientId) && (
                    <option value={form.patientId}>{patients.find((p) => p.id === form.patientId)?.fullName || "Paciente"}</option>
                  )}
                  {patientMatches.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
              </div>
              {patients.length === 0 && (
                <p className="mt-1 text-xs text-warn">
                  Nenhum paciente cadastrado ainda.{" "}
                  <button type="button" className="font-semibold underline" onClick={() => navigate("/pacientes?novo=1")}>
                    Cadastrar agora
                  </button>
                </p>
              )}
            </div>

            <Field label="Profissional *">
              <select required value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })}>
                <option value="">Selecione...</option>
                {staff
                  .filter((s) => s.active || s.id === form.staffId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.role ? ` — ${s.role}` : ""}
                    </option>
                  ))}
              </select>
              {activeStaff.length === 0 && <p className="mt-1 text-xs text-warn">Cadastre um profissional em “Profissionais”.</p>}
            </Field>

            <Field label="Procedimento">
              <select value={form.serviceId} onChange={(e) => pickService(e.target.value)}>
                <option value="">Outro (digitar abaixo)</option>
                {activeServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {brl(s.price)}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Nome do procedimento *" className="sm:col-span-2">
              <input required value={form.serviceName} onChange={(e) => setForm({ ...form, serviceName: e.target.value })} placeholder="Ex.: Consulta de rotina" />
            </Field>

            <Field label="Data *">
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Horário *">
                <input type="time" required value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </Field>
              <Field label="Duração (min)">
                <input type="number" min="5" step="5" value={form.durationMin || ""} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })} />
              </Field>
            </div>

            <Field label="Valor (R$)">
              <input type="number" step="0.01" min="0" value={form.price || ""} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} placeholder="0" />
            </Field>
            <Field label="Desconto (R$)">
              <input type="number" step="0.01" min="0" value={form.discount || ""} onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })} placeholder="0" />
            </Field>

            <Field label="Situação">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AppointmentStatus })}>
                {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Observações">
              <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>

          {conflict && (
            <Notice tone="warn">
              Choque de horário: {conflict.patientName} já está marcado(a) com este profissional das {conflict.time} às {endTime(conflict.time, conflict.durationMin)}.
            </Notice>
          )}
          {error && <Notice>{error}</Notice>}

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" disabled={saving}>
              {saving ? "Salvando..." : editing ? "Salvar alterações" : "Agendar"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Pagamentos */}
      <Modal open={Boolean(payingAppt)} onClose={() => setPayFor(null)} title="Pagamento da consulta">
        {payingAppt && (
          <div className="space-y-4">
            <div className="rounded-xl border border-ink-600 bg-ink-700/40 p-3 text-sm">
              <p className="font-semibold text-mist-100">{payingAppt.patientName}</p>
              <p className="text-mist-500">
                {payingAppt.serviceName} · {dateBR(payingAppt.date)}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-[11px] uppercase text-mist-500">Total</p>
                  <p className="font-semibold">{brl(netValue(payingAppt))}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase text-mist-500">Pago</p>
                  <p className="font-semibold text-success">{brl(payingAppt.amountPaid || 0)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase text-mist-500">Falta</p>
                  <p className="font-semibold text-warn">{brl(Math.max(0, netValue(payingAppt) - (payingAppt.amountPaid || 0)))}</p>
                </div>
              </div>
            </div>

            {(payingAppt.payments || []).length > 0 && (
              <ul className="divide-y divide-ink-600 rounded-xl border border-ink-600 text-sm">
                {payingAppt.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      {dateBR(p.date)} · {PAYMENT_METHOD_LABELS[p.method]}
                    </span>
                    <span className="flex items-center gap-3">
                      <b>{brl(p.amount)}</b>
                      {can("appointments", "delete") && (
                        <button className="text-xs text-danger hover:underline" onClick={() => AppointmentService.removePayment(payingAppt, p.id)}>
                          remover
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Valor recebido (R$)">
                <input type="number" step="0.01" min="0" value={payAmount || ""} onChange={(e) => setPayAmount(Number(e.target.value))} />
              </Field>
              <Field label="Forma">
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as SegmentPaymentMethod)}>
                  {SEGMENT_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setPayFor(null)}>
                Fechar
              </button>
              <button className="btn-primary" disabled={payAmount <= 0} onClick={addPayment}>
                Registrar pagamento
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Excluir consulta"
        message={`Excluir a consulta de ${toDelete?.patientName}? Para manter o histórico, prefira marcá-la como “Cancelada”.`}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
        danger
      />
    </div>
  );
}
