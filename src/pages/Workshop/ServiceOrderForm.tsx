import React, { useEffect, useMemo, useState } from "react";
import { NfseBox } from "../Central/NfseBox";
import { useNavigate } from "react-router-dom";
import { Modal } from "../../components/Modal";
import { Field, Notice, Pill } from "../../components/ui";
import { ScanSearchField, beep } from "../../components/BarcodeScanner";
import { useBarcodeWedge } from "../../hooks/useBarcodeWedge";
import { findByCode, normalizeCode } from "../../utils/barcode";
import { useAuth } from "../../hooks/useAuth";
import { openPrintWindow } from "../../services/DocumentService";
import { buildServiceOrderHtml } from "../../services/ServiceOrderDocument";
import { SettingsService } from "../../services/SettingsService";
import { ServiceOrderService, STOCK_STATUSES } from "../../services/ServiceOrderService";
import { formatPlate } from "../../services/VehicleService";
import {
  Client,
  CatalogItem,
  CompanySettings,
  Part,
  PAYMENT_METHOD_LABELS,
  SegmentPaymentMethod,
  ServiceOrder,
  ServiceOrderItem,
  ServiceOrderStatus,
  SERVICE_ORDER_STATUS_LABELS,
  StaffMember,
  Vehicle,
} from "../../types";
import { todayYMD } from "../../utils/dates";
import { brl, newPaymentId, round2, SEGMENT_PAYMENT_METHODS } from "../../utils/segmentPayments";
import { itemsTotal, orderTotals, partsTotal, servicesTotal } from "../../utils/serviceOrderTotals";
import { SERVICE_ORDER_TONE } from "../../utils/statusTones";

import { errorMessage } from "../../utils/errors";
interface Props {
  /** OS existente (edição) ou null (nova). */
  order: ServiceOrder | null;
  /** Pré-preenchimento de uma OS nova (vindo de Veículos / Clientes). */
  initial?: { clientId?: string; vehicleId?: string };
  clients: Client[];
  vehicles: Vehicle[];
  staff: StaffMember[];
  services: CatalogItem[];
  parts: Part[];
  onClose: () => void;
}

