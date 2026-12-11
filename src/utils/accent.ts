/** Cores de destaque que o administrador pode escolher para o painel. */
export const ACCENT_CHOICES: { id: string; label: string; hex: string }[] = [
  { id: "azul", label: "Azul-aço", hex: "#2f6fa3" },
  { id: "esmeralda", label: "Esmeralda", hex: "#1f8a62" },
  { id: "violeta", label: "Violeta", hex: "#6d52c4" },
  { id: "grena", label: "Grená", hex: "#b2405a" },
  { id: "ambar", label: "Âmbar", hex: "#b4741a" },
  { id: "grafite", label: "Grafite", hex: "#4a515d" },
];

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as [number, number, number];
}

/**
 * Aplica a cor de destaque do painel nas variáveis "steel" (usadas em menu
 * ativo, foco, links e selos). No tema escuro a cor é clareada para manter
 * contraste. Sem cor = visual padrão.
 */
export function applyAccent(hex?: string | null) {
  const root = document.documentElement;
  const props = ["--c-steel", "--c-steel-soft", "--c-steel-dim"];
  const rgb = hex ? hexToRgb(hex) : null;
  if (!rgb) {
    props.forEach((p) => root.style.removeProperty(p));
    return;
  }
  const dark = root.classList.contains("dark");
  const base = dark ? mix(rgb, [255, 255, 255], 0.35) : rgb;
  const soft = mix(base, [255, 255, 255], 0.28);
  const dim = dark ? mix(rgb, [14, 17, 23], 0.62) : mix(rgb, [255, 255, 255], 0.78);
  root.style.setProperty("--c-steel", base.join(" "));
  root.style.setProperty("--c-steel-soft", soft.join(" "));
  root.style.setProperty("--c-steel-dim", dim.join(" "));
}
