import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useProductSales } from "../hooks/useProductSales";
import { useSegmentPayments } from "../hooks/useSegmentPayments";
import { PartService } from "../services/PartService";
import { StoreProductService } from "../services/StoreProductService";
import { OPEN_STATUSES } from "../services/ServiceOrderService";
import { formatPlate } from "../services/VehicleService";
import { Part, StoreProduct } from "../types";
import { isOverdue, todayYMD } from "../utils/dates";
import { brl } from "../utils/segmentPayments";

interface Alert {
  id: string;
  text: string;
  tone: "warn" | "danger" | "steel";
  to: string;
}

const TONE = { warn: "text-warn", danger: "text-danger", steel: "text-steel" } as const;

/** Sino de avisos da clínica (consultas de hoje) e da oficina (atrasos e estoque baixo). */
export function SegmentNotifications() {
  const navigate = useNavigate();
  const { segment } = useAuth();
  const extraProducts = useProductSales().enabled && segment.id !== "loja";
  const { appointments, orders, sales } = useSegmentPayments(segment.id);
  const [parts, setParts] = useState<Part[]>([]);
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (segment.id === "oficina") return PartService.subscribeAll(setParts);
    if (segment.id === "loja") return StoreProductService.subscribeAll(setStoreProducts);
  }, [segment.id]);
  useEffect(() => {
    if (extraProducts) return StoreProductService.subscribeAll(setStoreProducts);
  }, [extraProducts]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const alerts = useMemo<Alert[]>(() => {
    const list: Alert[] = [];
    const today = todayYMD();
    if (segment.id === "clinica") {
      appointments.forEach((a) => {
        if (a.date === today && (a.status === "agendado" || a.status === "confirmado")) list.push({ id: `a-${a.id}`, text: `${a.time} — ${a.patientName} (${a.serviceName})`, tone: "steel", to: "/consultas" });
        if (a.status === "concluido" && (a.price || 0) - (a.discount || 0) - (a.amountPaid || 0) > 0.009)
          list.push({ id: `p-${a.id}`, text: `Pagamento pendente — ${a.patientName} (${brl(a.price - (a.discount || 0) - (a.amountPaid || 0))})`, tone: "warn", to: `/consultas?data=${a.date}` });
      });
    } else if (segment.id === "loja") {
      sales.forEach((s) => {
        if (s.status !== "cancelada" && s.openValue > 0.009) list.push({ id: `f-${s.id}`, text: `A receber — ${s.clientName} (${brl(s.openValue)}) · ${s.number}`, tone: "warn", to: `/vendas?buscar=${encodeURIComponent(s.number)}` });
      });
      storeProducts
        .filter((p) => p.active !== false && StoreProductService.isLow(p))
        .forEach((p) => list.push({ id: `e-${p.id}`, text: `${p.quantity <= 0 ? "Sem estoque" : "Estoque baixo"} — ${p.name} (${p.quantity})`, tone: p.quantity <= 0 ? "danger" : "warn", to: "/produtos?baixo=1" }));
    } else {
      orders.forEach((o) => {
        if (OPEN_STATUSES.includes(o.status) && o.expectedDate && isOverdue(o.expectedDate)) list.push({ id: `l-${o.id}`, text: `OS atrasada — ${o.number} · ${formatPlate(o.vehiclePlate)}`, tone: "danger", to: "/ordens-de-servico" });
        if (o.status === "pronto") list.push({ id: `r-${o.id}`, text: `Pronta para retirada — ${o.clientName} (${formatPlate(o.vehiclePlate)})`, tone: "steel", to: "/ordens-de-servico?status=pronto" });
        if ((o.status === "pronto" || o.status === "entregue") && o.openValue > 0.009) list.push({ id: `o-${o.id}`, text: `Pagamento pendente — ${o.clientName} (${brl(o.openValue)})`, tone: "warn", to: "/ordens-de-servico" });
      });
      parts.filter(PartService.isLow).forEach((p) => list.push({ id: `s-${p.id}`, text: `Estoque baixo — ${p.name} (${p.quantity})`, tone: "warn", to: "/pecas?baixo=1" }));
    }
    if (extraProducts) {
      sales.forEach((s) => {
        if (s.status !== "cancelada" && s.openValue > 0.009) list.push({ id: `f-${s.id}`, text: `A receber (produtos) — ${s.clientName} (${brl(s.openValue)}) · ${s.number}`, tone: "warn", to: `/vendas?buscar=${encodeURIComponent(s.number)}` });
      });
      storeProducts
        .filter((p) => p.active !== false && StoreProductService.isLow(p))
        .forEach((p) => list.push({ id: `e-${p.id}`, text: `${p.quantity <= 0 ? "Sem estoque" : "Estoque baixo"} — ${p.name} (${p.quantity})`, tone: p.quantity <= 0 ? "danger" : "warn", to: "/produtos?baixo=1" }));
    }
    return list;
  }, [segment.id, extraProducts, appointments, orders, sales, parts, storeProducts]);

  return (
    <div ref={boxRef} className="relative">
      <button className="relative btn-ghost !px-2.5 !py-2" onClick={() => setOpen((o) => !o)} title="Notificações" aria-label="Notificações">
        🔔
        {alerts.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-danger text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">{alerts.length > 9 ? "9+" : alerts.length}</span>
        )}
      </button>
      {open && (
        <div className="absolute top-full right-0 mt-1 card w-80 max-h-96 overflow-y-auto p-2 z-40 shadow-xl">
          <p className="text-[10px] uppercase tracking-wide text-mist-700 px-2 mb-1">Notificações</p>
          {alerts.length === 0 && <p className="text-sm text-mist-500 px-2 py-3">Tudo em dia — nenhum alerta no momento.</p>}
          {alerts.map((a) => (
            <button key={a.id} className="w-full text-left px-2 py-2 rounded-lg hover:bg-ink-700 text-xs border-b border-ink-700/60 last:border-0" onClick={() => { setOpen(false); navigate(a.to); }}>
              <span className={TONE[a.tone]}>{a.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
