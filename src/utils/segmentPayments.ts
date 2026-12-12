import { SegmentPayment, SegmentPaymentMethod } from "../types";

export const SEGMENT_PAYMENT_METHODS: SegmentPaymentMethod[] = ["pix", "dinheiro", "debito", "credito"];

export function newPaymentId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function sumPayments(payments?: SegmentPayment[]): number {
  return (payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
}

/** Arredonda para centavos, evitando 0.1 + 0.2 = 0.30000000000000004. */
export function round2(v: number): number {
  return Math.round((Number(v) || 0) * 100) / 100;
}

export function brl(v: number): string {
  return (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
