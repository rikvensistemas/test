import React from "react";
import { Icon, IconName } from "./Icon";
import { SegmentId } from "../utils/segments";

/**
 * Figuras decorativas de cada sistema, espalhadas pela tela:
 *   oficina → engrenagem, chave, porca, roda, carro, raio, gota de óleo
 *   clínica → cruz, batimento, estetoscópio, comprimido, termômetro, folha
 *   loja    → sacola, etiqueta, carrinho, presente, código de barras, percentual
 *   locação → camisa, calendário, caixa, caminhão
 * São só enfeite: ficam atrás do conteúdo, sem cliques e escondidas de leitores de tela.
 */
export const ART_GLYPHS: Record<SegmentId, IconName[]> = {
  locacao: ["shirt", "calendar", "package", "truck", "tag", "clipboard"],
  clinica: ["cross", "heartPulse", "stethoscope", "pill", "thermometer", "droplet", "leaf", "shield"],
  oficina: ["settings", "wrench", "nut", "wheel", "car", "zap", "droplet", "clipboardCheck"],
  loja: ["bag", "tag", "cart", "gift", "barcode", "percent", "store", "coins"],
  barbearia: ["scissors", "calendarCheck", "clock", "tag", "users", "coins", "calendar", "check"],
};

/** Posições (em %) das figuras. Espalhadas, com tamanhos e giros diferentes. */
const SLOTS: { x: number; y: number; size: number; rot: number; delay: number }[] = [
  { x: 3, y: 6, size: 64, rot: -14, delay: 0 },
  { x: 88, y: 4, size: 84, rot: 16, delay: 1.5 },
  { x: 46, y: 3, size: 42, rot: 8, delay: 3 },
  { x: 14, y: 30, size: 48, rot: 22, delay: 2 },
  { x: 94, y: 28, size: 56, rot: -20, delay: 4 },
  { x: 70, y: 22, size: 38, rot: 12, delay: 0.8 },
  { x: 5, y: 55, size: 88, rot: 10, delay: 2.6 },
  { x: 90, y: 52, size: 70, rot: -8, delay: 1.2 },
  { x: 33, y: 62, size: 44, rot: -24, delay: 3.6 },
  { x: 60, y: 70, size: 58, rot: 18, delay: 0.4 },
  { x: 16, y: 84, size: 52, rot: -10, delay: 2.2 },
  { x: 82, y: 86, size: 92, rot: 14, delay: 3.2 },
  { x: 48, y: 90, size: 40, rot: -16, delay: 1 },
  { x: 97, y: 74, size: 36, rot: 24, delay: 4.4 },
];

/**
 * variant="page"  → cobre a janela inteira, atrás do sistema (position: fixed).
 * variant="panel" → preenche o bloco pai (que precisa ser relative + overflow-hidden).
 */
export function SegmentArt({
  segment,
  variant = "panel",
  count,
  className = "text-steel opacity-[0.12]",
}: {
  segment: SegmentId;
  variant?: "page" | "panel";
  /** Quantas figuras mostrar (até 14). */
  count?: number;
  /** Cor e transparência. */
  className?: string;
}) {
  const glyphs = ART_GLYPHS[segment];
  const slots = SLOTS.slice(0, count ?? SLOTS.length);
  const base = variant === "page" ? "pointer-events-none fixed inset-0 z-0 overflow-hidden" : "pointer-events-none absolute inset-0 overflow-hidden";

  return (
    <div className={`${base} ${className}`} aria-hidden="true">
      {slots.map((s, i) => (
        <span
          key={i}
          className="segment-art-item"
          style={{ left: `${s.x}%`, top: `${s.y}%`, ["--r" as any]: `${s.rot}deg`, ["--d" as any]: `${s.delay}s` }}
        >
          <Icon name={glyphs[i % glyphs.length]} size={s.size} strokeWidth={1.1} />
        </span>
      ))}
    </div>
  );
}

/** Pequeno grupo de figuras para o canto de cabeçalhos e cartões de destaque. */
export function SegmentArtCluster({ segment, className = "" }: { segment: SegmentId; className?: string }) {
  const g = ART_GLYPHS[segment];
  return (
    <div className={`pointer-events-none flex items-end gap-1 text-steel ${className}`} aria-hidden="true">
      <Icon name={g[2 % g.length]} size={26} strokeWidth={1.3} className="opacity-25" />
      <Icon name={g[0]} size={44} strokeWidth={1.2} className="opacity-35" />
      <Icon name={g[1 % g.length]} size={32} strokeWidth={1.3} className="-rotate-12 opacity-25" />
    </div>
  );
}
