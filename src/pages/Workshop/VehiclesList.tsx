import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, Pill, SearchField } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { ClientService } from "../../services/ClientService";
import { ServiceOrderService } from "../../services/ServiceOrderService";
import { VehicleService, formatPlate, normalizePlate } from "../../services/VehicleService";
import { Client, ServiceOrder, SERVICE_ORDER_STATUS_LABELS, Vehicle } from "../../types";
import { dateBR } from "../../utils/dates";
import { brl } from "../../utils/segmentPayments";
import { SERVICE_ORDER_TONE } from "../../utils/statusTones";

import { errorMessage } from "../../utils/errors";
const FUELS = ["Flex", "Gasolina", "Etanol", "Diesel", "GNV", "Híbrido", "Elétrico"];
type Form = { clientId: string; plate: string; brand: string; model: string; year: string; color: string; fuel: string; km: string; chassis: string; notes: string };
const EMPTY: Form = { clientId: "", plate: "", brand: "", model: "", year: "", color: "", fuel: "", km: "", chassis: "", notes: "" };

export default function VehiclesList() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [toDelete, setToDelete] = useState<Vehicle | null>(null);
  const [historyOf, setHistoryOf] = useState<Vehicle | null>(null);
  const [history, setHistory] = useState<ServiceOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => VehicleService.subscribeAll(setVehicles), []);
  useEffect(() => ClientService.subscribeAll(setClients), []);
  useEffect(() => {
    if (!historyOf) return;
    return ServiceOrderService.subscribeBy("vehicleId", historyOf.id, setHistory);
  }, [historyOf]);

  useEffect(() => {
    const q = params.get("buscar");
    if (q) {
      setTerm(q);
      setParams({}, { replace: true });
    }
    if (params.get("novo") === "1" && can("vehicles", "create")) {
      openCreate(params.get("cliente") || "");
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const filtered = useMemo(() => VehicleService.search(vehicles, term), [vehicles, term]);

  function openCreate(clientId = "") {
    setEditing(null);
    setForm({ ...EMPTY, clientId });
    setError(null);
    setOpen(true);
  }
  function openEdit(v: Vehicle) {
    setEditing(v);
    setForm({ clientId: v.clientId, plate: v.plate, brand: v.brand, model: v.model, year: v.year || "", color: v.color || "", fuel: v.fuel || "", km: v.km ? String(v.km) : "", chassis: v.chassis || "", notes: v.notes || "" });
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const client = clients.find((c) => c.id === form.clientId);
    if (!client) return setError("Escolha o dono do veículo.");
    const plate = normalizePlate(form.plate);
    if (plate.length < 7) return setError("A placa precisa ter 7 caracteres (ex.: ABC1D23 ou ABC-1234).");
    if (!form.brand.trim() || !form.model.trim()) return setError("Informe a marca e o modelo.");
    if (vehicles.some((v) => v.plate === plate && v.id !== editing?.id)) return setError("Já existe um veículo cadastrado com essa placa.");
    setSaving(true);
    try {
      const data = {
        clientId: client.id, clientName: client.fullName, plate,
        brand: form.brand.trim(), model: form.model.trim(), year: form.year.trim(), color: form.color.trim(),
        fuel: form.fuel, km: form.km ? Number(form.km) : undefined, chassis: form.chassis.trim(), notes: form.notes,
      };
      if (editing) await VehicleService.update(editing.id, data);
      else await VehicleService.create(data);
      setOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!toDelete) return;
    try {
      await VehicleService.remove(toDelete.id);
    } catch (err: unknown) {
      alert(errorMessage(err) || "Não foi possível excluir.");
    }
    setToDelete(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Veículos" subtitle="Cada veículo com o dono e o histórico de serviços." icon="car">
        {can("vehicles", "create") && <button className="btn-primary" onClick={() => openCreate()}><span aria-hidden="true">+</span> Novo veículo</button>}
      </PageHeader>

      <SearchField value={term} onChange={setTerm} placeholder="Placa, modelo ou dono..." className="max-w-sm" />

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState icon="car" title={vehicles.length === 0 ? "Nenhum veículo cadastrado" : "Nenhum veículo encontrado"}
            text={vehicles.length === 0 ? "Cadastre o cliente primeiro e depois o veículo dele." : "Tente outro termo de busca."}
            action={vehicles.length === 0 && can("vehicles", "create") ? <button className="btn-primary" onClick={() => openCreate()}>Cadastrar veículo</button> : undefined} />
        ) : (
          <table className="table-shell">
            <thead><tr><th>Placa</th><th>Veículo</th><th>Dono</th><th>Km</th><th></th></tr></thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.id}>
                  <td><button className="font-mono font-bold tracking-wider text-mist-100 hover:text-steel" onClick={() => setHistoryOf(v)}>{formatPlate(v.plate)}</button></td>
                  <td>{v.brand} {v.model}<p className="text-xs text-mist-500">{[v.year, v.color, v.fuel].filter(Boolean).join(" · ")}</p></td>
                  <td>{v.clientName}</td>
                  <td>{v.km ? v.km.toLocaleString("pt-BR") : "—"}</td>
                  <td className="flex justify-end gap-2">
                    <button className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => setHistoryOf(v)}>Histórico</button>
                    {can("serviceOrders", "create") && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => navigate(`/ordens-de-servico?novo=1&veiculo=${v.id}`)}>Nova OS</button>}
                    {can("vehicles", "edit") && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(v)}>Editar</button>}
                    {can("vehicles", "delete") && <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToDelete(v)}>Excluir</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Editar veículo" : "Novo veículo"} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Dono (cliente) *" className="sm:col-span-2">
              <select required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                <option value="">Selecione...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
              </select>
              {clients.length === 0 && <p className="mt-1 text-xs text-warn">Cadastre um cliente em “Clientes” antes.</p>}
            </Field>
            <Field label="Placa *"><input required value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })} maxLength={8} placeholder="ABC1D23" autoCapitalize="characters" spellCheck={false} /></Field>
            <Field label="Quilometragem"><input type="number" min="0" value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value })} /></Field>
            <Field label="Marca *"><input required value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="Fiat" /></Field>
            <Field label="Modelo *"><input required value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Uno" /></Field>
            <Field label="Ano"><input value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} maxLength={9} placeholder="2012" /></Field>
            <Field label="Cor"><input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></Field>
            <Field label="Combustível">
              <select value={form.fuel} onChange={(e) => setForm({ ...form, fuel: e.target.value })}>
                <option value="">Não informado</option>
                {FUELS.map((f) => <option key={f}>{f}</option>)}
              </select>
            </Field>
            <Field label="Chassi"><input value={form.chassis} onChange={(e) => setForm({ ...form, chassis: e.target.value.toUpperCase() })} /></Field>
            <Field label="Observações" className="sm:col-span-2"><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn-primary" disabled={saving}>{saving ? "Salvando..." : "Salvar veículo"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyOf)} onClose={() => setHistoryOf(null)} title={historyOf ? `${formatPlate(historyOf.plate)} · ${historyOf.brand} ${historyOf.model}` : ""} wide>
        {history.length === 0 ? <p className="text-sm text-mist-500">Nenhuma ordem de serviço para este veículo.</p> : (
          <div className="card overflow-x-auto">
            <table className="table-shell">
              <thead><tr><th>OS</th><th>Entrada</th><th>Defeito relatado</th><th>Situação</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {history.map((o) => (
                  <tr key={o.id}><td className="font-semibold">{o.number}</td><td>{dateBR(o.entryDate)}</td><td className="max-w-[240px] truncate">{o.complaint}</td>
                    <td><Pill tone={SERVICE_ORDER_TONE[o.status]}>{SERVICE_ORDER_STATUS_LABELS[o.status]}</Pill></td><td className="text-right">{brl(o.totalValue)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={Boolean(toDelete)} title="Excluir veículo" message={`Excluir o veículo ${toDelete ? formatPlate(toDelete.plate) : ""}? Veículos com ordens de serviço não podem ser excluídos.`} onConfirm={remove} onCancel={() => setToDelete(null)} danger />
    </div>
  );
}
