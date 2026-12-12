import { Appointment } from "../types";

/** "14:30" -> 870 (minutos desde a meia-noite). */
export function timeToMin(time: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(time || "");
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 870 -> "14:30". */
export function minToTime(total: number): string {
  const t = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Horário em que a consulta termina. */
export function endTime(time: string, durationMin: number): string {
  return minToTime(timeToMin(time) + (durationMin || 0));
}

/** Consultas que não ocupam mais o horário do profissional. */
export const FREE_STATUSES = ["cancelado", "faltou"];

/**
 * Procura outra consulta do MESMO profissional que bate com o horário pedido.
 * Duas consultas se chocam quando uma começa antes de a outra terminar.
 */
export function findAppointmentConflict(
  all: Appointment[],
  req: { staffId: string; date: string; time: string; durationMin: number; ignoreId?: string }
): Appointment | null {
  const start = timeToMin(req.time);
  const end = start + Math.max(req.durationMin || 0, 1);
  return (
    all.find((a) => {
      if (a.id === req.ignoreId) return false;
      if (a.staffId !== req.staffId || a.date !== req.date) return false;
      if (FREE_STATUSES.includes(a.status)) return false;
      const aStart = timeToMin(a.time);
      const aEnd = aStart + Math.max(a.durationMin || 0, 1);
      return start < aEnd && aStart < end;
    }) || null
  );
}
