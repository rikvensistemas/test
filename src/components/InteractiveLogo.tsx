import React, { useCallback, useEffect, useRef, useState } from "react";
import markUrl from "../assets/logo-mark.png";
import wordmarkUrl from "../assets/logo-wordmark.png";
import fullUrl from "../assets/logo-full.png";

/**
 * Logo RIKVEN — animação minimalista em prata.
 *
 *  - ao aparecer: sai do desfoque e um reflexo atravessa o metal;
 *  - em repouso: a cada ~9 segundos um brilho lento passa (primeiro pelo "R",
 *    depois pelo nome);
 *  - com o mouse por cima: um reflexo suave acompanha o cursor;
 *  - ao clicar: uma varredura de luz, um anel fino e algumas luzes prateadas
 *    que sobem e somem. Nada gira e nada é colorido.
 *
 * Todo reflexo usa a própria imagem como máscara, então a luz só aparece em
 * cima do desenho, nunca no fundo. Quem usa "reduzir movimento" no sistema vê
 * a logo parada (os estilos ficam em src/index.css).
 */

interface Mote {
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  size: number;
  delay: number;
  dur: number;
}
interface BurstState {
  id: number;
  big: boolean;
  motes: Mote[];
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Controla o disparo, a contagem de cliques seguidos e a limpeza das luzes. */
function useBurst(spread: number) {
  const [burst, setBurst] = useState<BurstState | null>(null);
  const combo = useRef({ count: 0, last: 0 });
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const trigger = useCallback((): { big: boolean } => {
    const now = Date.now();
    combo.current.count = now - combo.current.last < 1200 ? combo.current.count + 1 : 1;
    combo.current.last = now;
    // cliques rápidos em sequência (5 em ~1 segundo) soltam mais luzes
    const big = combo.current.count >= 5;
    if (big) combo.current.count = 0;

    const n = big ? 16 : 7;
    const motes: Mote[] = Array.from({ length: n }, (_, i) => {
      const angle = ((360 / n) * i + Math.random() * 40 - 20) * (Math.PI / 180);
      const r0 = (6 + Math.random() * 14) * spread;
      const r1 = (30 + Math.random() * (big ? 70 : 42)) * spread;
      return {
        id: i,
        x0: Math.cos(angle) * r0,
        y0: Math.sin(angle) * r0,
        // as luzes sobem um pouco enquanto se afastam
        x1: Math.cos(angle) * r1,
        y1: Math.sin(angle) * r1 - 18 * spread,
        size: (3 + Math.random() * 5) * Math.min(spread, 1.7),
        delay: Math.random() * 0.18,
        dur: 1.2 + Math.random() * 0.7,
      };
    });

    setBurst((prev) => ({ id: (prev?.id ?? 0) + 1, big, motes }));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBurst(null), 2200);
    return { big };
  }, [spread]);

  return { burst, trigger };
}

