import React, { useEffect, useMemo, useState } from "react";
import { BookingsService } from "../../services/BookingService";
import { Booking, BookingConfig, BookingService, BookingStaff } from "../../types";
import { availableStarts, cellsFor } from "../../utils/booking";

/**
 * Escolha de dia/horário dentro do painel (novo agendamento e remarcação).
 * Aqui o dono manda: os limites de antecedência e os dias fechados da página
 * pública não valem, e dá para digitar um horário fora da escala — o único
 * bloqueio é um horário que já está ocupado por outro agendamento.
 */
export function SlotPicker({
  service,
  staff,
  config,
  date,
  time,
  onTime,
  ignore,
  onValid,
}: {
  service: Pick<BookingService, "durationMin" | "bufferMin"> | null;
  staff: BookingStaff | null;
  config: BookingConfig;
  date: string;
  time: string;
  onTime: (t: string) => void;
  /** Ao remarcar, o horário atual do próprio agendamento não conta como ocupado. */
  ignore?: Booking | null;
  onValid?: (ok: boolean, message: string | null) => void;
}) {
  const [busy, setBusy] = useState<Record<string, Set<string>> | null>(null);

  useEffect(() => {
    if (!date) return;
    let alive = true;
    setBusy(null);
    BookingsService.busyCells(date)
      .then((b) => alive && setBusy(b))
      .catch(() => alive && setBusy({}));
    return () => {
      alive = false;
    };
  }, [date]);

  const staffBusy = useMemo(() => {
    const set = new Set(staff ? busy?.[staff.id] || [] : []);
    if (ignore && staff && ignore.staffId === staff.id && ignore.date === date) {
      cellsFor(ignore.time, ignore.durationMin, ignore.bufferMin || 0).forEach((c) => set.delete(c));
    }
    return set;
  }, [busy, staff, ignore, date]);

  const dur = service?.durationMin || 30;
  const buf = service?.bufferMin || 0;

  const free = useMemo(() => {
    if (!staff || !date || !busy) return [];
    const ownerConfig: BookingConfig = { ...config, minAdvanceHours: 0, maxDaysAhead: 3650, closedDates: [] };
    return availableStarts({
      date,
      staff,
      service: { durationMin: dur, bufferMin: buf } as BookingService,
      busy: staffBusy,
      config: ownerConfig,
      now: new Date(new Date().setHours(0, 0, 0, 0)),
    });
  }, [staff, date, busy, staffBusy, config, dur, buf]);

  const conflict = useMemo(() => {
    if (!staff || !date || !time || !busy) return false;
    return cellsFor(time, dur, buf).some((c) => staffBusy.has(c));
  }, [staff, date, time, busy, staffBusy, dur, buf]);

  useEffect(() => {
    onValid?.(Boolean(time) && !conflict && busy !== null, conflict ? "Esse horário já está ocupado por outro agendamento." : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time, conflict, busy]);

  if (!staff) return <p className="text-xs text-mist-500">Escolha quem vai atender para ver os horários livres.</p>;
  if (!date) return <p className="text-xs text-mist-500">Escolha o dia.</p>;

  return (
    <div className="space-y-2">
      <label>Horário</label>
      {!busy ? (
        <p className="text-xs text-mist-500">Buscando horários livres…</p>
      ) : free.length === 0 ? (
        <p className="text-xs text-warn">Sem horários livres na escala de {staff.name} nesse dia. Você ainda pode digitar um horário abaixo.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {free.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTime(t)}
              aria-pressed={time === t}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${time === t ? "border-steel bg-steel text-on-diamond" : "border-ink-600 bg-ink-700 text-mist-100 hover:border-steel/60"}`}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="text-xs text-mist-500">Outro horário:</span>
        <input type="time" step={900} value={time} onChange={(e) => onTime(e.target.value)} className="!w-32" aria-label="Horário manual" />
      </div>
      {conflict && <p className="text-xs text-danger">Esse horário já está ocupado por outro agendamento.</p>}
    </div>
  );
}
