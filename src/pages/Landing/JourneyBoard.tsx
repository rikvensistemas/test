import React, { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import type { Journey } from "./landingContent";

/** Quadro animado do caminho (peça / consulta / ordem de serviço / venda). */
export function JourneyBoard({ journey }: { journey: Journey }) {
  const [index, setIndex] = useState(1);
  const [paused, setPaused] = useState(false);
  const resumeTimer = useRef<number | null>(null);
  const reduceMotion = useRef(false);
  const { stages, countLabels } = journey;

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  useEffect(() => {
    if (paused || reduceMotion.current) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % stages.length), 3200);
    return () => window.clearInterval(id);
  }, [paused, stages.length]);

  useEffect(
    () => () => {
      if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    },
    []
  );

  function pick(i: number) {
    setIndex(i);
    setPaused(true);
    if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setPaused(false), 9000);
  }

  const stage = stages[index];
  const last = stages.length - 1;
  const pct = (index / last) * 100;

  return (
    <figure
      className="relative overflow-hidden rounded-3xl border border-white/10 p-5 sm:p-7 text-white shadow-pop"
      style={{ background: "radial-gradient(120% 130% at 85% 0%, #1d2330 0%, #0c0e13 62%)" }}
      aria-label={journey.ariaLabel}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: "linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
        }}
      />

      <div
        className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full opacity-70 blur-3xl"
        style={{ background: "radial-gradient(closest-side, rgb(255 255 255 / 0.14), transparent 70%)" }}
      />

      <div className="relative">
        <div className="flex items-center justify-between gap-3 text-xs text-white/55">
          <span className="font-semibold text-white/80">{journey.heading}</span>
          <span>Exemplo ilustrativo</span>
        </div>

        <div className="relative mt-12 mb-5 px-3">
          <div
            className="absolute -top-11 z-10 w-0 transition-[left] duration-[900ms] ease-[cubic-bezier(.65,0,.25,1)] motion-reduce:transition-none"
            style={{ left: `calc(12px + (100% - 24px) * ${pct / 100})` }}
          >
            <div className="relative w-max -translate-x-1/2 whitespace-nowrap rounded-lg bg-gradient-to-b from-white to-[#cfd4de] px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[#0c0e13] shadow-[0_8px_18px_-8px_rgb(0_0_0/0.8)]">
              {journey.tag}
              <span className="absolute left-1/2 top-full -translate-x-1/2 border-x-[6px] border-t-[7px] border-x-transparent border-t-[#cfd4de]" />
            </div>
          </div>

          <div className="absolute left-[12px] right-[12px] top-[11px] h-[3px] rounded-full bg-white/20" />
          <div
            className="absolute left-[12px] top-[11px] h-[3px] rounded-full bg-gradient-to-r from-white/50 to-white transition-[width] duration-[900ms] ease-[cubic-bezier(.65,0,.25,1)] motion-reduce:transition-none"
            style={{ width: `calc((100% - 24px) * ${pct / 100})` }}
          />

          <ol className="relative flex justify-between">
            {stages.map((s, i) => {
              const done = i < index;
              const current = i === index;
              return (
                <li key={s.label} className="flex w-6 flex-col items-center">
                  <button
                    type="button"
                    onClick={() => pick(i)}
                    aria-label={`${s.label}${current ? " (etapa atual)" : ""}`}
                    aria-current={current ? "step" : undefined}
                    className={`relative flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
                      current
                        ? "border-white bg-white text-[#0c0e13] shadow-[0_0_14px_rgb(255_255_255/0.45)]"
                        : done
                        ? "border-white/60 bg-[#0c0e13] text-white"
                        : "border-white/25 bg-[#0c0e13] text-transparent hover:border-white/55"
                    }`}
                  >
                    {done ? <Icon name="check" size={12} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  </button>
                  <span className={`mt-2 hidden w-[74px] text-center text-[11px] font-semibold leading-tight sm:block ${current ? "text-white" : "text-white/45"}`}>
                    {s.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="min-h-[104px] sm:min-h-[92px]" aria-live="polite">
          <p className="text-[11px] font-semibold text-white/70 sm:hidden">{stage.label}</p>
          <p className="font-marca text-xl font-bold leading-snug sm:text-2xl">{stage.title}</p>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/60">{stage.note}</p>
        </div>

        <div className="mt-4 flex items-center gap-2 text-[11px] text-white/45">
          <Icon name="refresh" size={13} />
          <span>{journey.footnote}</span>
        </div>

        <dl className="mt-5 grid grid-cols-4 gap-2 border-t border-white/10 pt-4">
          {stage.counts.map((n, i) => (
            <div key={countLabels[i]}>
              <dd className="font-marca text-2xl font-bold tabular-nums leading-none sm:text-3xl">{n}</dd>
              <dt className="mt-1 text-[10px] leading-tight text-white/50 sm:text-[11px]">{countLabels[i]}</dt>
            </div>
          ))}
        </dl>
      </div>
    </figure>
  );
}
