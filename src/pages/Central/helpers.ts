import { SUBSCRIPTION_GRACE_DAYS } from "../../firebase/tenant";
import type { PanelRow } from "../../services/CentralService";
import { getSegment } from "../../utils/segments";
import { DAY_MS, daysLeft, describeDays, whatsappNumber } from "../../utils/trial";

/** Quantos dias antes do vencimento um painel passa a aparecer como "vencendo". */
export const SOON_DAYS = 7;

export type Bucket = "suspenso" | "assinante" | "teste" | "vencendo" | "vencido";

export interface Situation {
  bucket: Bucket;
  label: string;
  /** Classes de cor da etiqueta. */
  cls: string;
  /** A data que manda (fim do teste ou validade da assinatura). */
  date: Date | null;
  /** Dias até essa data (negativo = já passou). */
  left: number | null;
  /** O que a data significa. */
  kind: "teste" | "assinatura" | "nenhum";
}

const C = {
  ok: "bg-success/15 text-success",
  soon: "bg-warn/15 text-warn",
  bad: "bg-danger/15 text-danger",
  info: "bg-steel/15 text-steel",
  off: "bg-ink-600 text-mist-500",
};

/** Situação de um painel, numa só conta, usada na lista, nos filtros e nos números do topo. */
export function situationOf(p: PanelRow, now = Date.now()): Situation {
  if (p.suspended) return { bucket: "suspenso", label: "Desativado", cls: C.bad, date: null, left: null, kind: "nenhum" };

  if (p.plan === "active") {
    if (!p.paidUntil) return { bucket: "assinante", label: "Assinante", cls: C.ok, date: null, left: null, kind: "nenhum" };
    const left = daysLeft(p.paidUntil, now);
    const ended = p.paidUntil.getTime() <= now;
    const blocked = p.paidUntil.getTime() + SUBSCRIPTION_GRACE_DAYS * DAY_MS <= now;
    if (blocked) return { bucket: "vencido", label: "Assinatura vencida", cls: C.bad, date: p.paidUntil, left, kind: "assinatura" };
    if (ended) return { bucket: "vencendo", label: "Em carência", cls: C.soon, date: p.paidUntil, left, kind: "assinatura" };
    if (left !== null && left <= SOON_DAYS) return { bucket: "vencendo", label: `Assinante · vence ${describeDays(left)}`, cls: C.soon, date: p.paidUntil, left, kind: "assinatura" };
    return { bucket: "assinante", label: "Assinante", cls: C.ok, date: p.paidUntil, left, kind: "assinatura" };
  }

  if (!p.trialEndsAt) return { bucket: "teste", label: "Teste", cls: C.info, date: null, left: null, kind: "nenhum" };
  const left = daysLeft(p.trialEndsAt, now);
  if (p.trialEndsAt.getTime() <= now) return { bucket: "vencido", label: "Teste vencido", cls: C.soon, date: p.trialEndsAt, left, kind: "teste" };
  if (left !== null && left <= SOON_DAYS) return { bucket: "vencendo", label: `Teste · ${left}d`, cls: C.soon, date: p.trialEndsAt, left, kind: "teste" };
  return { bucket: "teste", label: `Teste · ${left}d`, cls: C.info, date: p.trialEndsAt, left, kind: "teste" };
}

export type MessageKind = "boasvindas" | "lembrete_teste" | "teste_vencido" | "lembrete_assinatura" | "assinatura_vencida";

export const MESSAGE_LABELS: Record<MessageKind, string> = {
  boasvindas: "Boas-vindas",
  lembrete_teste: "Lembrete: teste acabando",
  teste_vencido: "Teste vencido",
  lembrete_assinatura: "Lembrete: assinatura vencendo",
  assinatura_vencida: "Assinatura vencida",
};

/** Qual mensagem faz mais sentido agora para este painel. */
export function suggestedMessage(p: PanelRow, now = Date.now()): MessageKind {
  const s = situationOf(p, now);
  if (s.kind === "assinatura") return s.bucket === "vencido" || (s.left !== null && s.left < 0) ? "assinatura_vencida" : "lembrete_assinatura";
  if (s.kind === "teste") return s.bucket === "vencido" ? "teste_vencido" : "lembrete_teste";
  return "boasvindas";
}

