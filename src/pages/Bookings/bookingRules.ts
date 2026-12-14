import type { BadgeTone } from "../../components/ui";
import { Booking, BookingStatus } from "../../types";
import { parseLocalDate, toYMD } from "../../utils/dates";

/** Cor do selo de cada status do agendamento. */
export const STATUS_TONE: Record<BookingStatus, BadgeTone> = {
  pendente: "champagne",
  confirmado: "steel",
  concluido: "success",
  faltou: "warn",
  cancelado: "danger",
};

export const PAY_TONE: Record<Booking["paymentStatus"], BadgeTone> = {
  nao_exigido: "neutral",
  pendente: "warn",
  informado: "steel",
  pago: "success",
};

export const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Soma (ou subtrai) dias de uma data YYYY-MM-DD. */
export function shiftDay(ymd: string, delta: number) {
  const d = parseLocalDate(ymd);
  d.setDate(d.getDate() + delta);
  return toYMD(d);
}

/** Agendamento que ainda ocupa o horário (nem cancelado, nem falta). */
export const isLive = (b: Booking) => b.status !== "cancelado" && b.status !== "faltou";

/** Ações possíveis num agendamento. */
export type BookingActionId = "confirmar" | "concluir" | "faltou" | "remarcar" | "pagamento" | "whatsapp" | "reativar" | "cancelar" | "excluir";

export const ACTION_LABEL: Record<BookingActionId, string> = {
  confirmar: "Confirmar",
  concluir: "Concluir",
  faltou: "Marcar falta",
  remarcar: "Remarcar",
  pagamento: "Pagamento",
  whatsapp: "WhatsApp",
  reativar: "Reativar",
  cancelar: "Cancelar",
  excluir: "Excluir",
};

/**
 * ÚNICO lugar que decide o que dá para fazer em cada agendamento.
 * - primary: o próximo passo natural (aparece como botão em destaque);
 * - menu: todo o resto (aparece no menu "⋯").
 * Para mudar uma regra (ex.: permitir remarcar concluído), mexa só aqui.
 */
export function bookingActions(b: Booking, perms: { canEdit: boolean; canDelete: boolean }) {
  const primary: BookingActionId | null = !perms.canEdit
    ? null
    : b.status === "pendente"
      ? "confirmar"
      : b.status === "confirmado"
        ? "concluir"
        : "reativar";

  const menu: BookingActionId[] = [];
  if (perms.canEdit) {
    if (b.status === "confirmado") menu.push("faltou");
    if (isLive(b) && b.status !== "concluido") menu.push("remarcar");
    if ((b.price > 0 || b.amountDue > 0 || b.amountPaid > 0) && b.status !== "cancelado") menu.push("pagamento");
    if (isLive(b) && b.status !== "concluido") menu.push("cancelar");
  }
  if (perms.canDelete) menu.push("excluir");
  return { primary, menu };
}
