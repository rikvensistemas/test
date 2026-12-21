import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useProductSales } from "../hooks/useProductSales";
import { AppointmentService } from "../services/AppointmentService";
import { ClientService } from "../services/ClientService";
import { PatientService } from "../services/PatientService";
import { ServiceOrderService } from "../services/ServiceOrderService";
import { VehicleService, formatPlate } from "../services/VehicleService";
import { SaleService } from "../services/SaleService";
import { StoreProductService } from "../services/StoreProductService";
import { Appointment, Client, Patient, Sale, ServiceOrder, StoreProduct, Vehicle } from "../types";
import { dateBR } from "../utils/dates";

interface Hit {
  id: string;
  title: string;
  hint?: string;
  to: string;
}
interface Group {
  label: string;
  hits: Hit[];
}

/** Busca do topo para clínica e oficina (a de locação continua sendo a GlobalSearch). */
export function SegmentSearch() {
  const navigate = useNavigate();
  const { segment, can } = useAuth();
  const isClinic = segment.id === "clinica";
  const isStore = segment.id === "loja";
  // Clínica/oficina que também vendem produtos: a busca inclui produtos e vendas.
  const extraProducts = useProductSales().enabled && !isStore;

  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>([]);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Só lê o banco quando alguém realmente pesquisa.
  const [active, setActive] = useState(false);
  if (!active && term.trim().length >= 2) setActive(true);

  useEffect(() => {
    if (!active || !extraProducts) return;
    const a = SaleService.subscribeAll(setSales);
    const b = StoreProductService.subscribeAll(setStoreProducts);
    return () => {
      a();
      b();
    };
  }, [active, extraProducts]);

  useEffect(() => {
    if (!active) return;
    if (isClinic) {
      const u1 = PatientService.subscribeAll(setPatients);
      const u2 = AppointmentService.subscribeAll(setAppointments);
      return () => {
        u1();
        u2();
      };
    }
    if (isStore) {
      const s1 = ClientService.subscribeAll(setClients);
      const s2 = SaleService.subscribeAll(setSales);
      const s3 = StoreProductService.subscribeAll(setStoreProducts);
      return () => {
        s1();
        s2();
        s3();
      };
    }
    const u1 = ClientService.subscribeAll(setClients);
    const u2 = VehicleService.subscribeAll(setVehicles);
    const u3 = ServiceOrderService.subscribeAll(setOrders);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [active, isClinic, isStore]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const groups = useMemo<Group[]>(() => {
    if (term.trim().length < 2) return [];
    const q = encodeURIComponent(term.trim());
    const out: Group[] = [];
    if (isClinic) {
      if (can("patients", "view")) {
        out.push({
          label: "Pacientes",
          hits: PatientService.search(patients, term).slice(0, 5).map((p) => ({ id: p.id, title: p.fullName, hint: p.phone, to: `/pacientes?paciente=${p.id}` })),
        });
      }
      if (can("appointments", "view")) {
        const t = term.trim().toLowerCase();
        out.push({
          label: "Consultas",
          hits: appointments
            .filter((a) => a.patientName.toLowerCase().includes(t))
            .slice(0, 4)
            .map((a) => ({ id: a.id, title: a.patientName, hint: `${dateBR(a.date)} ${a.time}`, to: `/consultas?data=${a.date}` })),
        });
      }
    } else if (isStore) {
      if (can("sales", "view")) {
        out.push({
          label: "Vendas",
          hits: SaleService.search(sales, term).slice(0, 5).map((s) => ({ id: s.id, title: s.number, hint: `${s.clientName} · ${dateBR(s.date)}`, to: `/vendas?buscar=${encodeURIComponent(s.number)}` })),
        });
      }
      if (can("storeProducts", "view")) {
        out.push({
          label: "Produtos",
          hits: StoreProductService.search(storeProducts, term).slice(0, 5).map((p) => ({ id: p.id, title: p.name, hint: p.code, to: "/produtos" })),
        });
      }
      if (can("clients", "view")) {
        out.push({
          label: "Clientes",
          hits: ClientService.search(clients, term).slice(0, 5).map((c) => ({ id: c.id, title: c.fullName, hint: c.phone, to: `/clientes?buscar=${encodeURIComponent(c.fullName)}` })),
        });
      }
    } else {
      if (can("serviceOrders", "view")) {
        out.push({
          label: "Ordens de serviço",
          hits: ServiceOrderService.search(orders, term).slice(0, 5).map((o) => ({ id: o.id, title: o.number, hint: `${o.clientName} · ${formatPlate(o.vehiclePlate)}`, to: `/ordens-de-servico?buscar=${encodeURIComponent(o.number)}` })),
        });
      }
      if (can("vehicles", "view")) {
        out.push({
          label: "Veículos",
          hits: VehicleService.search(vehicles, term).slice(0, 5).map((v) => ({ id: v.id, title: formatPlate(v.plate), hint: `${v.brand} ${v.model} · ${v.clientName}`, to: `/veiculos?buscar=${encodeURIComponent(v.plate)}` })),
        });
      }
      if (can("clients", "view")) {
        out.push({
          label: "Clientes",
          hits: ClientService.search(clients, term).slice(0, 5).map((c) => ({ id: c.id, title: c.fullName, hint: c.phone, to: `/clientes?buscar=${encodeURIComponent(c.fullName)}` })),
        });
      }
    }
    if (extraProducts) {
      if (can("storeProducts", "view")) {
        out.push({ label: "Produtos", hits: StoreProductService.search(storeProducts, term).slice(0, 5).map((p) => ({ id: p.id, title: p.name, hint: p.code, to: `/produtos?buscar=${encodeURIComponent(p.code || p.name)}` })) });
      }
      if (can("sales", "view")) {
        out.push({ label: "Vendas de produtos", hits: SaleService.search(sales, term).slice(0, 4).map((s) => ({ id: s.id, title: s.number, hint: `${s.clientName} · ${dateBR(s.date)}`, to: `/vendas?buscar=${encodeURIComponent(s.number)}` })) });
      }
    }
    void q;
    return out.filter((g) => g.hits.length > 0);
  }, [term, isClinic, isStore, extraProducts, patients, appointments, clients, vehicles, orders, sales, storeProducts, can]);

  function go(to: string) {
    setOpen(false);
    setTerm("");
    navigate(to);
  }

  return (
    <div ref={boxRef} className="relative max-w-md w-full min-w-0 flex-1">
      <input
        placeholder={isClinic ? "Pesquisar paciente ou consulta..." : isStore ? "Pesquisar produto, venda ou cliente..." : "Pesquisar placa, cliente ou OS..."}
        value={term}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        aria-label="Pesquisa geral"
      />
      {open && term.trim().length >= 2 && (
        <div className="absolute top-full mt-1 left-0 right-0 card p-2 max-h-96 overflow-y-auto z-40 shadow-xl">
          {groups.length === 0 && <p className="text-xs text-mist-500 px-2 py-2">Nenhum resultado para "{term}".</p>}
          {groups.map((g) => (
            <div key={g.label} className="mb-2 last:mb-0">
              <p className="text-[10px] uppercase tracking-wide text-mist-700 px-2 mb-1">{g.label}</p>
              {g.hits.map((h) => (
                <button key={h.id} className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-ink-700 text-sm" onClick={() => go(h.to)}>
                  {h.title} {h.hint && <span className="text-mist-500 text-xs">— {h.hint}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
