import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, SearchField } from "../../components/ui";
import { BookingsService } from "../../services/BookingService";
import { Booking } from "../../types";
import { whatsappLink } from "../../utils/booking";
import { dateBR } from "../../utils/dates";
import { brl, round2 } from "../../utils/segmentPayments";

/** Clientes da barbearia/salão: montados a partir dos agendamentos (mesmo telefone = mesmo cliente). */
export default function BarberClients() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [term, setTerm] = useState("");
  useEffect(() => BookingsService.subscribeAll(setBookings), []);

  const clients = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; visits: number; last: string; next: string; spent: number; services: Map<string, number> }>();
    const today = new Date().toISOString().slice(0, 10);
    [...bookings].reverse().forEach((b) => {
      const key = b.clientPhone.replace(/\D/g, "") || b.clientName.toLowerCase();
      const c = map.get(key) || { name: b.clientName, phone: b.clientPhone, visits: 0, last: "", next: "", spent: 0, services: new Map() };
      c.name = b.clientName;
      if (b.status !== "cancelado" && b.status !== "faltou") {
        if (b.status === "concluido") {
          c.visits++;
          if (b.date > c.last) c.last = b.date;
          c.services.set(b.serviceName, (c.services.get(b.serviceName) || 0) + 1);
        } else if (b.date >= today && (!c.next || b.date < c.next)) c.next = b.date;
      }
      c.spent = round2(c.spent + (b.status === "cancelado" ? 0 : b.amountPaid || 0));
      map.set(key, c);
    });
    const q = term.trim().toLowerCase();
    return [...map.values()]
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "§"))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [bookings, term]);

  return (
    <div className="space-y-5">
      <PageHeader title="Clientes" subtitle="Quem já agendou com você, com histórico de visitas." icon="users" />
      <SearchField value={term} onChange={setTerm} placeholder="Nome ou telefone…" className="max-w-sm" />
      <div className="card overflow-x-auto">
        {clients.length === 0 ? (
          <EmptyState icon="users" title="Nenhum cliente ainda" text="Os clientes aparecem aqui automaticamente quando agendam pela página ou quando você agenda para eles." action={<button className="btn-primary" onClick={() => navigate("/agendamentos-clientes")}>Ir para os agendamentos</button>} />
        ) : (
          <table className="table-shell">
            <thead>
              <tr><th>Cliente</th><th>Telefone</th><th>Visitas</th><th>Última</th><th>Próximo</th><th>Mais pede</th><th>Pago</th><th></th></tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const fav = [...c.services.entries()].sort((a, b) => b[1] - a[1])[0];
                return (
                  <tr key={c.phone + c.name}>
                    <td className="font-semibold text-mist-100">{c.name}</td>
                    <td>{c.phone}</td>
                    <td>{c.visits}</td>
                    <td>{c.last ? dateBR(c.last) : "—"}</td>
                    <td>{c.next ? dateBR(c.next) : "—"}</td>
                    <td>{fav ? fav[0] : "—"}</td>
                    <td>{brl(c.spent)}</td>
                    <td><a className="btn-secondary !px-3 !py-1 text-xs" target="_blank" rel="noreferrer" href={whatsappLink(c.phone)}>WhatsApp</a></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
