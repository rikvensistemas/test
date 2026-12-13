import React from "react";
import { SegmentId } from "../utils/segments";

/** Desenhos de fundo de cada sistema (traços em uma grade 24x24). */
const SHAPES: Record<SegmentId, string[]> = {
  // oficina: engrenagem, chave, porca
  oficina: [
    "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3",
    "M15 3a5 5 0 00-5 7l-7 7 3 3 7-7a5 5 0 007-6l-3 3-4-1-1-4 3-2z",
    "M12 2l9 5v10l-9 5-9-5V7zM12 8a4 4 0 100 8 4 4 0 000-8z",
  ],
  // clínica: cruz, batimento, cápsula
  clinica: ["M9 3h6v6h6v6h-6v6H9v-6H3V9h6z", "M2 12h5l2-6 4 12 3-9 2 3h4", "M5 14l9-9a3.5 3.5 0 015 5l-9 9a3.5 3.5 0 01-5-5zM9.5 9.5l5 5"],
  // loja: cabide, diamante, camiseta
  loja: ["M12 8V7a2 2 0 10-2-2M12 8l10 8v2H2v-2z", "M6 4h12l4 5-10 12L2 9zM2 9h20M9 4L7 9l5 12 5-12-2-5", "M8 3L2 7l3 5 2-1v10h10V11l2 1 3-5-6-4a4 4 0 01-8 0z"],
  // barbearia: tesoura, calendário, relógio
  barbearia: ["M6 3a3 3 0 100 6 3 3 0 000-6zM6 15a3 3 0 100 6 3 3 0 000-6zM8.1 8.1L20 20M20 4L8.1 15.9", "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M9 16l2 2 4-4", "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2"],
  // locação: caixa, agenda, etiqueta
  locacao: ["M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10", "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4", "M3 3h9l9 9-9 9-9-9zM8 8h.01"],
};

/** [esquerda %, topo %, tamanho px, rotação] */
const SPOTS = [
  [3, 14, 90, -15], [88, 10, 130, 20], [62, 30, 54, 10], [30, 48, 64, -25],
  [93, 52, 70, -10], [10, 76, 140, 15], [52, 82, 80, -8], [80, 80, 110, 30],
];

export function SegmentDecor({ segment }: { segment: SegmentId }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden text-steel">
      <div className="absolute inset-0 bg-gradient-to-br from-steel/10 via-transparent to-steel/5" />
      {SPOTS.map(([left, top, size, turn], i) => (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.2}
          strokeLinecap="round" strokeLinejoin="round" className="absolute opacity-[0.11]"
          style={{ left: `${left}%`, top: `${top}%`, transform: `rotate(${segment === "clinica" ? 0 : turn}deg)` }}>
          <path d={SHAPES[segment][i % 3]} />
        </svg>
      ))}
    </div>
  );
}
