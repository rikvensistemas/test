import { useState } from "react";
import { parseLocalDate, toYMD, todayYMD } from "../utils/dates";

export type Period = "hoje" | "semana" | "mes" | "personalizado";

/** Mesmo filtro de período do painel principal, para os outros sistemas. */
export function usePeriod() {
  const [period, setPeriod] = useState<Period>("mes");
  const [from, setFrom] = useState(todayYMD());
  const [to, setTo] = useState(todayYMD());
  const today = todayYMD();
  let start = today;
  let end = today;
  if (period === "semana") {
    const d = parseLocalDate(today);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    start = toYMD(d);
    d.setDate(d.getDate() + 6);
    end = toYMD(d);
  } else if (period === "mes") {
    start = `${today.slice(0, 7)}-01`;
    end = `${today.slice(0, 7)}-31`;
  } else if (period === "personalizado") {
    start = from;
    end = to;
  }
  const label = { hoje: "hoje", semana: "na semana", mes: "no mês", personalizado: "no período" }[period];
  return { period, setPeriod, from, setFrom, to, setTo, start, end, label, has: (d?: string) => !!d && d >= start && d <= end };
}

export function PeriodFilter({ p }: { p: ReturnType<typeof usePeriod> }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="seg">
        {([["hoje", "Hoje"], ["semana", "Semana"], ["mes", "Mês"], ["personalizado", "Personalizado"]] as const).map(([v, l]) => (
          <button key={v} type="button" onClick={() => p.setPeriod(v)} className={`seg-item ${p.period === v ? "seg-item-active" : ""}`}>{l}</button>
        ))}
      </div>
      {p.period === "personalizado" && (
        <div className="flex items-end gap-2">
          <div><label>De</label><input type="date" value={p.from} onChange={(e) => p.setFrom(e.target.value)} /></div>
          <div><label>Até</label><input type="date" value={p.to} onChange={(e) => p.setTo(e.target.value)} /></div>
        </div>
      )}
    </div>
  );
}
