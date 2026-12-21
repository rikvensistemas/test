import { useEffect, useMemo, useState } from "react";
import { AppointmentService } from "../services/AppointmentService";
import { ServiceOrderService } from "../services/ServiceOrderService";
import { BookingsService } from "../services/BookingService";
import { Appointment, Booking, Sale, SegmentPayment, ServiceOrder } from "../types";
import { SaleService } from "../services/SaleService";
import { SegmentId } from "../utils/segments";

/** Um pagamento recebido, já "achatado" para virar linha de tabela ou soma. */
export interface ReceivedPayment extends SegmentPayment {
  /** Quem pagou. */
  who: string;
  /** O que foi pago (procedimento ou OS + veículo). */
  what: string;
  /** Quem atendeu (profissional / mecânico). */
  staffName?: string;
  refId: string;
}

/**
 * Tudo que a clínica (consultas) ou a oficina (ordens de serviço) já recebeu.
 * Consulta ou OS cancelada não conta como receita — igual ao sistema de locação.
 * Também devolve as listas, para as telas que precisam de "a receber".
 */
export function useSegmentPayments(segment: SegmentId) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    if (segment === "clinica") return AppointmentService.subscribeAll(setAppointments);
    if (segment === "oficina") return ServiceOrderService.subscribeAll(setOrders);
    if (segment === "loja") return SaleService.subscribeAll(setSales);
    if (segment === "barbearia") return BookingsService.subscribeAll(setBookings);
  }, [segment]);

  // Clínica, barbearia e oficina que vendem produtos: as vendas do balcão também entram no faturamento.
  useEffect(() => {
    if (segment === "clinica" || segment === "oficina" || segment === "barbearia") return SaleService.subscribeAll(setSales);
  }, [segment]);

  const payments = useMemo<ReceivedPayment[]>(() => {
    const productPayments: ReceivedPayment[] =
      segment === "loja"
        ? []
        : sales
            .filter((s) => s.status !== "cancelada")
            .flatMap((s) => (s.payments || []).map((p) => ({ ...p, who: s.clientName, what: `Produtos · ${s.number}`, staffName: s.sellerName, refId: s.id })));
    if (segment === "clinica") {
      return [...productPayments, ...appointments
        .filter((a) => a.status !== "cancelado")
        .flatMap((a) =>
          (a.payments || []).map((p) => ({ ...p, who: a.patientName, what: a.serviceName, staffName: a.staffName, refId: a.id }))
        )];
    }
    if (segment === "oficina") {
      return [...productPayments, ...orders
        .filter((o) => o.status !== "cancelado")
        .flatMap((o) =>
          (o.payments || []).map((p) => ({ ...p, who: o.clientName, what: `${o.number} · ${o.vehiclePlate}`, staffName: o.staffName, refId: o.id }))
        )];
    }
    if (segment === "loja") {
      return sales
        .filter((s) => s.status !== "cancelada")
        .flatMap((s) => (s.payments || []).map((p) => ({ ...p, who: s.clientName, what: s.number, staffName: s.sellerName, refId: s.id })));
    }
    if (segment === "barbearia") {
      return [...productPayments, ...bookings
        .filter((b) => b.status !== "cancelado")
        .flatMap((b) => (b.payments || []).map((p) => ({ ...p, who: b.clientName, what: b.serviceName, staffName: b.staffName, refId: b.id })))];
    }
    return [];
  }, [segment, appointments, orders, sales, bookings]);

  return { payments, appointments, orders, sales, bookings };
}
