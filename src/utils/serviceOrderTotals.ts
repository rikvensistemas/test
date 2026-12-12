import { ServiceOrderItem } from "../types";
import { round2 } from "./segmentPayments";

export function itemsTotal(items: ServiceOrderItem[]): number {
  return round2(items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unitValue) || 0), 0));
}

export function servicesTotal(items: ServiceOrderItem[]): number {
  return itemsTotal(items.filter((i) => i.kind === "servico"));
}

export function partsTotal(items: ServiceOrderItem[]): number {
  return itemsTotal(items.filter((i) => i.kind === "peca"));
}

/** Total a pagar (itens − desconto) e quanto ainda falta receber. */
export function orderTotals(items: ServiceOrderItem[], discount: number, amountPaid: number) {
  const totalValue = Math.max(0, round2(itemsTotal(items) - (Number(discount) || 0)));
  const openValue = round2(totalValue - (Number(amountPaid) || 0));
  return { totalValue, openValue };
}

/**
 * Diferença de peças entre duas versões dos itens (novo − antigo), por id de peça.
 * Usada para acertar o estoque quando uma OS já baixada é editada.
 */
export function partsDelta(oldItems: ServiceOrderItem[], newItems: ServiceOrderItem[]): Map<string, number> {
  const delta = new Map<string, number>();
  const add = (items: ServiceOrderItem[], sign: 1 | -1) =>
    items.forEach((i) => {
      if (i.kind !== "peca" || !i.refId) return;
      delta.set(i.refId, (delta.get(i.refId) || 0) + sign * (Number(i.quantity) || 0));
    });
  add(newItems, 1);
  add(oldItems, -1);
  return delta;
}
