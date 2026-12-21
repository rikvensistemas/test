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
import { openPrintWindow } from "../../services/DocumentService";
import { findByCode, generateEan13, normalizeCode, sameCode } from "../../utils/barcode";
import { labelsHtml } from "../../utils/labels";
import { code128Svg } from "../../utils/barcode";
import { StoreProductService } from "../../services/StoreProductService";
import { StoreProduct } from "../../types";
import { brl, round2 } from "../../utils/segmentPayments";

import { errorMessage } from "../../utils/errors";
type Form = { photoUrl: string; code: string; name: string; category: string; costValue: number; saleValue: number; quantity: number; minQuantity: number; active: boolean };
const EMPTY: Form = { photoUrl: "", code: "", name: "", category: "", costValue: 0, saleValue: 0, quantity: 0, minQuantity: 1, active: true };

export default function StoreProductsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [term, setTerm] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StoreProduct | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [toDelete, setToDelete] = useState<StoreProduct | null>(null);
  const [adjusting, setAdjusting] = useState<StoreProduct | null>(null);
  const [delta, setDelta] = useState(0);
  const [detail, setDetail] = useState<DrillDown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Etiquetas: produto escolhido + quantas cópias imprimir.
  const [labelFor, setLabelFor] = useState<StoreProduct | null>(null);
  const [copies, setCopies] = useState(1);
  const [scanMsg, setScanMsg] = useState<{ tone: "success" | "warn" | "danger"; text: string } | null>(null);

  useEffect(() => StoreProductService.subscribeAll(setProducts), []);
  useEffect(() => {
    if (params.get("baixo") === "1") setOnlyLow(true);
    const q = params.get("buscar");
    if (q) setTerm(q);
    if (params.get("novo") === "1" && can("storeProducts", "create")) openCreate();
    if (params.toString()) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const lowCount = useMemo(() => products.filter((p) => p.active && StoreProductService.isLow(p)).length, [products]);
  const stockValue = useMemo(() => round2(products.reduce((s, p) => s + Math.max(0, p.quantity) * (p.costValue || 0), 0)), [products]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))] as string[], [products]);
  const filtered = useMemo(() => StoreProductService.search(products, term).filter((p) => !onlyLow || (p.active && StoreProductService.isLow(p))), [products, term, onlyLow]);

  function openCreate(code = "") {
    setEditing(null);
    setForm({ ...EMPTY, code });
    setError(null);
    setOpen(true);
  }
  function openEdit(p: StoreProduct) {
    setEditing(p);
    setForm({ photoUrl: p.photoUrl || "", code: p.code, name: p.name, category: p.category || "", costValue: p.costValue, saleValue: p.saleValue, quantity: p.quantity, minQuantity: p.minQuantity, active: p.active !== false });
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Informe o nome do produto.");
    if (form.saleValue <= 0) return setError("Informe o preço de venda.");
    if (form.costValue < 0) return setError("O custo não pode ser negativo.");
    const code = form.code.trim();
    if (code && products.some((p) => sameCode(p.code, code) && p.id !== editing?.id)) return setError("Já existe um produto com esse código.");
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), code, category: form.category.trim() };
      if (editing) await StoreProductService.update(editing.id, data);
      else await StoreProductService.create(data);
      setOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  /**
   * Leu um código (bipador, câmera ou Enter no campo de busca):
   *  - produto já cadastrado → mostra só ele na lista;
   *  - código novo → abre o cadastro com o código já preenchido (a pessoa só completa nome e preço).
   */
  function onCode(raw: string) {
    const code = normalizeCode(raw);
    if (!code) return;
    const hit = findByCode(products, code, (p) => [p.code]);
    if (hit) {
      beep(true);
      setTerm(hit.code);
      setOnlyLow(false);
      setScanMsg({ tone: "success", text: `${hit.name}: ${hit.quantity} em estoque · ${brl(hit.saleValue)}.` });
      return;
    }
    if (can("storeProducts", "create")) {
      beep(false);
      setScanMsg({ tone: "warn", text: `Código ${code} ainda não cadastrado. Preencha os dados para cadastrar.` });
      openCreate(code);
    } else {
      beep(false);
      setScanMsg({ tone: "danger", text: `Código ${code} não está cadastrado.` });
    }
  }
  // Bipador com o cursor fora de qualquer campo (e nenhuma janela aberta).
  useBarcodeWedge(onCode, !open && !adjusting && !labelFor);

  function printLabels(items: { name: string; code: string; price: number; copies: number }[]) {
    const printable = items.filter((i) => i.code);
    if (printable.length === 0) return setScanMsg({ tone: "warn", text: "Nenhum produto com código para imprimir etiqueta." });
    openPrintWindow(labelsHtml(printable), "Etiquetas");
  }

  async function applyAdjust() {
    if (!adjusting || !delta) return;
    await StoreProductService.adjustStock(adjusting.id, delta);
    setAdjusting(null);
    setDelta(0);
  }

  const margin = form.saleValue > 0 && form.costValue > 0 ? Math.round(((form.saleValue - form.costValue) / form.saleValue) * 100) : null;

  return (
    <div className="space-y-5">
      <PageHeader title="Produtos" subtitle="O que a loja vende, com preço e estoque. A venda baixa o estoque sozinha." icon="package">
        {can("storeProducts", "print") && <button className="btn-secondary" disabled={filtered.every((p) => !p.code)} onClick={() => printLabels(filtered.map((p) => ({ name: p.name, code: p.code, price: p.saleValue, copies: 1 })))} title="Uma etiqueta com código de barras para cada produto da lista">Etiquetas da lista</button>}
        {can("storeProducts", "create") && <button className="btn-primary" onClick={() => openCreate()}><span aria-hidden="true">+</span> Novo produto</button>}
      </PageHeader>

      {scanMsg && <Notice tone={scanMsg.tone === "danger" ? "danger" : scanMsg.tone === "warn" ? "warn" : "success"}>{scanMsg.text}</Notice>}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Produtos" value={products.length} icon="package" onClick={() => setDetail({ title: "Produtos", rows: products.map((p) => ({ label: p.name, sub: `${p.quantity} em estoque`, value: brl(p.saleValue), image: p.photoUrl })) })} />
        <StatCard label="Estoque baixo" value={lowCount} tone={lowCount > 0 ? "warn" : "neutral"} icon="alert" hint="No mínimo ou abaixo" onClick={lowCount > 0 ? () => setOnlyLow(true) : undefined} />
        <StatCard label="Valor em estoque (custo)" value={brl(stockValue)} tone="steel" icon="coins" onClick={() => setDetail({ title: "Valor em estoque (custo)", subtitle: brl(stockValue), rows: products.filter((p) => p.quantity > 0).map((p) => ({ label: p.name, sub: `${p.quantity} × ${brl(p.costValue)}`, value: brl(p.quantity * p.costValue), image: p.photoUrl })) })} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ScanSearchField value={term} onChange={(v) => { setTerm(v); setScanMsg(null); }} onSubmitCode={onCode} placeholder="Nome, código ou ler código de barras..." className="w-full max-w-sm" />
        <label className="flex cursor-pointer items-center gap-2 !mb-0 !normal-case !tracking-normal !text-sm !font-medium">
          <input type="checkbox" className="!w-auto" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Só estoque baixo
        </label>
      </div>

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState icon="package" title={products.length === 0 ? "Nenhum produto cadastrado" : "Nenhum produto encontrado"}
            text={products.length === 0 ? "Cadastre o que a loja vende para começar a registrar vendas." : "Tente outro filtro."}
            action={products.length === 0 && can("storeProducts", "create") ? <button className="btn-primary" onClick={() => openCreate()}>Cadastrar produto</button> : undefined} />
        ) : (
          <table className="table-shell">
            <thead><tr><th>Código</th><th>Produto</th><th>Preço</th><th>Custo</th><th>Estoque</th><th></th></tr></thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className={p.active === false ? "opacity-60" : ""}>
                  <td className="font-mono text-xs">{p.code || "—"}</td>
                  <td><span className="flex items-center gap-3">{p.photoUrl && <ZoomableImage url={p.photoUrl} alt={p.name} thumbSize={120} className="h-12 w-12 shrink-0 rounded object-cover" />}<button type="button" className="text-left font-semibold text-mist-100 hover:underline" onClick={() => setDetail({ title: p.name, subtitle: p.category, image: p.photoUrl, rows: [{ label: "Código", value: p.code || "—" }, { label: "Preço de venda", value: brl(p.saleValue) }, { label: "Custo", value: brl(p.costValue) }, { label: "Em estoque", value: String(p.quantity) }, { label: "Estoque mínimo", value: String(p.minQuantity) }] })}>{p.name}</button></span>{p.category && <p className="text-xs text-mist-500">{p.category}</p>}{p.active === false && <Pill>Inativo</Pill>}</td>
                  <td>{brl(p.saleValue)}</td>
                  <td>{brl(p.costValue)}</td>
                  <td>
                    <span className="flex items-center gap-2"><b className={p.quantity < 0 ? "text-danger" : ""}>{p.quantity}</b>{StoreProductService.isLow(p) && <Pill tone={p.quantity <= 0 ? "danger" : "warn"}>{p.quantity <= 0 ? "Sem estoque" : "Baixo"}</Pill>}</span>
                    <p className="text-[11px] text-mist-500">mínimo {p.minQuantity}</p>
                  </td>
                  <td className="flex justify-end gap-2">
                    {p.code && can("storeProducts", "print") && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setLabelFor(p); setCopies(Math.max(1, p.quantity || 1)); }} title="Imprimir etiqueta com código de barras">Etiqueta</button>}
                    {can("storeProducts", "edit") && <button className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => { setAdjusting(p); setDelta(0); }}>Entrada / saída</button>}
                    {can("storeProducts", "edit") && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(p)}>Editar</button>}
                    {can("storeProducts", "delete") && <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToDelete(p)}>Excluir</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Editar produto" : "Novo produto"} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Nome *" className="sm:col-span-2"><input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Código de barras" hint="Bipe, use a câmera ou digite. Sem código de fábrica? Toque em “Gerar”.">
              <BarcodeField value={form.code} onChange={(code) => setForm((f) => ({ ...f, code }))} onGenerate={() => setForm((f) => ({ ...f, code: generateEan13((c) => products.some((p) => sameCode(p.code, c))) }))} />
            </Field>
            <Field label="Categoria"><input list="store-categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Ex.: Camisetas" /></Field>
            <datalist id="store-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            <Field label="Custo (R$)"><input type="number" step="0.01" min="0" value={form.costValue || ""} onChange={(e) => setForm({ ...form, costValue: Number(e.target.value) })} placeholder="0" /></Field>
            <Field label="Preço de venda (R$) *"><input type="number" step="0.01" min="0" required value={form.saleValue || ""} onChange={(e) => setForm({ ...form, saleValue: Number(e.target.value) })} placeholder="0" /></Field>
            <Field label="Em estoque"><input type="number" step="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></Field>
            <Field label="Estoque mínimo"><input type="number" step="1" min="0" value={form.minQuantity} onChange={(e) => setForm({ ...form, minQuantity: Number(e.target.value) })} /></Field>
          </div>
