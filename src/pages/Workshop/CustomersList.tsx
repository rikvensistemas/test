import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, Pill, SearchField, phoneOrDash } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { ClientService } from "../../services/ClientService";
import { ServiceOrderService } from "../../services/ServiceOrderService";
import { SaleService } from "../../services/SaleService";
import { VehicleService, formatPlate } from "../../services/VehicleService";
import { Client, Sale, ServiceOrder, SERVICE_ORDER_STATUS_LABELS, Vehicle } from "../../types";
import { dateBR } from "../../utils/dates";
import { brl } from "../../utils/segmentPayments";
import { SERVICE_ORDER_TONE } from "../../utils/statusTones";
import { useNavigate } from "react-router-dom";

import { errorMessage } from "../../utils/errors";
type Form = { fullName: string; cpf: string; phone: string; whatsapp: string; email: string; city: string; neighborhood: string; address: string; notes: string };
const EMPTY: Form = { fullName: "", cpf: "", phone: "", whatsapp: "", email: "", city: "", neighborhood: "", address: "", notes: "" };

/** Clientes da oficina e da loja: cadastro enxuto + histórico (veículos e OS na oficina; compras na loja). */
export default function CustomersList() {
  const navigate = useNavigate();
  const { can, segment } = useAuth();
  const isStore = segment.id === "loja";
  const [params, setParams] = useSearchParams();
  const [clients, setClients] = useState<Client[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [toDelete, setToDelete] = useState<Client | null>(null);
  const [historyOf, setHistoryOf] = useState<Client | null>(null);
  const [history, setHistory] = useState<ServiceOrder[]>([]);
  const [purchases, setPurchases] = useState<Sale[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => ClientService.subscribeAll(setClients), []);
  useEffect(() => {
    if (!isStore) return VehicleService.subscribeAll(setVehicles);
  }, [isStore]);
  useEffect(() => {
    if (!historyOf) return;
    if (isStore) return SaleService.subscribeByClient(historyOf.id, setPurchases);
    return ServiceOrderService.subscribeBy("clientId", historyOf.id, setHistory);
  }, [historyOf, isStore]);

  useEffect(() => {
    const q = params.get("buscar");
    if (q) {
      setTerm(q);
      setParams({}, { replace: true });
    }
    if (params.get("novo") === "1" && can("clients", "create")) {
      openCreate();
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const filtered = useMemo(() => ClientService.search(clients, term), [clients, term]);
  const vehiclesOf = (id: string) => vehicles.filter((v) => v.clientId === id);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setOpen(true);
  }
  function openEdit(c: Client) {
    setEditing(c);
    setForm({
      fullName: c.fullName, cpf: c.cpf || "", phone: c.phone || "", whatsapp: c.whatsapp || "", email: c.email || "",
      city: c.city || "", neighborhood: c.neighborhood || "", address: c.address || "", notes: c.notes || "",
    });
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim()) return setError("Informe o nome do cliente.");
    if (!form.phone.trim()) return setError("Informe um telefone para contato.");
    setSaving(true);
    try {
      if (editing) {
        await ClientService.update(editing.id, form);
      } else {
        await ClientService.create({ ...form, cep: "", availableCredit: 0 });
      }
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
      await ClientService.remove(toDelete.id);
    } catch (err: unknown) {
      alert(errorMessage(err) || "Não foi possível excluir.");
    }
    setToDelete(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Clientes" subtitle={isStore ? "Quem compra na loja, inclusive no fiado." : "Quem traz os veículos para a oficina."} icon="users">
        {can("clients", "create") && (
          <button className="btn-primary" onClick={openCreate}>
            <span aria-hidden="true">+</span> Novo cliente
          </button>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchField value={term} onChange={setTerm} placeholder="Nome, CPF/CNPJ ou telefone..." className="w-full max-w-sm" />
        <span className="text-sm text-mist-500">{filtered.length} de {clients.length} cliente(s)</span>
      </div>

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState
            icon="users"
            title={clients.length === 0 ? "Nenhum cliente cadastrado" : "Nenhum cliente encontrado"}
            text={clients.length === 0 ? (isStore ? "Cadastre clientes para registrar compras e vendas fiado." : "Cadastre o primeiro cliente e depois os veículos dele.") : "Tente outro termo de busca."}
            action={clients.length === 0 && can("clients", "create") ? <button className="btn-primary" onClick={openCreate}>Cadastrar cliente</button> : undefined}
          />
        ) : (
          <table className="table-shell">
            <thead>
              <tr><th>Cliente</th><th>Telefone</th>{!isStore && <th>Veículos</th>}<th></th></tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const vs = vehiclesOf(c.id);
                return (
                  <tr key={c.id}>
                    <td>
                      <button className="text-left font-semibold text-mist-100 hover:text-steel" onClick={() => setHistoryOf(c)}>{c.fullName}</button>
                      {c.city && <p className="text-xs text-mist-500">{c.city}</p>}
                    </td>
                    <td>{phoneOrDash(c.phone)}</td>
                    {!isStore && <td>
                      {vs.length === 0 ? <span className="text-mist-700">—</span> : (
                        <span className="flex flex-wrap gap-1">{vs.slice(0, 3).map((v) => <Pill key={v.id}>{formatPlate(v.plate)}</Pill>)}{vs.length > 3 && <Pill>+{vs.length - 3}</Pill>}</span>
                      )}
                    </td>}
                    <td className="flex justify-end gap-2">
                      <button className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => setHistoryOf(c)}>Histórico</button>
                      {can("clients", "edit") && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(c)}>Editar</button>}
                      {can("clients", "delete") && <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToDelete(c)}>Excluir</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Editar cliente" : "Novo cliente"} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome completo *" className="sm:col-span-2"><input required autoFocus value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
            <Field label="Telefone *"><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="WhatsApp"><input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} /></Field>
            <Field label="CPF / CNPJ"><input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} inputMode="numeric" /></Field>
            <Field label="E-mail"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Cidade"><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
            <Field label="Bairro"><input value={form.neighborhood} onChange={(e) => setForm({ ...form, neighborhood: e.target.value })} /></Field>
            <Field label="Endereço" className="sm:col-span-2"><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            <Field label="Observações" className="sm:col-span-2"><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn-primary" disabled={saving}>{saving ? "Salvando..." : "Salvar cliente"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyOf)} onClose={() => setHistoryOf(null)} title={historyOf?.fullName || ""} wide>
        {historyOf && isStore && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display text-lg">Compras</h3>
              {can("sales", "create") && <button className="btn-primary !py-1 text-xs" onClick={() => navigate("/vendas?nova=1")}>+ Nova venda</button>}
            </div>
            {purchases.length === 0 ? <p className="text-sm text-mist-500">Nenhuma compra ainda.</p> : (
              <div className="card overflow-x-auto">
                <table className="table-shell">
                  <thead><tr><th>Venda</th><th>Data</th><th>Situação</th><th className="text-right">Total</th></tr></thead>
                  <tbody>
                    {purchases.map((s) => (
                      <tr key={s.id}>
                        <td className="font-semibold">{s.number}</td><td>{dateBR(s.date)}</td>
                        <td>{s.status === "cancelada" ? <Pill tone="danger">Cancelada</Pill> : s.openValue > 0.009 ? <Pill tone="warn">Falta {brl(s.openValue)}</Pill> : <Pill tone="success">Paga</Pill>}</td>
                        <td className="text-right">{brl(s.totalValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {historyOf && !isStore && (
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-lg">Veículos</h3>
                {can("vehicles", "create") && <button className="btn-secondary !py-1 text-xs" onClick={() => navigate(`/veiculos?novo=1&cliente=${historyOf.id}`)}>+ Novo veículo</button>}
              </div>
              {vehiclesOf(historyOf.id).length === 0 ? <p className="text-sm text-mist-500">Nenhum veículo cadastrado.</p> : (
                <ul className="flex flex-wrap gap-2">
                  {vehiclesOf(historyOf.id).map((v) => <li key={v.id} className="rounded-xl border border-ink-600 bg-ink-700/40 px-3 py-2 text-sm"><b>{formatPlate(v.plate)}</b> · {v.brand} {v.model}</li>)}
                </ul>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-lg">Ordens de serviço</h3>
                {can("serviceOrders", "create") && <button className="btn-primary !py-1 text-xs" onClick={() => navigate(`/ordens-de-servico?novo=1&cliente=${historyOf.id}`)}>+ Nova OS</button>}
              </div>
              {history.length === 0 ? <p className="text-sm text-mist-500">Nenhuma ordem de serviço ainda.</p> : (
                <div className="card overflow-x-auto">
                  <table className="table-shell">
                    <thead><tr><th>OS</th><th>Data</th><th>Veículo</th><th>Situação</th><th className="text-right">Total</th></tr></thead>
                    <tbody>
                      {history.map((o) => (
                        <tr key={o.id}>
                          <td className="font-semibold">{o.number}</td><td>{dateBR(o.entryDate)}</td><td>{formatPlate(o.vehiclePlate)}</td>
                          <td><Pill tone={SERVICE_ORDER_TONE[o.status]}>{SERVICE_ORDER_STATUS_LABELS[o.status]}</Pill></td>
                          <td className="text-right">{brl(o.totalValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={Boolean(toDelete)} title="Excluir cliente" message={`Excluir ${toDelete?.fullName}? Clientes com ${isStore ? "vendas registradas" : "veículos ou ordens de serviço"} não podem ser excluídos.`} onConfirm={remove} onCancel={() => setToDelete(null)} danger />
    </div>
  );
}
