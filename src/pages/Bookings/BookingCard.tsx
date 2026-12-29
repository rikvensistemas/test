import React, { useEffect, useRef, useState } from "react";
import { NfseBox } from "../Central/NfseBox";
import { Pill } from "../../components/ui";
import { Booking, BOOKING_PAYMENT_STATUS_LABELS, BOOKING_STATUS_LABELS } from "../../types";
import { whatsappLink } from "../../utils/booking";
import { dateBR } from "../../utils/dates";
import { endTime } from "../../utils/scheduling";
import { brl, round2 } from "../../utils/segmentPayments";
import { ACTION_LABEL, BookingActionId, bookingActions, isLive, PAY_TONE, STATUS_TONE } from "./bookingRules";

/** O que a tela faz quando o usuário clica numa ação do cartão. */
export type BookingActionHandler = (action: BookingActionId, booking: Booking) => void;

/** Menu "⋯": fecha ao clicar fora ou apertar Esc. */
function ActionMenu({ items, onPick, busy }: { items: BookingActionId[]; onPick: (a: BookingActionId) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (items.length === 0) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn-secondary !px-3 !py-1.5 text-xs" aria-haspopup="menu" aria-expanded={open} aria-label="Mais ações" disabled={busy} onClick={() => setOpen((v) => !v)}>
        ⋯
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 min-w-[160px] rounded-xl border border-ink-600 bg-ink-800 p-1 shadow-lg">
          {items.map((a) => (
            <button
              key={a}
              role="menuitem"
              type="button"
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-ink-700 ${a === "cancelar" || a === "excluir" ? "text-danger" : "text-mist-100"}`}
              onClick={() => {
                setOpen(false);
                onPick(a);
              }}
            >
              {ACTION_LABEL[a]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface Props {
  booking: Booking;
  color: string;
  busy: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAction: BookingActionHandler;
  /** Mostra a data (listas que misturam dias). */
  showDate?: boolean;
  /** Versão mais enxuta, para as colunas por profissional. */
  compact?: boolean;
}

/** Cartão de um agendamento: informações + um botão principal + menu com o resto. */
export function BookingCard({ booking: b, color, busy, canEdit, canDelete, onAction, showDate, compact }: Props) {
  const dueLeft = Math.max(0, round2((b.amountDue || 0) - (b.amountPaid || 0)));
  const { primary, menu } = bookingActions(b, { canEdit, canDelete });
  const wa = whatsappLink(b.clientPhone, `Olá, ${b.clientName.split(" ")[0]}! Sobre o seu agendamento de ${b.serviceName} em ${dateBR(b.date)} às ${b.time}: `);

  return (
    <li className={`card relative p-4 ${isLive(b) ? "" : "opacity-70"}`}>
      <span className="absolute inset-y-0 left-0 w-1.5 rounded-l-[inherit]" style={{ background: color }} aria-hidden="true" />
      <div className="flex flex-wrap items-start justify-between gap-3 pl-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-mist-100">
            {showDate && <span className="mr-2 text-steel">{dateBR(b.date)}</span>}
            {b.time} – {endTime(b.time, b.durationMin)}
            <span className="ml-2 font-normal text-mist-500">· {b.durationMin} min</span>
          </p>
          <p className="mt-0.5 truncate text-base font-bold text-mist-100">{b.clientName}</p>
          <p className="text-sm text-mist-300">
            {b.serviceName}
            {!compact && <span className="text-mist-500"> · com {b.staffName}</span>}
          </p>
          <p className="mt-0.5 text-xs text-mist-500">
            {b.clientPhone}
            {!compact && b.clientEmail ? ` · ${b.clientEmail}` : ""} · cód. <span className="font-mono">{b.code}</span>
            {!compact && ` · ${b.source === "link" ? "pela página" : "pelo painel"}`}
          </p>
          {b.notes && <p className="mt-1 rounded-md bg-ink-700 px-2 py-1 text-xs text-mist-300">“{b.notes}”</p>}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Pill tone={STATUS_TONE[b.status]}>{BOOKING_STATUS_LABELS[b.status]}</Pill>
          {b.paymentStatus !== "nao_exigido" && <Pill tone={PAY_TONE[b.paymentStatus]}>{BOOKING_PAYMENT_STATUS_LABELS[b.paymentStatus]}</Pill>}
          {b.price > 0 && (
            <span className="text-xs text-mist-500">
              {brl(b.price)}
              {b.amountDue > 0 && ` · exigido ${brl(b.amountDue)}`}
              {b.amountPaid > 0 && ` · pago ${brl(b.amountPaid)}`}
            </span>
          )}
        </div>
      </div>

      {canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-2">
          {primary && (
            <button className={`${primary === "reativar" ? "btn-ghost" : "btn-primary"} !px-3 !py-1.5 text-xs`} disabled={busy} onClick={() => onAction(primary, b)}>
              {ACTION_LABEL[primary]}
            </button>
          )}
          <a className="btn-secondary !px-3 !py-1.5 text-xs" target="_blank" rel="noreferrer" href={wa}>
            WhatsApp
          </a>
          <ActionMenu items={menu} busy={busy} onPick={(a) => onAction(a, b)} />
          {dueLeft > 0 && b.status !== "cancelado" && b.paymentStatus !== "nao_exigido" && (
            <button type="button" className="text-xs text-warn underline-offset-2 hover:underline" onClick={() => onAction("pagamento", b)}>
              Falta receber {brl(dueLeft)}
            </button>
          )}
        </div>
      )}
      {b.status !== "cancelado" && <NfseBox orderId={b.id} name={b.clientName} description={b.serviceName} value={b.price} />}
    </li>
  );
}
