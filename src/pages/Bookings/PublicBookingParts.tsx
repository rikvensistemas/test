import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/Icon";
import { BookingConfig, BookingService, BookingStaff } from "../../types";
import { amountDueFor, buildPixPayload, dayAllowed, onlyDigits, whatsappLink } from "../../utils/booking";
import { dateBR, parseLocalDate, toYMD, todayYMD } from "../../utils/dates";
import { brl } from "../../utils/segmentPayments";

/** Peças da página pública de agendamento (visual e pequenos helpers). A lógica dos passos fica em PublicBooking.tsx. */

export const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const WEEK_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"];

export function usePrefersDark() {
  const [dark, setDark] = useState(() => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)").matches : false));
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setDark(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return dark;
}

export function paymentLabel(s: BookingService): string | null {
  if (s.paymentMode === "free") return null;
  const due = amountDueFor(s);
  if (due <= 0) return null;
  return s.paymentMode === "full" ? "Pagamento antecipado" : `Sinal de ${brl(due)}`;
}


export function Shell({ children, style }: { children: React.ReactNode; style: React.CSSProperties }) {
  return (
    <div style={style} className="min-h-screen bg-ink-900 font-body text-mist-100" data-booking-page>
      {children}
    </div>
  );
}

export function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-mist-500">{k}</span>
      <span className={`text-right ${strong ? "font-bold text-steel" : "font-medium text-mist-100"}`}>{v}</span>
    </div>
  );
}

export function Avatar({ staff, show }: { staff: BookingStaff; show: boolean }) {
  if (show && staff.photoUrl) return <img src={staff.photoUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />;
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-steel/15 text-lg font-bold text-steel">{staff.name.trim().charAt(0).toUpperCase()}</span>
  );
}

export function groupByCategory(list: BookingService[]): [string, BookingService[]][] {
  const map = new Map<string, BookingService[]>();
  list.forEach((s) => {
    const k = (s.category || "").trim();
    map.set(k, [...(map.get(k) || []), s]);
  });
  return [...map.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
}

export function MonthPicker({
  month,
  onMonth,
  selected,
  enabled,
  onPick,
}: {
  month: string;
  onMonth: (m: string) => void;
  selected: string;
  enabled: (ymd: string) => boolean;
  onPick: (ymd: string) => void;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysIn = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysIn }, (_, i) => toYMD(new Date(y, m - 1, i + 1)))];
  while (cells.length % 7) cells.push(null);

  const shift = (d: number) => {
    const n = new Date(y, m - 1 + d, 1);
    onMonth(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`);
  };
  const today = todayYMD();
  const isCurrentMonth = today.startsWith(month);

  return (
    <div className="card p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className="btn-ghost !px-3" onClick={() => shift(-1)} disabled={isCurrentMonth} aria-label="Mês anterior">
          ‹
        </button>
        <p className="font-semibold text-mist-100">
          {MONTHS[m - 1]} {y}
        </p>
        <button type="button" className="btn-ghost !px-3" onClick={() => shift(1)} aria-label="Próximo mês">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEK_SHORT.map((w, i) => (
          <span key={i} className="py-1 text-[11px] font-bold text-mist-700">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const ok = enabled(d);
          const sel = d === selected;
          return (
            <button
              key={d}
              type="button"
              disabled={!ok}
              onClick={() => onPick(d)}
              aria-pressed={sel}
              aria-label={dateBR(d)}
              className={`aspect-square rounded-lg text-sm font-semibold transition ${
                sel ? "bg-steel text-on-diamond shadow-card" : ok ? "text-mist-100 hover:bg-steel/15" : "cursor-not-allowed text-mist-700/60 line-through decoration-transparent"
              } ${d === today && !sel ? "ring-1 ring-steel/50" : ""}`}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PixBlock({
  config,
  amount,
  code,
  copied,
  setCopied,
  done,
}: {
  config: BookingConfig;
  amount: number;
  code: string;
  copied: boolean;
  setCopied: (v: boolean) => void;
  done: { clientName: string; serviceName: string; date: string; time: string };
}) {
  const pix = config.pix;
  const ready = pix?.enabled && pix.key.trim() && pix.beneficiary.trim();
  const payload = useMemo(
    () => (ready ? buildPixPayload({ keyType: pix.keyType, key: pix.key, beneficiary: pix.beneficiary, city: pix.city, amount, txid: code }) : ""),
    [ready, pix, amount, code]
  );

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sem permissão: a pessoa ainda pode selecionar o texto na caixa */
    }
  }

  return (
    <div className="card space-y-3 border-champagne/40 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-lg text-mist-100">Pagamento para garantir o horário</h3>
        <span className="text-xl font-extrabold text-steel">{brl(amount)}</span>
      </div>
      {ready ? (
        <>
          <p className="text-sm text-mist-500">Pague por Pix. Em seguida, envie o comprovante pelo WhatsApp para o estabelecimento confirmar.</p>
          {pix.qrUrl && <img src={pix.qrUrl} alt="QR Code do Pix" className="mx-auto h-48 w-48 rounded-lg bg-white object-contain p-2" />}
          <div>
            <label htmlFor="pix-copy">Pix copia e cola</label>
            <textarea id="pix-copy" readOnly value={payload} rows={3} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => copy(payload)}>
              {copied ? "✓ Copiado!" : "Copiar código Pix"}
            </button>
            {config.whatsapp && (
              <a
                className="btn-secondary"
                target="_blank"
                rel="noreferrer"
                href={whatsappLink(config.whatsapp, `Olá! Sou ${done.clientName}. Segue o comprovante do pagamento (${brl(amount)}) do agendamento ${code} — ${done.serviceName}, ${dateBR(done.date)} às ${done.time}.`)}
              >
                Enviar comprovante
              </a>
            )}
          </div>
          <p className="text-[11px] text-mist-700">
            Favorecido: {pix.beneficiary}. {pix.instructions || ""}
          </p>
        </>
      ) : (
        <p className="text-sm text-mist-500">O estabelecimento vai combinar a forma de pagamento com você pelo contato informado.</p>
      )}
    </div>
  );
}
