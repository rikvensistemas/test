import React, { useMemo } from "react";
import { toYMD } from "../../utils/dates";
import { MONTHS } from "./bookingRules";

interface Props {
  /** "YYYY-MM" */
  month: string;
  onMonthChange: (month: string) => void;
  today: string;
  countByDay: Map<string, { live: number; pending: number }>;
  onPickDay: (day: string) => void;
}

/** Calendário do mês com o total de agendamentos (e pendentes) de cada dia. */
export function MonthView({ month, onMonthChange, today, countByDay, onPickDay }: Props) {
  const [my, mm] = month.split("-").map(Number);
  const cells = useMemo(() => {
    const first = new Date(my, mm - 1, 1);
    const n = new Date(my, mm, 0).getDate();
    const list: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: n }, (_, i) => toYMD(new Date(my, mm - 1, i + 1)))];
    while (list.length % 7) list.push(null);
    return list;
  }, [my, mm]);

  const shift = (d: number) => {
    const n = new Date(my, mm - 1 + d, 1);
    onMonthChange(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <button className="btn-secondary !px-3" onClick={() => shift(-1)} aria-label="Mês anterior">
          ‹
        </button>
        <p className="font-display text-lg text-mist-100">
          {MONTHS[mm - 1]} {my}
        </p>
        <button className="btn-secondary !px-3" onClick={() => shift(1)} aria-label="Próximo mês">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((w) => (
          <span key={w} className="py-1 text-[11px] font-bold uppercase text-mist-700">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const c = countByDay.get(d);
          return (
            <button
              key={d}
              onClick={() => onPickDay(d)}
              className={`min-h-[56px] rounded-xl border p-1.5 text-left transition hover:border-steel/60 ${d === today ? "border-steel/60 bg-steel/10" : "border-ink-600 bg-ink-800"}`}
            >
              <span className="block text-xs font-semibold text-mist-300">{Number(d.slice(8))}</span>
              {c && (
                <span className="mt-1 flex flex-wrap items-center gap-1">
                  <span className="rounded-full bg-steel px-1.5 text-[10px] font-bold text-on-diamond">{c.live}</span>
                  {c.pending > 0 && <span className="rounded-full bg-champagne/25 px-1.5 text-[10px] font-bold text-champagne">{c.pending}⏳</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
