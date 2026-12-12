import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Field, Notice, Pill, SearchField } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { PartService } from "../../services/PartService";
import { Part } from "../../types";
import { brl, round2 } from "../../utils/segmentPayments";

type Form = { code: string; name: string; brand: string; supplier: string; location: string; costValue: number; saleValue: number; quantity: number; minQuantity: number };
const EMPTY: Form = { code: "", name: "", brand: "", supplier: "", location: "", costValue: 0, saleValue: 0, quantity: 0, minQuantity: 1 };

export default function PartsList() {
  const { can, segment } = useAuth();
  const store = segment.id === "loja";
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
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => PartService.subscribeAll(setParts), []);
  useEffect(() => {
    if (params.get("baixo") === "1") {
      setOnlyLow(true);
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const lowCount = useMemo(() => parts.filter(PartService.isLow).length, [parts]);
  const stockValue = useMemo(() => round2(parts.reduce((s, p) => s + Math.max(0, p.quantity) * (p.costValue || 0), 0)), [parts]);
  const filtered = useMemo(() => PartService.search(parts, term).filter((p) => !onlyLow || PartService.isLow(p)), [parts, term, onlyLow]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setOpen(true);
  }
  function openEdit(p: Part) {
    setEditing(p);
    setForm({ code: p.code, name: p.name, brand: p.brand || "", supplier: p.supplier || "", location: p.location || "", costValue: p.costValue, saleValue: p.saleValue, quantity: p.quantity, minQuantity: p.minQuantity });
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Informe o nome da peça.");
    if (form.costValue < 0 || form.saleValue < 0) return setError("Os valores não podem ser negativos.");
    if (form.code.trim() && parts.some((p) => p.code.toLowerCase() === form.code.trim().toLowerCase() && p.id !== editing?.id)) return setError("Já existe uma peça com esse código.");
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), code: form.code.trim() };
      if (editing) await PartService.update(editing.id, data);
      else await PartService.create(data);
      setOpen(false);
    } catch (err: any) {
      setError(err?.message || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function applyAdjust() {
    if (!adjusting || !delta) return;
    await PartService.adjustStock(adjusting.id, delta);
    setAdjusting(null);
    setDelta(0);
  }

  return (
    <div className="space-y-5">
      <PageHeader title={store ? "Produtos" : "Peças"} subtitle={store ? "Estoque da loja. Cada venda baixa sozinha." : "Estoque de peças. A OS baixa sozinha quando o serviço entra em execução."} icon="package">
        {can("parts", "create") && <button className="btn-primary" onClick={openCreate}><span aria-hidden="true">+</span> {store ? "Novo produto" : "Nova peça"}</button>}
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={store ? "Produtos cadastrados" : "Peças cadastradas"} value={parts.length} icon="package" />
        <StatCard label="Estoque baixo" value={lowCount} tone={lowCount > 0 ? "warn" : "neutral"} icon="alert" hint="No mínimo ou abaixo" onClick={lowCount > 0 ? () => setOnlyLow(true) : undefined} />
        <StatCard label="Valor em estoque (custo)" value={brl(stockValue)} tone="steel" icon="coins" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchField value={term} onChange={setTerm} placeholder="Nome, código, marca ou prateleira..." className="w-full max-w-sm" />
        <label className="flex cursor-pointer items-center gap-2 !mb-0 !normal-case !tracking-normal !text-sm !font-medium">
          <input type="checkbox" className="!w-auto" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Só estoque baixo
        </label>
      </div>

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState icon="package" title={parts.length === 0 ? (store ? "Nenhum produto cadastrado" : "Nenhuma peça cadastrada") : "Nada encontrado"}
            text={parts.length === 0 ? (store ? "Cadastre os produtos da loja." : "Cadastre as peças que a oficina vende para usá-las nas ordens de serviço.") : "Tente outro filtro."}
            action={parts.length === 0 && can("parts", "create") ? <button className="btn-primary" onClick={openCreate}>Cadastrar</button> : undefined} />
        ) : (
          <table className="table-shell">
            <thead><tr><th>Código</th><th>{store ? "Produto" : "Peça"}</th><th>Local</th><th>Custo</th><th>Venda</th><th>Estoque</th><th></th></tr></thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="font-mono text-xs">{p.code || "—"}</td>
                  <td><span className="font-semibold text-mist-100">{p.name}</span>{p.brand && <p className="text-xs text-mist-500">{p.brand}</p>}</td>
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? (store ? "Editar produto" : "Editar peça") : (store ? "Novo produto" : "Nova peça")} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Nome *" className="sm:col-span-2"><input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={store ? "Vestido floral M / Anel prata 18" : "Filtro de óleo"} /></Field>
            <Field label="Código"><input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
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
          {form.saleValue > 0 && form.costValue > 0 && <p className="text-xs text-mist-500">Margem: {Math.round(((form.saleValue - form.costValue) / form.saleValue) * 100)}% sobre a venda</p>}
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn-primary" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</button>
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

      <ConfirmDialog open={Boolean(toDelete)} title="Excluir" message={`Excluir ${toDelete?.name}? Ordens de serviço antigas continuam com o nome e o valor registrados.`} onConfirm={async () => { if (toDelete) await PartService.remove(toDelete.id); setToDelete(null); }} onCancel={() => setToDelete(null)} danger />
    </div>
  );
}