const fmtDate = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR") : "—");

/** Texto pronto para mandar ao cliente. O dono da plataforma pode editar antes de enviar. */
export function buildMessage(kind: MessageKind, p: PanelRow, loginUrl: string, now = Date.now()): string {
  const first = (p.meta.contactName || "").trim().split(/\s+/)[0];
  const hi = first ? `Olá, ${first}!` : "Olá!";
  const s = situationOf(p, now);
  switch (kind) {
    case "boasvindas":
      return `${hi} Seu painel ${p.panelName} da RIKVEN já está pronto.\n\nAcesso: ${loginUrl}\nCódigo da empresa: ${p.id}\n\nQualquer dúvida é só me chamar por aqui.`;
    case "lembrete_teste":
      return `${hi} Passando para avisar que o teste grátis do painel ${p.panelName} termina ${describeDays(s.left)} (${fmtDate(p.trialEndsAt)}). Se estiver gostando, posso ativar a assinatura para você não perder o acesso. Seus dados ficam todos guardados.`;
    case "teste_vencido":
      return `${hi} O teste grátis do painel ${p.panelName} terminou em ${fmtDate(p.trialEndsAt)}. Seus dados continuam guardados e eu posso reativar o acesso assim que você quiser continuar. Posso te passar as condições?`;
    case "lembrete_assinatura":
      return `${hi} A assinatura do painel ${p.panelName} vence ${describeDays(s.left)} (${fmtDate(p.paidUntil)}). Para renovar é só me avisar por aqui.`;
    case "assinatura_vencida":
      return `${hi} A assinatura do painel ${p.panelName} venceu em ${fmtDate(p.paidUntil)}. Para liberar o acesso de novo é só confirmar a renovação. Seus dados estão todos guardados.`;
  }
}

/** Link para abrir o WhatsApp com a mensagem pronta ("" se não houver telefone válido). */
export function whatsappLink(phone: string, text: string): string {
  const n = whatsappNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : "";
}

/** Planilha dos painéis (CSV com ; e BOM, que o Excel brasileiro abre direto). */
export function panelsToCsv(rows: PanelRow[], now = Date.now()): string {
  const esc = (v: unknown) => {
    const t = String(v ?? "");
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const head = ["Código", "Painel", "Sistema", "Situação", "Vence em", "Dias", "Criado em", "Contato", "Telefone", "E-mail", "Mensalidade (R$)"];
  const lines = rows.map((p) => {
    const s = situationOf(p, now);
    return [
      p.id,
      p.panelName,
      getSegment(p.segment).shortLabel,
      s.label,
      fmtDate(s.date),
      s.left ?? "",
      fmtDate(p.createdAt),
      p.meta.contactName,
      p.meta.contactPhone,
      p.meta.contactEmail,
      p.meta.monthlyPrice !== null ? p.meta.monthlyPrice.toFixed(2).replace(".", ",") : "",
    ]
      .map(esc)
      .join(";");
  });
  return "\ufeff" + [head.join(";"), ...lines].join("\r\n");
}

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Rótulos do histórico. */
export const ACTION_LABELS: Record<string, string> = {
  criado: "Painel criado",
  teste_ajustado: "Dias do teste ajustados",
  teste_data: "Data do teste definida",
  teste_encerrado: "Teste encerrado",
  assinante: "Marcado como assinante",
  assinatura_renovada: "Assinatura renovada",
  assinatura_data: "Validade da assinatura alterada",
  voltou_teste: "Voltou para teste",
  pagamento: "Pagamento registrado",
  desativado: "Painel desativado",
  ativado: "Painel reativado",
  renomeado: "Painel renomeado",
  dados_editados: "Contato e notas editados",
  senha_enviada: "Redefinição de senha enviada",
  excluido: "Painel excluído",
  alinhamento: "Testes alinhados à nova duração",
};
