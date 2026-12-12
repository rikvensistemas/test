import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Pill, SearchField } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { CatalogItemService } from "../../services/CatalogItemService";
import { ClientService } from "../../services/ClientService";
import { PartService } from "../../services/PartService";
import { OPEN_STATUSES, ServiceOrderService } from "../../services/ServiceOrderService";
import { StaffService } from "../../services/StaffService";
import { VehicleService, formatPlate } from "../../services/VehicleService";
import { CatalogItem, Client, Part, ServiceOrder, ServiceOrderStatus, SERVICE_ORDER_STATUS_LABELS, StaffMember, Vehicle } from "../../types";
import { dateBR, isOverdue } from "../../utils/dates";
import { brl } from "../../utils/segmentPayments";
import { SERVICE_ORDER_TONE } from "../../utils/statusTones";
import { ServiceOrderForm } from "./ServiceOrderForm";

type Filter = "abertas" | "todas" | ServiceOrderStatus;

export default function ServiceOrdersList() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [services, setServices] = useState<CatalogItem[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState<Filter>("abertas");
  const [form, setForm] = useState<{ order: ServiceOrder | null; initial?: { clientId?: string; vehicleId?: string } } | null>(null);

  useEffect(() => ServiceOrderService.subscribeAll(setOrders), []);
  useEffect(() => ClientService.subscribeAll(setClients), []);
  useEffect(() => VehicleService.subscribeAll(setVehicles), []);
  useEffect(() => StaffService.subscribeAll(setStaff), []);
  useEffect(() => CatalogItemService.subscribeAll(setServices), []);
  useEffect(() => PartService.subscribeAll(setParts), []);

  // Atalhos: ?novo=1[&cliente=ID][&veiculo=ID], ?status=..., ?os=ID
  useEffect(() => {
    const status = params.get("status") as Filter | null;
    if (status) setFilter(status);
    const q = params.get("buscar");
    if (q) {
      setTerm(q);
      setFilter("todas");
    }
    if (params.get("novo") === "1" && can("serviceOrders", "create")) {
      setForm({ order: null, initial: { clientId: params.get("cliente") || undefined, vehicleId: params.get("veiculo") || undefined } });
    }
    if (params.toString()) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { abertas: 0, todas: orders.length };
    orders.forEach((o) => {
      c[o.status] = (c[o.status] || 0) + 1;
      if (OPEN_STATUSES.includes(o.status)) c.abertas += 1;
    });
    return c;
  }, [orders]);

  const filtered = useMemo(() => {
    const base = orders.filter((o) => (filter === "todas" ? true : filter === "abertas" ? OPEN_STATUSES.includes(o.status) : o.status === filter));
    return ServiceOrderService.search(base, term);
  }, [orders, filter, term]);

  // Se a OS aberta mudar no banco (ex.: pagamento registrado), o formulário enxerga a versão nova.
  const liveOrder = form?.order ? orders.find((o) => o.id === form.order!.id) || form.order : null;

  const chips: [Filter, string][] = [["abertas", "Em aberto"], ...(Object.entries(SERVICE_ORDER_STATUS_LABELS) as [Filter, string][]), ["todas", "Todas"]];

  return (
    <div className="space-y-5">
      <PageHeader title="Ordens de serviço" subtitle="Da entrada do veículo à entrega, com peças, mão de obra e pagamento." icon="clipboardCheck">
        {can("serviceOrders", "create") && <button className="btn-primary" onClick={() => setForm({ order: null })}><span aria-hidden="true">+</span> Nova OS</button>}
      </PageHeader>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar por situação">
        {chips.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${filter === id ? "border-steel bg-steel/10 text-mist-100" : "border-ink-600 text-mist-500 hover:border-ink-500 hover:text-mist-100"}`}>
            {label} <span className="ml-1 text-mist-500">{counts[id] || 0}</span>
          </button>
        ))}
      </div>

      <SearchField value={term} onChange={setTerm} placeholder="Nº da OS, placa, cliente ou defeito..." className="max-w-md" />

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState icon="clipboardCheck" title={orders.length === 0 ? "Nenhuma ordem de serviço" : "Nenhuma OS neste filtro"}
            text={orders.length === 0 ? "Abra a primeira OS quando um veículo entrar na oficina." : "Mude o filtro ou a busca."}
            action={orders.length === 0 && can("serviceOrders", "create") ? <button className="btn-primary" onClick={() => setForm({ order: null })}>Abrir OS</button> : undefined} />
        ) : (
          <table className="table-shell">
            <thead><tr><th>OS</th><th>Cliente / veículo</th><th>Situação</th><th>Previsão</th><th className="text-right">Total</th><th className="text-right">Falta</th></tr></thead>
            <tbody>
              {filtered.map((o) => {
                const late = o.expectedDate && OPEN_STATUSES.includes(o.status) && isOverdue(o.expectedDate);
                return (
                  <tr key={o.id} className="cursor-pointer" onClick={() => setForm({ order: o })}>
                    <td><span className="font-semibold text-mist-100">{o.number}</span><p className="text-xs text-mist-500">{dateBR(o.entryDate)}</p></td>
                    <td>{o.clientName}<p className="text-xs text-mist-500"><span className="font-mono">{formatPlate(o.vehiclePlate)}</span> · {o.vehicleDesc}</p></td>
                    <td><Pill tone={SERVICE_ORDER_TONE[o.status]}>{SERVICE_ORDER_STATUS_LABELS[o.status]}</Pill></td>
                    <td className={late ? "font-semibold text-danger" : ""}>{o.expectedDate ? dateBR(o.expectedDate) : "—"}{late && <span className="block text-[11px]">atrasada</span>}</td>
                    <td className="text-right">{brl(o.totalValue)}</td>
                    <td className={`text-right ${o.status !== "cancelado" && o.openValue > 0 ? "text-warn" : "text-mist-700"}`}>{o.status !== "cancelado" && o.openValue > 0 ? brl(o.openValue) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {form && (
        <ServiceOrderForm key={liveOrder?.id || "nova"} order={liveOrder} initial={form.initial} clients={clients} vehicles={vehicles} staff={staff} services={services} parts={parts} onClose={() => setForm(null)} />
      )}
    </div>
  );
}
