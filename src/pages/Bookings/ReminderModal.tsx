import React, { useEffect, useState } from "react";
import { Modal } from "../../components/Modal";
import { Booking } from "../../types";
import { whatsappLink } from "../../utils/booking";
import { dateBR } from "../../utils/dates";

/** Texto do lembrete. Mude aqui para mudar a mensagem enviada a todos. */
export function reminderText(b: Booking) {
  return `Olá, ${b.clientName.split(" ")[0]}! Passando para lembrar do seu agendamento de ${b.serviceName} em ${dateBR(b.date)} às ${b.time}, com ${b.staffName}. Podemos confirmar sua presença?`;
}

/** Lista os agendamentos de um dia com um botão de WhatsApp para cada cliente. */
export function ReminderModal({ open, onClose, date, bookings }: { open: boolean; onClose: () => void; date: string; bookings: Booking[] }) {
  // O navegador não deixa abrir várias conversas de uma vez: cada clique abre uma e marca como enviada.
  const [sent, setSent] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (open) setSent(new Set());
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title={`Lembretes — ${dateBR(date)}`} wide>
      <p className="mb-3 text-xs text-mist-500">
        {sent.size} de {bookings.length} enviado(s). Cada botão abre o WhatsApp do cliente com a mensagem pronta; é só apertar enviar.
      </p>
      <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
        {bookings.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-600 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-mist-100">
                {b.time} · {b.clientName}
              </p>
              <p className="text-xs text-mist-500">
                {b.serviceName} · com {b.staffName} · {b.clientPhone}
              </p>
            </div>
            <a
              className={`${sent.has(b.id) ? "btn-ghost" : "btn-primary"} !px-3 !py-1.5 text-xs`}
              target="_blank"
              rel="noreferrer"
              href={whatsappLink(b.clientPhone, reminderText(b))}
              onClick={() => setSent((prev) => new Set(prev).add(b.id))}
            >
              {sent.has(b.id) ? "✔ Enviado (abrir de novo)" : "Enviar no WhatsApp"}
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end">
        <button className="btn-secondary" onClick={onClose}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
