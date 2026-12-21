import { useEffect, useMemo, useState } from "react";
import { BookingsService } from "../services/BookingService";
import { ClientService } from "../services/ClientService";
import { PatientService } from "../services/PatientService";
import { Booking, Client, Patient } from "../types";
import { SegmentId } from "../utils/segments";

/** Quem pode comprar na venda de balcão: o "cadastro de pessoas" muda conforme o sistema. */
export interface SalePerson {
  id: string;
  fullName: string;
  phone?: string;
}

/**
 *  - clínica: os pacientes;
 *  - barbearia/salão: os clientes que já agendaram (esse sistema não tem cadastro à parte);
 *  - loja e oficina: o cadastro de clientes.
 */
export function useSalePeople(segment: SegmentId): SalePerson[] {
  const [clients, setClients] = useState<Client[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    if (segment === "clinica") return PatientService.subscribeAll(setPatients);
    if (segment === "barbearia") return BookingsService.subscribeAll(setBookings);
    return ClientService.subscribeAll(setClients);
  }, [segment]);

  return useMemo<SalePerson[]>(() => {
    if (segment === "clinica") return patients.map((p) => ({ id: p.id, fullName: p.fullName, phone: p.phone }));
    if (segment === "barbearia") {
      const map = new Map<string, SalePerson>();
      bookings.forEach((b) => {
        const key = (b.clientPhone || "").replace(/\D/g, "") || b.clientName.toLowerCase();
        if (key && !map.has(key)) map.set(key, { id: `ag-${key}`, fullName: b.clientName, phone: b.clientPhone });
      });
      return [...map.values()].sort((a, b) => a.fullName.localeCompare(b.fullName));
    }
    return clients.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone }));
  }, [segment, clients, patients, bookings]);
}
