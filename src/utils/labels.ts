import { code128Svg } from "./barcode";
import { brl } from "./segmentPayments";

export interface LabelItem {
  name: string;
  code: string;
  price?: number;
  /** Quantas etiquetas imprimir deste item. */
  copies: number;
}

const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Folha de etiquetas com código de barras (50 × 30 mm cada), pronta para
 * imprimir em impressora comum (cola-se em etiqueta adesiva) ou de etiquetas.
 * Itens sem código são ignorados.
 */
export function labelsHtml(items: LabelItem[]): string {
  const labels = items
    .filter((i) => i.code && i.copies > 0)
    .flatMap((i) => {
      const svg = code128Svg(i.code, { height: 48, moduleWidth: 1.8, showText: true });
      const html = `<div class="lbl"><p class="lbl-name">${esc(i.name)}</p>${svg}${i.price != null ? `<p class="lbl-price">${esc(brl(i.price))}</p>` : ""}</div>`;
      return Array.from({ length: Math.min(500, Math.max(1, Math.floor(i.copies))) }, () => html);
    });
  return `<style>
    @page { margin: 6mm; }
    .lbls { display: flex; flex-wrap: wrap; gap: 2mm; font-family: Arial, sans-serif; }
    .lbl { width: 50mm; height: 30mm; box-sizing: border-box; padding: 1.5mm 2mm; border: 1px dashed #bbb; text-align: center; overflow: hidden; page-break-inside: avoid; break-inside: avoid; display: flex; flex-direction: column; justify-content: space-between; align-items: center; }
    .lbl-name { margin: 0; font-size: 8.5pt; font-weight: bold; line-height: 1.15; max-height: 2.3em; overflow: hidden; }
    .lbl svg { width: 100%; height: 14mm; }
    .lbl-price { margin: 0; font-size: 11pt; font-weight: bold; }
    @media print { .lbl { border-color: transparent; } }
  </style><div class="lbls">${labels.join("")}</div>`;
}
