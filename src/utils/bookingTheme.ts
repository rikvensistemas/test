import type React from "react";

/**
 * Tema da página pública de agendamento. A cor de destaque escolhida pelo dono
 * vira uma paleta completa (claro ou escuro) nas MESMAS variáveis do sistema
 * (--c-*), então os botões, campos e cartões do app funcionam na página
 * pública sem nenhum estilo extra.
 */

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  const v = m ? m[1] : "2f6fa3";
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const str = (c: RGB) => c.join(" ");
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

function luminance([r, g, b]: RGB): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Texto que fica por cima da cor de destaque: branco ou quase preto, o que ler melhor. */
const onColor = (c: RGB): RGB => (luminance(c) > 0.42 ? [20, 22, 28] : WHITE);

export function bookingThemeVars(accentHex: string, dark: boolean): React.CSSProperties {
  const a = hexToRgb(accentHex);
  const v: Record<string, string> = {};

  if (!dark) {
    const main = luminance(a) > 0.6 ? mix(a, BLACK, 0.35) : a; // cor clara demais some no fundo branco
    v["--c-ink-900"] = str(mix(main, WHITE, 0.95));
    v["--c-ink-800"] = str(WHITE);
    v["--c-ink-700"] = str(mix(main, WHITE, 0.92));
    v["--c-ink-600"] = str(mix(main, WHITE, 0.84));
    v["--c-ink-500"] = str(mix(main, WHITE, 0.7));
    v["--c-mist-100"] = str(mix(main, BLACK, 0.88));
    v["--c-mist-300"] = str(mix(mix(main, BLACK, 0.7), WHITE, 0.12));
    v["--c-mist-500"] = str(mix(mix(main, BLACK, 0.55), WHITE, 0.3));
    v["--c-mist-700"] = str(mix(main, WHITE, 0.45));
    v["--c-diamond"] = str(main);
    v["--c-diamond-soft"] = str(mix(main, WHITE, 0.18));
    v["--c-diamond-dim"] = str(mix(main, WHITE, 0.78));
    v["--c-on-diamond"] = str(onColor(main));
    v["--c-silver"] = str(mix(main, WHITE, 0.5));
    v["--c-silver-soft"] = str(mix(main, WHITE, 0.72));
    v["--c-silver-dim"] = str(mix(main, WHITE, 0.9));
    v["--c-steel"] = str(main);
    v["--c-steel-soft"] = str(mix(main, WHITE, 0.2));
    v["--c-steel-dim"] = str(mix(main, WHITE, 0.82));
    v["--c-champagne"] = str(mix(main, [154, 107, 47], 0.5));
    v["--c-champagne-soft"] = str(mix(main, [185, 138, 78], 0.5));
    v["--c-champagne-dim"] = str(mix(main, WHITE, 0.85));
    v["--c-danger"] = "209 67 91";
    v["--c-success"] = "30 154 90";
    v["--c-warn"] = "195 130 26";
    v["--btn-hover-filter"] = "brightness(1.12)";
    v["--bg-glow-a"] = `rgb(${str(main).replace(/ /g, " ")} / 0.10)`;
    v["--bg-glow-b"] = `rgb(${str(main)} / 0.06)`;
    v["--shadow-card"] = "0 1px 2px rgb(16 24 40 / 0.04), 0 6px 18px -6px rgb(16 24 40 / 0.1)";
    v["--shadow-pop"] = "0 2px 4px rgb(16 24 40 / 0.05), 0 16px 32px -10px rgb(16 24 40 / 0.2)";
  } else {
    const main = luminance(a) < 0.18 ? mix(a, WHITE, 0.45) : mix(a, WHITE, 0.15);
    v["--c-ink-900"] = str(mix(a, BLACK, 0.94));
    v["--c-ink-800"] = str(mix(a, BLACK, 0.9));
    v["--c-ink-700"] = str(mix(a, BLACK, 0.84));
    v["--c-ink-600"] = str(mix(a, BLACK, 0.74));
    v["--c-ink-500"] = str(mix(a, BLACK, 0.62));
    v["--c-mist-100"] = str(mix(a, WHITE, 0.92));
    v["--c-mist-300"] = str(mix(a, WHITE, 0.78));
    v["--c-mist-500"] = str(mix(a, WHITE, 0.58));
    v["--c-mist-700"] = str(mix(a, WHITE, 0.38));
    v["--c-diamond"] = str(main);
    v["--c-diamond-soft"] = str(mix(main, WHITE, 0.2));
    v["--c-diamond-dim"] = str(mix(a, BLACK, 0.6));
    v["--c-on-diamond"] = str(onColor(main));
    v["--c-silver"] = str(mix(a, WHITE, 0.45));
    v["--c-silver-soft"] = str(mix(a, BLACK, 0.55));
    v["--c-silver-dim"] = str(mix(a, BLACK, 0.8));
    v["--c-steel"] = str(main);
    v["--c-steel-soft"] = str(mix(main, WHITE, 0.2));
    v["--c-steel-dim"] = str(mix(a, BLACK, 0.62));
    v["--c-champagne"] = str(mix(main, [222, 170, 98], 0.5));
    v["--c-champagne-soft"] = str(mix(main, [232, 195, 140], 0.5));
    v["--c-champagne-dim"] = str(mix(a, BLACK, 0.7));
    v["--c-danger"] = "242 100 124";
    v["--c-success"] = "62 201 134";
    v["--c-warn"] = "236 168 56";
    v["--btn-hover-filter"] = "brightness(0.92)";
    v["--bg-glow-a"] = `rgb(${str(main)} / 0.12)`;
    v["--bg-glow-b"] = `rgb(${str(main)} / 0.06)`;
    v["--shadow-card"] = "0 1px 0 rgb(255 255 255 / 0.03) inset, 0 10px 28px -12px rgb(0 0 0 / 0.65)";
    v["--shadow-pop"] = "0 1px 0 rgb(255 255 255 / 0.05) inset, 0 20px 40px -14px rgb(0 0 0 / 0.8)";
  }
  v["--grad-primary"] = "linear-gradient(180deg, rgb(var(--c-diamond-soft)) 0%, rgb(var(--c-diamond)) 100%)";
  if (dark) v["--grad-primary"] = "linear-gradient(180deg, rgb(var(--c-diamond)) 0%, rgb(var(--c-diamond-soft)) 100%)";
  v["color-scheme"] = dark ? "dark" : "light";
  return v as React.CSSProperties;
}
