import { BookingConfig, BookingService, BookingStaff, TimeRange } from "../types";
import { parseLocalDate, toYMD } from "./dates";
import { minToTime, timeToMin } from "./scheduling";

/**
 * AGENDAMENTOS COM CLIENTES — regras de horário
 * ----------------------------------------------------------------------------
 * O dia é dividido em blocos fixos de 15 minutos ("células"). Cada agendamento
 * ocupa as células que cobrem a duração do serviço (+ intervalo depois dele),
 * e cada célula vira UM documento em bookingSlots, cujo id é único por
 * pessoa+dia+horário. Como o Firestore não deixa criar dois documentos com o
 * mesmo id, dois clientes nunca conseguem pegar o mesmo horário — mesmo que
 * cliquem no mesmo segundo, sem servidor próprio.
 */

export const GRID_MIN = 15;
/** Um agendamento (duração + intervalo) pode ocupar no máximo 4 horas. */
export const MAX_CELLS = 16;
export const MAX_BOOKING_MIN = GRID_MIN * MAX_CELLS;

export const WEEKDAYS = [
  { key: "1", label: "Segunda-feira", short: "Seg" },
  { key: "2", label: "Terça-feira", short: "Ter" },
  { key: "3", label: "Quarta-feira", short: "Qua" },
  { key: "4", label: "Quinta-feira", short: "Qui" },
  { key: "5", label: "Sexta-feira", short: "Sex" },
  { key: "6", label: "Sábado", short: "Sáb" },
  { key: "0", label: "Domingo", short: "Dom" },
];

/** 540 -> "0900" */
export function cellKey(min: number): string {
  return minToTime(min).replace(":", "");
}

/** Todas as células ocupadas por um agendamento que começa em `time`. */
export function cellsFor(time: string, durationMin: number, bufferMin = 0): string[] {
  const start = timeToMin(time);
  const count = Math.max(1, Math.ceil((Math.max(durationMin, 1) + Math.max(bufferMin, 0)) / GRID_MIN));
  return Array.from({ length: count }, (_, i) => cellKey(start + i * GRID_MIN));
}

export function slotDocId(staffId: string, date: string, cell: string): string {
  return `${staffId}_${date}_${cell}`;
}

export function defaultWeekly(): Record<string, TimeRange[]> {
  const day = [{ start: "09:00", end: "18:00" }];
  return { "0": [], "1": day, "2": day, "3": day, "4": day, "5": day, "6": [{ start: "09:00", end: "13:00" }] };
}

export function defaultBookingConfig(panelName = ""): BookingConfig {
  return {
    enabled: false,
    title: panelName || "Agende seu horário",
    subtitle: "Escolha o serviço, o dia e o horário que ficam melhores para você.",
    description: "",
    buttonLabel: "Agendar horário",
    accent: "#2f6fa3",
    theme: "auto",
    minAdvanceHours: 2,
    maxDaysAhead: 60,
    slotStepMin: 30,
    autoConfirm: true,
    askEmail: false,
    askNotes: true,
    showPrices: true,
    showStaffPhotos: true,
    allowAnyStaff: true,
    closedDates: [],
    pix: { enabled: false, keyType: "aleatoria", key: "", beneficiary: "", city: "" },
  };
}

/** Garante que uma configuração antiga/incompleta tenha todos os campos. */
export function mergeBookingConfig(raw: Partial<BookingConfig> | null | undefined, panelName = ""): BookingConfig {
  const base = defaultBookingConfig(panelName);
  const r = raw || {};
  return { ...base, ...r, closedDates: r.closedDates || [], pix: { ...base.pix, ...(r.pix || {}) } };
}

/** Valor que o cliente precisa pagar na hora de agendar. */
export function amountDueFor(service: Pick<BookingService, "paymentMode" | "price" | "depositType" | "depositValue">): number {
  const price = Math.max(0, service.price || 0);
  if (service.paymentMode === "full") return round2(price);
  if (service.paymentMode === "deposit") {
    const v = service.depositType === "percent" ? (price * Math.min(100, Math.max(0, service.depositValue || 0))) / 100 : service.depositValue || 0;
    return round2(Math.min(price, Math.max(0, v)));
  }
  return 0;
}

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Quem pode fazer o serviço (equipe ativa; se o serviço não escolheu ninguém, todos). */
export function staffForService(service: BookingService, staff: BookingStaff[]): BookingStaff[] {
  const active = staff.filter((s) => s.active);
  if (!service.staffIds || service.staffIds.length === 0) return active;
  return active.filter((s) => service.staffIds.includes(s.id));
}

/** O dia está dentro do período que o dono permite e não é um dia fechado? */
export function dayAllowed(date: string, config: BookingConfig, now = new Date()): boolean {
  if (config.closedDates?.includes(date)) return false;
  const day = parseLocalDate(date);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  return diff >= 0 && diff <= (config.maxDaysAhead || 60);
}

