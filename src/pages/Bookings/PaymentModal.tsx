import React, { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import { Field } from "../../components/ui";
import { BookingsService } from "../../services/BookingService";
import { Booking, PAYMENT_METHOD_LABELS, SegmentPaymentMethod } from "../../types";
import { dateBR, todayYMD } from "../../utils/dates";
import { brl, newPaymentId, round2, SEGMENT_PAYMENT_METHODS } from "../../utils/segmentPayments";

import { errorMessage } from "../../utils/errors";
/** Registra e remove pagamentos de um agendamento. */
export function PaymentModal({ booking, onClose, userName, onError }: { booking: Booking | null; onClose: () => void; userName?: string; onError: (m: string) => void }) {
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<SegmentPaymentMethod>("pix");

  useEffect(() => {
    if (!booking) return;
    const target = booking.amountDue > 0 ? booking.amountDue : booking.price;
    setAmount(Math.max(0, round2(target - (booking.amountPaid || 0))));
    setMethod("pix");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?.id]);

  if (!booking) return null;
  const b = booking;

  async function add() {
    if (amount <= 0) return;
    try {
      await BookingsService.addPayment(b, { id: newPaymentId(), date: todayYMD(), amount: round2(amount), method, registeredByName: userName });
      setAmount(0);
    } catch (e: unknown) {
      onError(errorMessage(e) || "Não foi possível registrar o pagamento.");
    }
  }

  return (
    <Modal open onClose={onClose} title="Pagamento do agendamento">
      <p className="text-sm text-mist-300">
        {b.clientName} · {b.serviceName}
      </p>
      <div className="my-4 grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-xl bg-ink-700 p-2">
          <p className="text-[11px] text-mist-500">Valor</p>
          <p className="font-bold text-mist-100">{brl(b.price)}</p>
        </div>
        <div className="rounded-xl bg-ink-700 p-2">
          <p className="text-[11px] text-mist-500">Exigido</p>
          <p className="font-bold text-mist-100">{brl(b.amountDue || 0)}</p>
        </div>
        <div className="rounded-xl bg-success/10 p-2">
          <p className="text-[11px] text-mist-500">Recebido</p>
          <p className="font-bold text-success">{brl(b.amountPaid || 0)}</p>
        </div>
      </div>

      {(b.payments || []).length > 0 && (
        <ul className="mb-4 divide-y divide-ink-600 rounded-xl border border-ink-600">
          {b.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="text-mist-300">
                {dateBR(p.date)} · {PAYMENT_METHOD_LABELS[p.method]}
                {p.registeredByName ? ` · ${p.registeredByName}` : ""}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-semibold text-mist-100">{brl(p.amount)}</span>
                <button className="btn-ghost !px-2 !py-0.5 text-xs text-danger" onClick={() => BookingsService.removePayment(b, p.id).catch((e) => onError(e?.message || "Erro"))}>
                  remover
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor recebido (R$)">
          <input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value) || 0)} />
        </Field>
        <Field label="Forma">
          <select value={method} onChange={(e) => setMethod(e.target.value as SegmentPaymentMethod)}>
            {SEGMENT_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {b.status === "pendente" && b.amountDue > 0 && <p className="mt-2 text-xs text-mist-500">Ao receber o valor exigido, o agendamento é confirmado automaticamente.</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>
          Fechar
        </button>
        <button className="btn-primary" disabled={amount <= 0} onClick={add}>
          Registrar pagamento
        </button>
      </div>
    </Modal>
  );
}