export function ServiceOrderForm({ order, initial, clients, vehicles, staff, services, parts, onClose }: Props) {
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const [company, setCompany] = useState<CompanySettings | null>(null);
  useEffect(() => SettingsService.subscribeCompany(setCompany), []);

  const initialVehicle = vehicles.find((v) => v.id === initial?.vehicleId);
  const [clientId, setClientId] = useState(order?.clientId || initialVehicle?.clientId || initial?.clientId || "");
  const [vehicleId, setVehicleId] = useState(order?.vehicleId || initialVehicle?.id || "");
  const [km, setKm] = useState(order?.km ? String(order.km) : initialVehicle?.km ? String(initialVehicle.km) : "");
  const [complaint, setComplaint] = useState(order?.complaint || "");
  const [diagnosis, setDiagnosis] = useState(order?.diagnosis || "");
  const [staffId, setStaffId] = useState(order?.staffId || "");
  const [status, setStatus] = useState<ServiceOrderStatus>(order?.status || "orcamento");
  const [entryDate, setEntryDate] = useState(order?.entryDate || todayYMD());
  const [expectedDate, setExpectedDate] = useState(order?.expectedDate || "");
  const [items, setItems] = useState<ServiceOrderItem[]>(order?.items || []);
  const [discount, setDiscount] = useState(order?.discount || 0);
  const [internalNotes, setInternalNotes] = useState(order?.internalNotes || "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [partCode, setPartCode] = useState("");
  const [partMsg, setPartMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  // Pagamento (só depois de a OS existir)
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<SegmentPaymentMethod>("pix");

  const canEdit = order ? can("serviceOrders", "edit") : can("serviceOrders", "create");
  const locked = order?.status === "entregue" || order?.status === "cancelado";
  const readOnly = !canEdit;

  const clientVehicles = useMemo(() => vehicles.filter((v) => v.clientId === clientId), [vehicles, clientId]);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const { totalValue } = orderTotals(items, discount, order?.amountPaid || 0);
  const paid = order?.amountPaid || 0;
  const open = round2(totalValue - paid);

  /** Quanto tem de cada peça para esta OS (se ela já baixou o estoque, o que ela já usa conta como disponível). */
  function available(partId: string) {
    const p = parts.find((x) => x.id === partId);
    if (!p) return 0;
    const already = order?.stockDeducted ? order.items.filter((i) => i.kind === "peca" && i.refId === partId).reduce((s, i) => s + i.quantity, 0) : 0;
    return p.quantity + already;
  }
  const usedOf = (partId: string) => items.filter((i) => i.kind === "peca" && i.refId === partId).reduce((s, i) => s + (Number(i.quantity) || 0), 0);

  const stockProblems = items.filter((i) => i.kind === "peca" && i.refId && usedOf(i.refId) > available(i.refId));

  function addFromCatalog(kind: "servico" | "peca", id: string) {
    if (!id) return;
    if (kind === "servico") {
      const s = services.find((x) => x.id === id);
      if (s) setItems([...items, { kind, refId: s.id, name: s.name, quantity: 1, unitValue: s.price }]);
    } else {
      const p = parts.find((x) => x.id === id);
      if (p) setItems([...items, { kind, refId: p.id, name: p.name, quantity: 1, unitValue: p.saleValue }]);
    }
  }
  /** Bipou (ou leu com a câmera) o código de uma peça: entra na OS; bipar de novo soma mais uma. */
  function addPartByCode(raw: string) {
    const code = normalizeCode(raw);
    if (!code) return;
    const hit = findByCode(parts, code, (p) => [p.code]);
    setPartCode("");
    if (!hit) {
      beep(false);
      setPartMsg({ tone: "danger", text: `Código ${code} não está cadastrado em Peças.` });
      return;
    }
    beep(true);
    setItems((prev) => {
      const i = prev.findIndex((x) => x.kind === "peca" && x.refId === hit.id);
      if (i >= 0) return prev.map((x, k) => (k === i ? { ...x, quantity: (Number(x.quantity) || 0) + 1 } : x));
      return [...prev, { kind: "peca", refId: hit.id, name: hit.name, quantity: 1, unitValue: hit.saleValue }];
    });
    setPartMsg({ tone: "success", text: `${hit.name} adicionada.` });
  }
  // Bipador com o cursor fora dos campos.
  useBarcodeWedge(addPartByCode, !readOnly && !locked);
  const addBlank = (kind: "servico" | "peca") => setItems([...items, { kind, name: "", quantity: 1, unitValue: 0 }]);
  const updateItem = (idx: number, patch: Partial<ServiceOrderItem>) => setItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  const removeItem = (idx: number) => setItems(items.filter((_, i) => i !== idx));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const client = clients.find((c) => c.id === clientId);
    if (!client) return setError("Escolha o cliente.");
    if (!vehicle) return setError("Escolha o veículo.");
    if (!complaint.trim()) return setError("Descreva o defeito relatado pelo cliente.");
    if (items.some((i) => !i.name.trim())) return setError("Preencha a descrição de todos os itens ou remova os vazios.");
    if (items.some((i) => !(Number(i.quantity) > 0))) return setError("A quantidade de cada item precisa ser maior que zero.");
    if (discount < 0 || discount > itemsTotal(items)) return setError("O desconto não pode ser negativo nem maior que o total dos itens.");
    if (STOCK_STATUSES.includes(status) && stockProblems.length > 0 && !window.confirm(`Estoque insuficiente para: ${[...new Set(stockProblems.map((i) => i.name))].join(", ")}.\n\nSalvar mesmo assim? O estoque ficará negativo.`)) return;

    const person = staff.find((s) => s.id === staffId);
    setSaving(true);
    try {
      const draft = {
        clientId: client.id,
        clientName: client.fullName,
        clientPhone: client.phone,
        vehicleId: vehicle.id,
        vehiclePlate: vehicle.plate,
        vehicleDesc: [`${vehicle.brand} ${vehicle.model}`, vehicle.year, vehicle.color].filter(Boolean).join(" · "),
        km: km ? Number(km) : undefined,
        complaint: complaint.trim(),
        diagnosis: diagnosis.trim(),
        staffId: person?.id || "",
        staffName: person?.name || "",
        items: items.map((i) => ({ ...i, name: i.name.trim(), quantity: Number(i.quantity), unitValue: Number(i.unitValue) || 0 })),
        discount: Number(discount) || 0,
        status,
        entryDate,
        expectedDate: expectedDate || "",
        internalNotes,
      };
      if (order) await ServiceOrderService.save(order, draft);
      else await ServiceOrderService.create(draft);
      onClose();
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar a ordem de serviço.");
    } finally {
      setSaving(false);
    }
  }

  async function addPayment() {
    if (!order || payAmount <= 0) return;
    await ServiceOrderService.addPayment(order, { id: newPaymentId(), date: todayYMD(), amount: round2(payAmount), method: payMethod, registeredByName: user?.name });
    setPayAmount(Math.max(0, round2(open - payAmount)));
  }

  function print() {
    if (!order) return;
    openPrintWindow(buildServiceOrderHtml({ ...order, items, discount, totalValue, openValue: open }, company), `${order.number}`);
  }

  const renderItems = (kind: "servico" | "peca") => {
    const rows = items.map((it, idx) => ({ it, idx })).filter((r) => r.it.kind === kind);
    const isPart = kind === "peca";
    return (
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg text-mist-100">{isPart ? "Peças" : "Serviços (mão de obra)"}</h3>
          {!readOnly && !locked && (
            <div className="flex flex-wrap items-center gap-2">
              {isPart && <ScanSearchField value={partCode} onChange={(v) => { setPartCode(v); setPartMsg(null); }} onSubmitCode={addPartByCode} placeholder="Bipar código da peça..." className="w-52" />}
              <select className="!w-auto !py-1.5 text-xs" value="" onChange={(e) => addFromCatalog(kind, e.target.value)} aria-label={isPart ? "Adicionar peça do estoque" : "Adicionar serviço do catálogo"}>
                <option value="">{isPart ? "+ Peça do estoque" : "+ Serviço cadastrado"}</option>
                {isPart
                  ? parts.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.quantity} em estoque)</option>)
                  : services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name} — {brl(s.price)}</option>)}
              </select>
              <button type="button" className="btn-ghost !py-1 text-xs" onClick={() => addBlank(kind)}>+ Item avulso</button>
            </div>
          )}
        </div>
        {isPart && partMsg && <div className="mb-2"><Notice tone={partMsg.tone}>{partMsg.text}</Notice></div>}
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-ink-600 px-3 py-3 text-sm text-mist-500">{isPart ? "Nenhuma peça nesta OS." : "Nenhum serviço nesta OS."}</p>
        ) : (
          <ul className="space-y-2">
            {rows.map(({ it, idx }) => {
              const short = isPart && it.refId && usedOf(it.refId) > available(it.refId);
              return (
                <li key={idx} className="grid grid-cols-[1fr_70px_100px_auto] items-center gap-2 max-sm:grid-cols-2">
                  <input aria-label="Descrição" disabled={readOnly || locked} value={it.name} onChange={(e) => updateItem(idx, { name: e.target.value })} placeholder="Descrição" className="max-sm:col-span-2" />
                  <input aria-label="Quantidade" type="number" min="1" step="1" disabled={readOnly || locked} value={it.quantity} onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })} />
                  <input aria-label="Valor unitário" type="number" min="0" step="0.01" disabled={readOnly || locked} value={it.unitValue || ""} onChange={(e) => updateItem(idx, { unitValue: Number(e.target.value) })} placeholder="R$ 0" />
                  <div className="flex items-center justify-end gap-2 text-sm">
                    <b className="min-w-[80px] text-right">{brl(it.quantity * it.unitValue)}</b>
                    {!readOnly && !locked && <button type="button" className="text-danger hover:underline" onClick={() => removeItem(idx)} aria-label="Remover item">✕</button>}
                  </div>
                  {short && it.refId && <p className="col-span-full -mt-1 text-xs text-warn">Estoque insuficiente: há {available(it.refId)} e a OS usa {usedOf(it.refId)}.</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  return (
    <Modal open onClose={onClose} title={order ? `${order.number} · ${vehicle ? formatPlate(vehicle.plate) : ""}` : "Nova ordem de serviço"} wide>
      <form onSubmit={save} className="space-y-6">
        {order && <NfseBox orderId={order.id} name={order.clientName} description={`Mão de obra, ${order.number}`} />}
        {order && <p className="text-xs text-mist-500">Na nota de serviço, informe só a mão de obra. Peças precisam de NF-e ou NFC-e, ainda não disponíveis.</p>}
        {order && (
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={SERVICE_ORDER_TONE[order.status]}>{SERVICE_ORDER_STATUS_LABELS[order.status]}</Pill>
            {order.stockDeducted && <span className="text-xs text-mist-500">Peças já baixadas do estoque</span>}
          </div>
        )}

        <fieldset disabled={readOnly} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cliente *">
              <select required value={clientId} disabled={Boolean(order)} onChange={(e) => { setClientId(e.target.value); setVehicleId(""); }}>
                <option value="">Selecione...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
              </select>
              {clients.length === 0 && <p className="mt-1 text-xs text-warn">Cadastre um cliente primeiro.</p>}
            </Field>
            <Field label="Veículo *">
              <select required value={vehicleId} disabled={!clientId || Boolean(order)} onChange={(e) => { setVehicleId(e.target.value); const v = vehicles.find((x) => x.id === e.target.value); if (v?.km && !km) setKm(String(v.km)); }}>
                <option value="">{clientId ? "Selecione..." : "Escolha o cliente antes"}</option>
                {clientVehicles.map((v) => <option key={v.id} value={v.id}>{formatPlate(v.plate)} — {v.brand} {v.model}</option>)}
              </select>
              {clientId && clientVehicles.length === 0 && (
                <p className="mt-1 text-xs text-warn">
                  Este cliente não tem veículo.{" "}
                  <button type="button" className="font-semibold underline" onClick={() => navigate(`/veiculos?novo=1&cliente=${clientId}`)}>Cadastrar veículo</button>
                </p>
              )}
            </Field>
            <Field label="Defeito relatado pelo cliente *" className="sm:col-span-2">
              <textarea required rows={2} value={complaint} onChange={(e) => setComplaint(e.target.value)} placeholder="Ex.: barulho na roda dianteira ao frear" />
            </Field>
            <Field label="Diagnóstico do mecânico" className="sm:col-span-2">
              <textarea rows={2} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
            </Field>
            <Field label="Mecânico responsável">
              <select value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Não definido</option>
                {staff.filter((s) => s.active || s.id === staffId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Situação">
              <select value={status} onChange={(e) => setStatus(e.target.value as ServiceOrderStatus)}>
                {Object.entries(SERVICE_ORDER_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <Field label="Entrada"><input type="date" required value={entryDate} onChange={(e) => setEntryDate(e.target.value)} /></Field>
              <Field label="Previsão de entrega"><input type="date" value={expectedDate} min={entryDate} onChange={(e) => setExpectedDate(e.target.value)} /></Field>
              <Field label="Km atual"><input type="number" min="0" value={km} onChange={(e) => setKm(e.target.value)} /></Field>
            </div>
          </div>

          {locked && <Notice tone="warn">Esta OS está {order?.status === "entregue" ? "entregue" : "cancelada"}. Os itens estão travados; para alterá-los, mude a situação antes.</Notice>}

          {renderItems("servico")}
          {renderItems("peca")}

          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start">
            <Field label="Observações internas (não saem na impressão)">
              <textarea rows={2} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} />
            </Field>
            <div className="min-w-[240px] rounded-xl border border-ink-600 bg-ink-700/40 p-3 text-sm">
              <div className="flex justify-between"><span className="text-mist-500">Serviços</span><span>{brl(servicesTotal(items))}</span></div>
              <div className="flex justify-between"><span className="text-mist-500">Peças</span><span>{brl(partsTotal(items))}</span></div>
              <div className="my-1.5 flex items-center justify-between gap-2">
                <label className="!mb-0">Desconto</label>
                <input type="number" step="0.01" min="0" value={discount || ""} onChange={(e) => setDiscount(Number(e.target.value))} className="!w-24 text-right" placeholder="0" disabled={locked} />
              </div>
              <div className="flex justify-between border-t border-ink-600 pt-2 font-display text-lg"><span>Total</span><span>{brl(totalValue)}</span></div>
              {order && (
                <>
                  <div className="flex justify-between text-success"><span>Pago</span><span>{brl(paid)}</span></div>
                  <div className={`flex justify-between font-semibold ${open > 0 ? "text-warn" : "text-success"}`}><span>{open > 0 ? "Falta pagar" : "Quitada"}</span><span>{brl(Math.max(0, open))}</span></div>
                </>
              )}
            </div>
          </div>
        </fieldset>

        {/* Pagamentos */}
        {order ? (
          <section className="space-y-3 border-t border-ink-600 pt-5" aria-label="Pagamentos">
            <h3 className="font-display text-lg text-mist-100">Pagamentos</h3>
            {(order.payments || []).length > 0 && (
              <ul className="divide-y divide-ink-600 rounded-xl border border-ink-600 text-sm">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>{p.date.split("-").reverse().join("/")} · {PAYMENT_METHOD_LABELS[p.method]}</span>
                    <span className="flex items-center gap-3">
                      <b>{brl(p.amount)}</b>
                      {can("serviceOrders", "delete") && <button type="button" className="text-xs text-danger hover:underline" onClick={() => ServiceOrderService.removePayment(order, p.id)}>remover</button>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {can("serviceOrders", "edit") && (
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Valor recebido (R$)" className="w-40"><input type="number" step="0.01" min="0" value={payAmount || ""} onChange={(e) => setPayAmount(Number(e.target.value))} placeholder={open > 0 ? String(open) : "0"} /></Field>
                <Field label="Forma" className="w-44">
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as SegmentPaymentMethod)}>
                    {SEGMENT_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                  </select>
                </Field>
                <button type="button" className="btn-secondary" disabled={payAmount <= 0} onClick={addPayment}>Registrar pagamento</button>
                {open > 0 && <button type="button" className="btn-ghost text-xs" onClick={() => setPayAmount(open)}>Preencher o que falta ({brl(open)})</button>}
              </div>
            )}
          </section>
        ) : (
          <p className="border-t border-ink-600 pt-4 text-xs text-mist-500">Salve a OS para poder registrar pagamentos.</p>
        )}

        {error && <Notice>{error}</Notice>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>{order && can("serviceOrders", "print") && <button type="button" className="btn-secondary" onClick={print}>Imprimir / PDF</button>}</div>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Fechar</button>
            {!readOnly && <button className="btn-primary" disabled={saving}>{saving ? "Salvando..." : order ? "Salvar alterações" : "Criar OS"}</button>}
          </div>
        </div>
      </form>
    </Modal>
  );
}
