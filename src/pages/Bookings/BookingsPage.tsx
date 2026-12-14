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

type Tab = "agenda" | "config";
type ConfigSection = "tipos" | "equipe" | "pagina";

const CONFIG_SECTIONS: { id: ConfigSection; label: string }[] = [
  { id: "tipos", label: "Tipos de agendamento" },
  { id: "equipe", label: "Equipe e horários" },
  { id: "pagina", label: "Página e link" },
];

/** AGENDAMENTOS COM CLIENTES — existe em todos os sistemas e não se mistura com a agenda interna de cada um. */
export default function BookingsPage() {
  const { user, isAdmin, tenant, segment } = useAuth();
  const canManage = isAdmin || user?.role === "manager";
  const [tab, setTab] = useState<Tab>("agenda");
  const [section, setSection] = useState<ConfigSection>("tipos");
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
    { id: "config", label: "Configurar", show: canManage },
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
          {tab === "config" && canManage && (
            <div className="space-y-4">
              <div className="inline-flex flex-wrap rounded-xl border border-ink-600 bg-ink-800 p-0.5" role="tablist" aria-label="Configurações de agendamentos">
                {CONFIG_SECTIONS.map((s) => (
                  <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${section === s.id ? "bg-steel text-on-diamond" : "text-mist-500 hover:text-mist-100"}`}>
                    {s.label}
                  </button>
                ))}
              </div>
              {section === "tipos" && <BookingServicesTab services={services} staff={staff} segment={segment.id} />}
              {section === "equipe" && <BookingStaffTab staff={staff} />}
              {section === "pagina" && <BookingPageTab config={config} exists={!!rawConfig} tenantId={getCurrentTenantId() || ""} services={services} staff={staff} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
