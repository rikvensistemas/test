import React, { useEffect, useMemo, useState } from "react";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, Pill, SearchField } from "../../components/ui";
import { ImageUpload } from "../../components/ImageUpload";
import { ZoomableImage } from "../../components/ImageLightbox";
import { DrillDown, DrillDownModal } from "../../components/DrillDownModal";
import { useAuth } from "../../hooks/useAuth";
import { CatalogItemService } from "../../services/CatalogItemService";
import { CatalogItem } from "../../types";
import { brl } from "../../utils/segmentPayments";
import { searchKey } from "../../utils/text";

import { errorMessage } from "../../utils/errors";
const EMPTY: Omit<CatalogItem, "id" | "createdAt" | "updatedAt"> = {
  name: "",
  photoUrl: "",
  category: "",
  price: 0,
  durationMin: 30,
  notes: "",
  active: true,
};

/** Procedimentos (clínica) ou serviços de mão de obra (oficina). */
export default function CatalogPage() {
  const { can, segment } = useAuth();
  const isClinic = segment.id === "clinica";
  const word = segment.serviceWord; // "Procedimento" | "Serviço"
  const plural = isClinic ? "Procedimentos" : "Serviços";

  const [rows, setRows] = useState<CatalogItem[]>([]);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [toDelete, setToDelete] = useState<CatalogItem | null>(null);
  const [detail, setDetail] = useState<DrillDown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => CatalogItemService.subscribeAll(setRows), []);

  const filtered = useMemo(() => {
    const t = searchKey(term);
    return rows.filter((r) => !t || [r.name, r.category].filter(Boolean).some((f) => searchKey(f).includes(t)));
  }, [rows, term]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setOpen(true);
  }
  function openEdit(r: CatalogItem) {
    const { id, createdAt, updatedAt, ...rest } = r;
    setEditing(r);
    setForm({ ...EMPTY, ...rest });
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Informe o nome.");
    if (form.price < 0) return setError("O valor não pode ser negativo.");
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), category: (form.category || "").trim() };
      if (editing) await CatalogItemService.update(editing.id, data);
      else await CatalogItemService.create(data);
      setOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!toDelete) return;
    await CatalogItemService.remove(toDelete.id);
    setToDelete(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={plural}
        subtitle={isClinic ? "O que a clínica oferece, com valor e duração. Preenche a agenda sozinho." : "Mão de obra que a oficina cobra. As peças ficam no estoque."}
        icon="tag"
      >
        {can("catalog", "create") && (
          <button className="btn-primary" onClick={openCreate}>
            <span aria-hidden="true">+</span> Novo {word.toLowerCase()}
          </button>
        )}
      </PageHeader>

      <SearchField value={term} onChange={setTerm} placeholder={`Pesquisar ${plural.toLowerCase()}...`} className="max-w-sm" />

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState
            icon="tag"
            title={rows.length === 0 ? `Nenhum ${word.toLowerCase()} cadastrado` : "Nada encontrado"}
            text={rows.length === 0 ? `Cadastre ${isClinic ? "consultas, exames e tratamentos" : "revisão, troca de óleo, alinhamento..."} para usar nos ${isClinic ? "agendamentos" : "orçamentos"}.` : "Tente outro termo de busca."}
            action={rows.length === 0 && can("catalog", "create") ? <button className="btn-primary" onClick={openCreate}>Cadastrar {word.toLowerCase()}</button> : undefined}
          />
        ) : (
          <table className="table-shell">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Categoria</th>
                <th>Valor</th>
                <th>{isClinic ? "Duração" : "Tempo estimado"}</th>
                <th>Situação</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className={r.active ? "" : "opacity-60"}>
                  <td className="font-semibold text-mist-100"><span className="flex items-center gap-3">{r.photoUrl && <ZoomableImage url={r.photoUrl} alt={r.name} thumbSize={120} className="h-12 w-12 shrink-0 rounded object-cover" />}<button type="button" className="text-left font-semibold text-mist-100 hover:underline" onClick={() => setDetail({ title: r.name, subtitle: r.category, image: r.photoUrl, rows: [{ label: "Valor", value: brl(r.price) }, { label: "Duração", value: `${r.durationMin} min` }, { label: "Observações", value: r.notes || "—" }, { label: "Situação", value: r.active ? "Ativo" : "Inativo" }] })}>{r.name}</button></span></td>
                  <td>{r.category || "—"}</td>
                  <td>{brl(r.price)}</td>
                  <td>{r.durationMin} min</td>
                  <td>{r.active ? <Pill tone="success">Ativo</Pill> : <Pill>Inativo</Pill>}</td>
                  <td className="flex justify-end gap-2">
                    {can("catalog", "edit") && (
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(r)}>
                        Editar
                      </button>
                    )}
                    {can("catalog", "delete") && (
                      <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToDelete(r)}>
                        Excluir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Editar ${word.toLowerCase()}` : `Novo ${word.toLowerCase()}`}>
        <form onSubmit={save} className="space-y-4">
          <Field label="Nome *">
            <input
              required
              autoFocus
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={isClinic ? "Ex.: Consulta de rotina" : "Ex.: Troca de óleo e filtro"}
            />
          </Field>
<Field label="Foto"><ImageUpload value={form.photoUrl} onChange={(url) => setForm((f) => ({ ...f, photoUrl: url }))} folder="catalogo" maxKB={100} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Categoria">
              <input value={form.category || ""} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder={isClinic ? "Ex.: Consultas" : "Ex.: Motor"} />
            </Field>
            <Field label="Valor (R$)">
              <input type="number" step="0.01" min="0" value={form.price || ""} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} placeholder="0" />
            </Field>
            <Field label={isClinic ? "Duração (min)" : "Tempo (min)"}>
              <input type="number" min="5" step="5" value={form.durationMin || ""} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })} />
            </Field>
          </div>
          <Field label="Observações">
            <textarea rows={2} value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <label className="flex cursor-pointer items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium">
            <input type="checkbox" className="!w-auto" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Ativo (aparece nas listas de escolha)
          </label>
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" disabled={saving}>
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </Modal>

      <DrillDownModal drillDown={detail} onClose={() => setDetail(null)} />

      <ConfirmDialog
        open={Boolean(toDelete)}
        title={`Excluir ${word.toLowerCase()}`}
        message={`Tem certeza que deseja excluir "${toDelete?.name}"? Atendimentos já feitos continuam com o nome e o valor que tinham.`}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
        danger
      />
    </div>
  );
}
