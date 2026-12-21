/**
 * Contas de datas do teste grátis e da assinatura.
 * Ficam aqui, sem Firebase nem tela, para poderem ser testadas sozinhas.
 */
export const DAY_MS = 86_400_000;

/** Dias que faltam (arredondado para cima). Negativo = já passou. null = sem data. */
export function daysLeft(date: Date | null | undefined, now = Date.now()): number | null {
  if (!date) return null;
  const n = Math.ceil((date.getTime() - now) / DAY_MS);
  return n === 0 ? 0 : n; // evita "-0"
}

/**
 * Novo fim do teste ao somar (ou tirar) dias.
 *  - somar: parte do que for maior entre o fim atual e agora (teste vencido
 *    recomeça a contar de hoje, não de uma data no passado);
 *  - tirar: parte do fim atual (se não houver, de agora).
 * O resultado PODE cair no passado: isso encerra o teste.
 */
export function computeTrialEnd(current: Date | null, deltaDays: number, now = Date.now()): Date {
  const cur = current ? current.getTime() : now;
  const base = deltaDays > 0 ? Math.max(cur, now) : cur;
  return new Date(base + deltaDays * DAY_MS);
}

/** Soma meses de calendário (31/01 + 1 mês = 28/02, não 03/03). */
export function addMonths(base: Date, months: number): Date {
  const d = new Date(base.getTime());
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d;
}

/** Nova validade da assinatura ao renovar: soma a partir da validade atual ou de hoje, o que for maior. */
export function computePaidUntil(current: Date | null, months: number, now = Date.now()): Date {
  const base = new Date(Math.max(current ? current.getTime() : 0, now));
  return addMonths(base, months);
}

/** "2026-12-31" (campo de data) -> 31/12/2026 às 23:59:59, no fuso de quem está usando. */
export function endOfLocalDay(yyyyMmDd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 0);
  return Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 ? null : d;
}

/** Date -> "2026-12-31" para preencher um campo de data. */
export function toDateInput(d: Date | null | undefined): string {
  if (!d) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "3 dias", "amanhã", "hoje", "venceu há 2 dias". */
export function describeDays(n: number | null): string {
  if (n === null) return "sem data";
  if (n > 1) return `${n} dias`;
  if (n === 1) return "amanhã";
  if (n === 0) return "hoje";
  return n === -1 ? "venceu ontem" : `venceu há ${-n} dias`;
}

/** Só dígitos do telefone, com 55 na frente (Brasil) quando faltar. "" se não parecer um telefone. */
export function whatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return "";
  return digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
}
