import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Field, Notice, Pill } from "../../components/ui";
import { BarcodeField, ScanSearchField, beep } from "../../components/BarcodeScanner";
import { ImageUpload } from "../../components/ImageUpload";
import { ZoomableImage } from "../../components/ImageLightbox";
import { DrillDown, DrillDownModal } from "../../components/DrillDownModal";
import { useAuth } from "../../hooks/useAuth";
import { useBarcodeWedge } from "../../hooks/useBarcodeWedge";
import { findByCode, generateEan13, normalizeCode, sameCode } from "../../utils/barcode";
import { PartService } from "../../services/PartService";
import { Part } from "../../types";
import { brl, round2 } from "../../utils/segmentPayments";

import { errorMessage } from "../../utils/errors";
type Form = { photoUrl: string; code: string; name: string; brand: string; supplier: string; location: string; costValue: number; saleValue: number; quantity: number; minQuantity: number };
const EMPTY: Form = { photoUrl: "", code: "", name: "", brand: "", supplier: "", location: "", costValue: 0, saleValue: 0, quantity: 0, minQuantity: 1 };

export default function PartsList() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [parts, setParts] = useState<Part[]>([]);
  const [term, setTerm] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Part | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [toDelete, setToDelete] = useState<Part | null>(null);
  const [adjusting, setAdjusting] = useState<Part | null>(null);
  const [delta, setDelta] = useState(0);
  const [detail, setDetail] = useState<DrillDown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanMsg, setScanMsg] = useState<{ tone: "success" | "warn" | "danger"; text: string } | null>(null);

  useEffect(() => PartService.subscribeAll(setParts), []);
  useEffect(() => {
    const q = params.get("buscar");
    if (q) setTerm(q);
    if (params.get("baixo") === "1") setOnlyLow(true);
    if (params.toString()) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const lowCount = useMemo(() => parts.filter(PartService.isLow).length, [parts]);
  const stockValue = useMemo(() => round2(parts.reduce((s, p) => s + Math.max(0, p.quantity) * (p.costValue || 0), 0)), [parts]);
  const filtered = useMemo(() => PartService.search(parts, term).filter((p) => !onlyLow || PartService.isLow(p)), [parts, term, onlyLow]);

  function openCreate(code = "") {
    setEditing(null);
    setForm({ ...EMPTY, code });
    setError(null);
    setOpen(true);
  }
  function openEdit(p: Part) {
    setEditing(p);
    setForm({ photoUrl: p.photoUrl || "", code: p.code, name: p.name, brand: p.brand || "", supplier: p.supplier || "", location: p.location || "", costValue: p.costValue, saleValue: p.saleValue, quantity: p.quantity, minQuantity: p.minQuantity });
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Informe o nome da peça.");
    if (form.costValue < 0 || form.saleValue < 0) return setError("Os valores não podem ser negativos.");
    if (form.code.trim() && parts.some((p) => sameCode(p.code, form.code) && p.id !== editing?.id)) return setError("Já existe uma peça com esse código.");
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), code: form.code.trim() };
      if (editing) await PartService.update(editing.id, data);
      else await PartService.create(data);
      setOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  /** Leu um código: peça cadastrada → filtra a lista; código novo → abre o cadastro já com o código. */
  function onCode(raw: string) {
    const code = normalizeCode(raw);
    if (!code) return;
    const hit = findByCode(parts, code, (p) => [p.code]);
    if (hit) {
      beep(true);
      setTerm(hit.code);
      setOnlyLow(false);
      setScanMsg({ tone: "success", text: `${hit.name}: ${hit.quantity} em estoque · ${brl(hit.saleValue)}.` });
    } else if (can("parts", "create")) {
      beep(false);
      setScanMsg({ tone: "warn", text: `Código ${code} ainda não cadastrado. Preencha os dados para cadastrar.` });
      openCreate(code);
    } else {
      beep(false);
      setScanMsg({ tone: "danger", text: `Código ${code} não está cadastrado.` });
    }
  }
  useBarcodeWedge(onCode, !open && !adjusting);

  async function applyAdjust() {
    if (!adjusting || !delta) return;
    await PartService.adjustStock(adjusting.id, delta);
    setAdjusting(null);
    setDelta(0);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Peças" subtitle="Estoque de peças. A OS baixa sozinha quando o serviço entra em execução." icon="package">
        {can("parts", "create") && <button className="btn-primary" onClick={() => openCreate()}><span aria-hidden="true">+</span> Nova peça</button>}
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Peças cadastradas" value={parts.length} icon="package" />
        <StatCard label="Estoque baixo" value={lowCount} tone={lowCount > 0 ? "warn" : "neutral"} icon="alert" hint="No mínimo ou abaixo" onClick={lowCount > 0 ? () => setOnlyLow(true) : undefined} />
        <StatCard label="Valor em estoque (custo)" value={brl(stockValue)} tone="steel" icon="coins" />
      </div>

      {scanMsg && <Notice tone={scanMsg.tone === "danger" ? "danger" : scanMsg.tone === "warn" ? "warn" : "success"}>{scanMsg.text}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <ScanSearchField value={term} onChange={(v) => { setTerm(v); setScanMsg(null); }} onSubmitCode={onCode} placeholder="Nome, código, marca ou ler código de barras..." className="w-full max-w-sm" />
        <label className="flex cursor-pointer items-center gap-2 !mb-0 !normal-case !tracking-normal !text-sm !font-medium">
          <input type="checkbox" className="!w-auto" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Só estoque baixo
        </label>
      </div>

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState icon="package" title={parts.length === 0 ? "Nenhuma peça cadastrada" : "Nenhuma peça encontrada"}
            text={parts.length === 0 ? "Cadastre as peças que a oficina vende para usá-las nas ordens de serviço." : "Tente outro filtro."}
            action={parts.length === 0 && can("parts", "create") ? <button className="btn-primary" onClick={() => openCreate()}>Cadastrar peça</button> : undefined} />
        ) : (
          <table className="table-shell">
            <thead><tr><th>Código</th><th>Peça</th><th>Local</th><th>Custo</th><th>Venda</th><th>Estoque</th><th></th></tr></thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="font-mono text-xs">{p.code || "—"}</td>
                  <td><span className="flex items-center gap-3">{p.photoUrl && <ZoomableImage url={p.photoUrl} alt={p.name} thumbSize={120} className="h-12 w-12 shrink-0 rounded object-cover" />}<button type="button" className="text-left font-semibold text-mist-100 hover:underline" onClick={() => setDetail({ title: p.name, subtitle: p.brand, image: p.photoUrl, rows: [{ label: "Código", value: p.code || "—" }, { label: "Fornecedor", value: p.supplier || "—" }, { label: "Local", value: p.location || "—" }, { label: "Venda", value: brl(p.saleValue) }, { label: "Custo", value: brl(p.costValue) }, { label: "Em estoque", value: String(p.quantity) }] })}>{p.name}</button></span>{p.brand && <p className="text-xs text-mist-500">{p.brand}</p>}</td>
                  <td>{p.location || "—"}</td>
                  <td>{brl(p.costValue)}</td>
                  <td>{brl(p.saleValue)}</td>
                  <td>
                    <span className="flex items-center gap-2"><b className={p.quantity < 0 ? "text-danger" : ""}>{p.quantity}</b>{PartService.isLow(p) && <Pill tone={p.quantity <= 0 ? "danger" : "warn"}>{p.quantity <= 0 ? "Sem estoque" : "Baixo"}</Pill>}</span>
                    <p className="text-[11px] text-mist-500">mínimo {p.minQuantity}</p>
                  </td>
                  <td className="flex justify-end gap-2">
                    {can("parts", "edit") && <button className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => { setAdjusting(p); setDelta(0); }}>Entrada / saída</button>}
                    {can("parts", "edit") && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(p)}>Editar</button>}
                    {can("parts", "delete") && <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToDelete(p)}>Excluir</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Editar peça" : "Nova peça"} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Nome *" className="sm:col-span-2"><input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Filtro de óleo" /></Field>
            <Field label="Código de barras / código da peça" hint="Bipe, use a câmera ou digite. Sem código? Toque em “Gerar”.">
              <BarcodeField value={form.code} onChange={(code) => setForm((f) => ({ ...f, code }))} onGenerate={() => setForm((f) => ({ ...f, code: generateEan13((c) => parts.some((p) => sameCode(p.code, c))) }))} />
            </Field>
            <Field label="Marca"><input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></Field>
            <Field label="Fornecedor"><input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></Field>
            <Field label="Local (prateleira)"><input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
            <Field label="Custo (R$)"><input type="number" step="0.01" min="0" value={form.costValue || ""} onChange={(e) => setForm({ ...form, costValue: Number(e.target.value) })} placeholder="0" /></Field>
            <Field label="Venda (R$)"><input type="number" step="0.01" min="0" value={form.saleValue || ""} onChange={(e) => setForm({ ...form, saleValue: Number(e.target.value) })} placeholder="0" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Em estoque"><input type="number" step="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></Field>
              <Field label="Mínimo"><input type="number" step="1" min="0" value={form.minQuantity} onChange={(e) => setForm({ ...form, minQuantity: Number(e.target.value) })} /></Field>
            </div>
          </div>
          <Field label="Foto"><ImageUpload value={form.photoUrl} onChange={(url) => setForm((f) => ({ ...f, photoUrl: url }))} folder="oficina/pecas" maxKB={100} /></Field>
          {form.saleValue > 0 && form.costValue > 0 && <p className="text-xs text-mist-500">Margem: {Math.round(((form.saleValue - form.costValue) / form.saleValue) * 100)}% sobre a venda</p>}
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn-primary" disabled={saving}>{saving ? "Salvando..." : "Salvar peça"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(adjusting)} onClose={() => setAdjusting(null)} title={`Ajustar estoque — ${adjusting?.name || ""}`}>
        {adjusting && (
          <div className="space-y-4">
            <p className="text-sm text-mist-500">Em estoque agora: <b className="text-mist-100">{adjusting.quantity}</b>. Use número positivo para entrada (compra) e negativo para saída/perda.</p>
            <Field label="Quantidade (+ entrada / − saída)"><input type="number" step="1" autoFocus value={delta || ""} onChange={(e) => setDelta(Number(e.target.value))} placeholder="Ex.: 10 ou -2" /></Field>
            {delta !== 0 && <p className="text-sm">Ficará com <b>{adjusting.quantity + delta}</b> unidade(s).</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setAdjusting(null)}>Cancelar</button>
              <button className="btn-primary" disabled={!delta} onClick={applyAdjust}>Aplicar</button>
            </div>
          </div>
        )}
      </Modal>

      <DrillDownModal drillDown={detail} onClose={() => setDetail(null)} />

      <ConfirmDialog open={Boolean(toDelete)} title="Excluir peça" message={`Excluir ${toDelete?.name}? Ordens de serviço antigas continuam com o nome e o valor registrados.`} onConfirm={async () => { if (toDelete) await PartService.remove(toDelete.id); setToDelete(null); }} onCancel={() => setToDelete(null)} danger />
    </div>
  );
}