/** A pessoa trabalha nesse dia da semana (e não está de folga o dia todo)? */
export function staffWorksOn(staff: BookingStaff, date: string): boolean {
  if (!staff.active) return false;
  const ranges = staff.weekly?.[String(parseLocalDate(date).getDay())] || [];
  if (ranges.length === 0) return false;
  return !(staff.timeOff || []).some((o) => o.date === date && o.allDay);
}

/**
 * Horários de início livres de uma pessoa num dia, para um serviço.
 * `busy` = células já ocupadas dessa pessoa naquele dia (vindas de bookingSlots).
 */
export function availableStarts(o: {
  date: string;
  staff: BookingStaff;
  service: BookingService;
  busy: Set<string>;
  config: BookingConfig;
  now?: Date;
}): string[] {
  const { date, staff, service, busy, config } = o;
  const now = o.now || new Date();
  if (!dayAllowed(date, config, now) || !staffWorksOn(staff, date)) return [];

  const day = parseLocalDate(date);
  const ranges = staff.weekly[String(day.getDay())] || [];
  const blocked: [number, number][] = (staff.breaks || []).map((b) => [timeToMin(b.start), timeToMin(b.end)]);
  (staff.timeOff || []).forEach((off) => {
    if (off.date === date && !off.allDay) blocked.push([timeToMin(off.start || "00:00"), timeToMin(off.end || "23:59")]);
  });

  const step = Math.max(GRID_MIN, Math.ceil((config.slotStepMin || 30) / GRID_MIN) * GRID_MIN);
  const dur = Math.max(service.durationMin || 0, 5);
  const needCells = Math.ceil((dur + Math.max(service.bufferMin || 0, 0)) / GRID_MIN);
  const earliest = now.getTime() + Math.max(config.minAdvanceHours || 0, 0) * 3600000;

  const out = new Set<string>();
  for (const r of ranges) {
    const rs = timeToMin(r.start);
    const re = timeToMin(r.end);
    for (let t = Math.ceil(rs / step) * step; t + dur <= re; t += step) {
      if (t + needCells * GRID_MIN > 1440) continue;
      if (new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, t).getTime() < earliest) continue;
      if (blocked.some(([a, b]) => t < b && a < t + dur)) continue;
      let free = true;
      for (let c = 0; c < needCells; c++) {
        if (busy.has(cellKey(t + c * GRID_MIN))) {
          free = false;
          break;
        }
      }
      if (free) out.add(minToTime(t));
    }
  }
  return [...out].sort();
}

/* ------------------------------ contato / link ------------------------------ */

export function onlyDigits(v: string): string {
  return (v || "").replace(/\D/g, "");
}

/** Link do WhatsApp (assume Brasil quando o número vem sem código do país). */
export function whatsappLink(phone: string, text = ""): string {
  let d = onlyDigits(phone);
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function formatPhone(v: string): string {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Link público da página de agendamento deste painel. */
export function bookingPublicUrl(tenantId: string): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/agendar/${tenantId}`;
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeBookingCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

/** "2026-12-20" + "14:30" -> "20261220T143000" (formato dos calendários). */
function calStamp(date: string, time: string, addMin = 0): string {
  const d = parseLocalDate(date);
  d.setHours(0, timeToMin(time) + addMin, 0, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${toYMD(d).replace(/-/g, "")}T${p(d.getHours())}${p(d.getMinutes())}00`;
}

export function googleCalendarUrl(o: { title: string; date: string; time: string; durationMin: number; details?: string; location?: string }): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: o.title,
    dates: `${calStamp(o.date, o.time)}/${calStamp(o.date, o.time, o.durationMin)}`,
    details: o.details || "",
    location: o.location || "",
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/* ----------------------------------- Pix ----------------------------------- */

function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, "0") + value;
}

function crc16(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function plain(text: string, max: number): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .trim()
    .slice(0, max);
}

/** A chave no formato que o Pix exige dentro do código. */
export function normalizePixKey(type: string, key: string): string {
  const k = (key || "").trim();
  if (type === "cpf" || type === "cnpj") return onlyDigits(k);
  if (type === "telefone") {
    const d = onlyDigits(k);
    return k.startsWith("+") ? `+${d}` : `+${d.startsWith("55") && d.length > 11 ? d : `55${d}`}`;
  }
  if (type === "email") return k.toLowerCase();
  return k;
}

/** Pix "copia e cola" (BR Code estático) com valor e identificador. */
export function buildPixPayload(o: { keyType: string; key: string; beneficiary: string; city: string; amount: number; txid?: string }): string {
  const gui = tlv("00", "br.gov.bcb.pix") + tlv("01", normalizePixKey(o.keyType, o.key));
  const txid = (o.txid || "***").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const body =
    tlv("00", "01") +
    tlv("01", "11") +
    tlv("26", gui) +
    tlv("52", "0000") +
    tlv("53", "986") +
    (o.amount > 0 ? tlv("54", o.amount.toFixed(2)) : "") +
    tlv("58", "BR") +
    tlv("59", plain(o.beneficiary, 25) || "RECEBEDOR") +
    tlv("60", plain(o.city, 15) || "BRASIL") +
    tlv("62", tlv("05", txid)) +
    "6304";
  return body + crc16(body);
}