function Burst({ burst, ringScale }: { burst: BurstState | null; ringScale: number }) {
  if (!burst) return null;
  return (
    <span key={burst.id} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      <span className="logo-ripple" style={{ "--ring-scale": burst.big ? ringScale * 1.4 : ringScale } as React.CSSProperties} />
      {burst.big && (
        <span className="logo-ripple" style={{ "--ring-scale": ringScale * 0.75, animationDelay: "0.18s" } as React.CSSProperties} />
      )}
      {burst.motes.map((m) => (
        <span
          key={m.id}
          className="logo-mote"
          style={
            {
              "--x0": `${m.x0}px`,
              "--y0": `${m.y0}px`,
              "--x1": `${m.x1}px`,
              "--y1": `${m.y1}px`,
              "--s": `${m.size}px`,
              "--delay": `${m.delay}s`,
              "--dur": `${m.dur}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

/** Imagem + camadas de luz (respiração, reflexo do mouse e varredura do clique). */
function LightImg({
  src,
  alt,
  style,
  sweepKey,
  sheenDelay = 1.4,
  enterDelay = 0,
}: {
  src: string;
  alt: string;
  style: React.CSSProperties;
  sweepKey?: number;
  /** Atraso do brilho de respiração, para a luz passar do "R" para o nome. */
  sheenDelay?: number;
  enterDelay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const mask: React.CSSProperties = { WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` };

  function handleMove(e: React.PointerEvent<HTMLSpanElement>) {
    if (e.pointerType === "touch") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  }

  return (
    <span
      ref={ref}
      className="relative inline-flex"
      onPointerMove={handleMove}
      style={{ "--enter-delay": `${enterDelay}s`, "--sheen-delay": `${sheenDelay}s` } as React.CSSProperties}
    >
      <img src={src} alt={alt} style={style} draggable={false} className="logo-enter" />
      <span className="logo-layer logo-sheen" aria-hidden="true" style={mask} />
      <span className="logo-layer logo-spot" aria-hidden="true" style={mask} />
      {sweepKey ? <span key={sweepKey} className="logo-layer logo-sweep" aria-hidden="true" style={mask} /> : null}
    </span>
  );
}

/** Pulso bem leve ao clicar (sem giro). */
function breathe(el: HTMLElement | null, amount = 1.035) {
  if (!el || prefersReducedMotion()) return;
  el.animate([{ transform: "scale(1)" }, { transform: `scale(${amount})`, offset: 0.4 }, { transform: "scale(1)" }], {
    duration: 700,
    easing: "cubic-bezier(.2,.7,.2,1)",
  });
}

/**
 * Logo do menu lateral e dos cabeçalhos. No menu recolhido só aparece o "R".
 * Use `as="span"` quando ela já estiver dentro de um link (sem clique próprio).
 */
export function BrandLockup({
  markHeight = 26,
  wordmarkWidth = 124,
  wordmarkClassName = "",
  as = "button",
}: {
  markHeight?: number;
  wordmarkWidth?: number;
  wordmarkClassName?: string;
  as?: "button" | "span";
}) {
  const { burst, trigger } = useBurst(1);
  const bodyRef = useRef<HTMLSpanElement>(null);

  function handleClick() {
    trigger();
    breathe(bodyRef.current, 1.04);
  }

  const inner = (
    <span ref={bodyRef} className="relative inline-flex items-center gap-3">
      <span className="relative inline-flex shrink-0">
        <LightImg src={markUrl} alt="" style={{ height: markHeight, width: "auto" }} sweepKey={burst?.id} sheenDelay={1.4} enterDelay={0} />
        <Burst burst={burst} ringScale={7} />
      </span>
      <span className={`min-w-0 ${wordmarkClassName}`}>
        <LightImg
          src={wordmarkUrl}
          alt="RIKVEN Sistemas"
          style={{ width: wordmarkWidth, height: "auto" }}
          sweepKey={burst?.id}
          sheenDelay={1.75}
          enterDelay={0.12}
        />
      </span>
    </span>
  );

  if (as === "span") return <span className="logo-static">{inner}</span>;

  return (
    <button type="button" className="logo-btn" onClick={handleClick} aria-label="Logo RIKVEN Sistemas. Clique para ver o brilho." title="RIKVEN Sistemas">
      {inner}
    </button>
  );
}

/** Logo grande da tela de login: respira, inclina de leve com o mouse e reage ao clique. */
export function BrandHero({ width = 260 }: { width?: number }) {
  const { burst, trigger } = useBurst(2.2);
  const tiltRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLSpanElement>(null);

  function handleClick() {
    const { big } = trigger();
    breathe(bodyRef.current, big ? 1.06 : 1.03);
  }

  function handleMove(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType === "touch" || prefersReducedMotion()) return;
    const el = tiltRef.current;
    if (!el) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    // inclinação sutil: no máximo uns 5 graus
    el.style.setProperty("--rx", `${(-py * 8).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(px * 10).toFixed(2)}deg`);
  }
  function handleLeave() {
    tiltRef.current?.style.setProperty("--rx", "0deg");
    tiltRef.current?.style.setProperty("--ry", "0deg");
  }

  return (
    <button
      type="button"
      className="logo-btn"
      onClick={handleClick}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      aria-label="Logo RIKVEN Sistemas. Clique para ver o brilho."
    >
      <span className="logo-halo" aria-hidden="true" />
      <span ref={tiltRef} className="logo-tilt relative inline-flex">
        <span ref={bodyRef} className="relative inline-flex">
          <LightImg src={fullUrl} alt="RIKVEN Sistemas" style={{ width, height: "auto" }} sweepKey={burst?.id} sheenDelay={1.6} enterDelay={0.05} />
          <Burst burst={burst} ringScale={13} />
        </span>
      </span>
    </button>
  );
}
