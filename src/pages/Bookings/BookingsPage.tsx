import React, { useEffect, useMemo, useState } from "react";
import { PageHeader } from "../../components/PageHeader";
import { useAuth } from "../../hooks/useAuth";
import { getCurrentTenantId } from "../../firebase/tenant";
import { BookingConfigService, BookingServiceTypes, BookingStaffService, BookingsService } from "../../services/BookingService";
import { Booking, BookingConfig, BookingService, BookingStaff } from "../../types";
import { defaultBookingConfig } from "../../utils/booking";
import { BookingPageTab } from "./BookingPageTab";
import { BookingServicesTab } from "./BookingServicesTab";
import { BookingStaffTab } from "./BookingStaffTab";
import { BookingsAgenda } from "./BookingsAgenda";

type Tab = "agenda" | "tipos" | "equipe" | "pagina";

/** AGENDAMENTOS COM CLIENTES — existe em todos os sistemas e não se mistura com a agenda interna de cada um. */
export default function BookingsPage() {
  const { user, isAdmin, tenant, segment } = useAuth();
  const canManage = isAdmin || user?.role === "manager";
  const [tab, setTab] = useState<Tab>("agenda");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [services, setServices] = useState<BookingService[]>([]);
  const [staff, setStaff] = useState<BookingStaff[]>([]);
  const [rawConfig, setRawConfig] = useState<BookingConfig | null | undefined>(undefined);

  useEffect(() => BookingsService.subscribeAll(setBookings), []);
  useEffect(() => BookingServiceTypes.subscribeAll(setServices), []);
  useEffect(() => BookingStaffService.subscribeAll(setStaff), []);
  useEffect(() => BookingConfigService.subscribe(setRawConfig), []);

  const config = useMemo(() => rawConfig || defaultBookingConfig(tenant?.panelName || ""), [rawConfig, tenant?.panelName]);
  const pending = bookings.filter((b) => b.status === "pendente").length;

  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: "agenda", label: `Agenda${pending ? ` · ${pending} novo(s)` : ""}`, show: true },
    { id: "tipos", label: "Tipos de agendamento", show: canManage },
    { id: "equipe", label: "Equipe e horários", show: canManage },
    { id: "pagina", label: "Página e link", show: canManage },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="AGENDAMENTOS COM CLIENTES" subtitle="Seus clientes agendam sozinhos por um link; você acompanha tudo aqui." icon="calendarCheck" />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seções de agendamentos">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={tab === t.id ? "btn-primary" : "btn-secondary"}>
            {t.label}
          </button>
        ))}
      </div>

      {rawConfig === undefined ? (
        <p className="text-mist-500">Carregando…</p>
      ) : (
        <>
          {tab === "agenda" && <BookingsAgenda bookings={bookings} services={services} staff={staff} config={config} />}
          {tab === "tipos" && canManage && <BookingServicesTab services={services} staff={staff} segment={segment.id} />}
          {tab === "equipe" && canManage && <BookingStaffTab staff={staff} />}
          {tab === "pagina" && canManage && <BookingPageTab config={config} exists={!!rawConfig} tenantId={getCurrentTenantId() || ""} services={services} staff={staff} />}
        </>
      )}
    </div>
  );
}