<Field label="Foto"><ImageUpload value={form.photoUrl} onChange={(url) => setForm((f) => ({ ...f, photoUrl: url }))} folder="loja/produtos" maxKB={100} /></Field>
          {margin !== null && <p className="text-xs text-mist-500">Margem: {margin}% sobre o preço de venda</p>}
          <label className="flex cursor-pointer items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium">
            <input type="checkbox" className="!w-auto" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Ativo (aparece na tela de venda)
          </label>
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn-primary" disabled={saving}>{saving ? "Salvando..." : "Salvar produto"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(adjusting)} onClose={() => setAdjusting(null)} title={`Ajustar estoque — ${adjusting?.name || ""}`}>
        {adjusting && (
          <div className="space-y-4">
            <p className="text-sm text-mist-500">Em estoque agora: <b className="text-mist-100">{adjusting.quantity}</b>. Positivo = entrada (compra); negativo = saída ou perda.</p>
            <Field label="Quantidade (+ entrada / − saída)"><input type="number" step="1" autoFocus value={delta || ""} onChange={(e) => setDelta(Number(e.target.value))} placeholder="Ex.: 10 ou -2" /></Field>
            {delta !== 0 && <p className="text-sm">Ficará com <b>{adjusting.quantity + delta}</b> unidade(s).</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setAdjusting(null)}>Cancelar</button>
              <button className="btn-primary" disabled={!delta} onClick={applyAdjust}>Aplicar</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(labelFor)} onClose={() => setLabelFor(null)} title={`Etiqueta — ${labelFor?.name || ""}`}>
        {labelFor && (
          <div className="space-y-4">
            <div className="flex justify-center rounded-xl border border-ink-600 bg-white p-3" dangerouslySetInnerHTML={{ __html: code128Svg(labelFor.code, { height: 48, moduleWidth: 1.8 }) }} />
            <p className="text-sm text-mist-500">Cada etiqueta (50 × 30 mm) leva o nome, o código de barras e o preço. Imprima em papel comum para colar ou em impressora de etiquetas.</p>
            <Field label="Quantas etiquetas?" className="w-40"><input type="number" min="1" max="500" step="1" autoFocus value={copies} onChange={(e) => setCopies(Number(e.target.value))} /></Field>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setLabelFor(null)}>Cancelar</button>
              <button className="btn-primary" disabled={!(copies >= 1)} onClick={() => { printLabels([{ name: labelFor.name, code: labelFor.code, price: labelFor.saleValue, copies }]); setLabelFor(null); }}>Imprimir</button>
            </div>
          </div>
        )}
      </Modal>

      <DrillDownModal drillDown={detail} onClose={() => setDetail(null)} />

      <ConfirmDialog open={Boolean(toDelete)} title="Excluir produto" message={`Excluir ${toDelete?.name}? Vendas antigas continuam com o nome e o valor registrados. Para só tirar da tela de venda, prefira desativar.`} onConfirm={async () => { if (toDelete) await StoreProductService.remove(toDelete.id); setToDelete(null); }} onCancel={() => setToDelete(null)} danger />
    </div>
  );
}
