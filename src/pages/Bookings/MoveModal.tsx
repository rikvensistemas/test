import React, { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import { Field, Notice } from "../../components/ui";
import { BookingsService } from "../../services/BookingService";
import { Booking, BookingConfig, BookingService, BookingStaff } from "../../types";
import { staffForService } from "../../utils/booking";
import { dateBR } from "../../utils/dates";
import { SlotPicker } from "./SlotPicker";

import { errorMessage } from "../../utils/errors";
/** Troca dia, hora e/ou profissional de um agendamento. */
export function MoveModal({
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
    } catch (err: unknown) {
      setError(errorMessage(err) === "SLOT_TAKEN" ? "Esse horário acabou de ser ocupado. Escolha outro." : errorMessage(err) || "Não foi possível remarcar.");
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
