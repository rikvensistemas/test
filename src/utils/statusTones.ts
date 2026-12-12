import type { BadgeTone } from "../components/ui";
import { AppointmentStatus, ServiceOrderStatus } from "../types";

export const APPOINTMENT_TONE: Record<AppointmentStatus, BadgeTone> = {
  agendado: "neutral",
  confirmado: "steel",
  em_atendimento: "champagne",
  concluido: "success",
  faltou: "warn",
  cancelado: "danger",
};

export const SERVICE_ORDER_TONE: Record<ServiceOrderStatus, BadgeTone> = {
  orcamento: "neutral",
  aprovado: "steel",
  em_execucao: "champagne",
  aguardando_peca: "warn",
  pronto: "success",
  entregue: "success",
  cancelado: "danger",
};
