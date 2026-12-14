import React, { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import { Field, Notice } from "../../components/ui";
import { BookingsService } from "../../services/BookingService";
import { BookingConfig, BookingService, BookingStaff, BookingStatus } from "../../types";
import { amountDueFor, formatPhone, makeBookingCode, staffForService } from "../../utils/booking";
import { brl } from "../../utils/segmentPayments";
import { SlotPicker } from "./SlotPicker";

import { errorMessage } from "../../utils/errors";
/** Cria um agendamento pelo painel (balcão / telefone). */
export function NewBookingModal({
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
    } catch (err: unknown) {
      setError(errorMessage(err) === "SLOT_TAKEN" ? "Esse horário acabou de ser ocupado. Escolha outro." : errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Novo agendamento" wide>
      <form onSubmit={save} className="space-y-4">
        {active.length === 0 && <Notice tone="warn">Cadastre pelo menos um tipo de agendamento (Configurar → Tipos de agendamento) para poder agendar.</Notice>}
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
