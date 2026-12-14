import React, { useEffect, useMemo, useState } from "react";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, Pill, SearchField, phoneOrDash } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { StaffService } from "../../services/StaffService";
import { StaffMember } from "../../types";
import { searchKey } from "../../utils/text";

import { errorMessage } from "../../utils/errors";
/** Cores para identificar cada profissional na agenda. */
const COLORS = ["#2f6fa3", "#1f8a62", "#6d52c4", "#b2405a", "#b4741a", "#4a515d"];

const EMPTY: Omit<StaffMember, "id" | "createdAt" | "updatedAt"> = {
  name: "",
  role: "",
  registry: "",
  phone: "",
  color: COLORS[0],
  active: true,
};

/** Profissionais (clínica) ou mecânicos (oficina) — a mesma tela, com os termos de cada sistema. */
export default function StaffPage() {
  const { can, segment } = useAuth();
  const isClinic = segment.id === "clinica";
  const word = segment.staffWord; // "Profissional" | "Mecânico"
  const wordPlural = `${word}s`;

  const [rows, setRows] = useState<StaffMember[]>([]);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [toDelete, setToDelete] = useState<StaffMember | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => StaffService.subscribeAll(setRows), []);

  const filtered = useMemo(() => {
    const t = searchKey(term);
    return rows.filter((r) => !t || [r.name, r.role, r.registry].filter(Boolean).some((f) => searchKey(f).includes(t)));
  }, [rows, term]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, color: COLORS[rows.length % COLORS.length] });
    setError(null);
    setOpen(true);
  }
  function openEdit(r: StaffMember) {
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
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), role: form.role.trim() };
      if (editing) await StaffService.update(editing.id, data);
      else await StaffService.create(data);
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
      await StaffService.remove(toDelete.id);
      setToDelete(null);
    } catch (err: unknown) {
      setToDelete(null);
      alert(errorMessage(err) || "Não foi possível excluir.");
    }
  }

  async function toggleActive(r: StaffMember) {
    await StaffService.update(r.id, { active: !r.active });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={wordPlural}
        subtitle={isClinic ? "Quem atende na clínica. Cada um tem a sua agenda." : "Quem executa os serviços da oficina."}
        icon={isClinic ? "idCard" : "wrench"}
      >
        {can("staff", "create") && (
          <button className="btn-primary" onClick={openCreate}>
            <span aria-hidden="true">+</span> Novo {word.toLowerCase()}
          </button>
        )}
      </PageHeader>

      <SearchField value={term} onChange={setTerm} placeholder={`Pesquisar ${wordPlural.toLowerCase()}...`} className="max-w-sm" />

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState
            icon={isClinic ? "idCard" : "wrench"}
            title={rows.length === 0 ? `Nenhum ${word.toLowerCase()} cadastrado` : "Nada encontrado"}
            text={rows.length === 0 ? `Cadastre ${isClinic ? "os profissionais" : "os mecânicos"} para poder escolher quem faz cada ${isClinic ? "atendimento" : "ordem de serviço"}.` : "Tente outro termo de busca."}
            action={rows.length === 0 && can("staff", "create") ? <button className="btn-primary" onClick={openCreate}>Cadastrar {word.toLowerCase()}</button> : undefined}
          />
        ) : (
          <table className="table-shell">
            <thead>
              <tr>
                <th>Nome</th>
                <th>{isClinic ? "Especialidade" : "Função"}</th>
                {isClinic && <th>Registro</th>}
                <th>Telefone</th>
                <th>Situação</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className={r.active ? "" : "opacity-60"}>
                  <td>
                    <span className="flex items-center gap-2.5 font-semibold text-mist-100">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color || COLORS[0] }} aria-hidden="true" />
                      {r.name}
                    </span>
                  </td>
                  <td>{r.role || "—"}</td>
                  {isClinic && <td>{r.registry || "—"}</td>}
                  <td>{phoneOrDash(r.phone)}</td>
                  <td>{r.active ? <Pill tone="success">Ativo</Pill> : <Pill>Inativo</Pill>}</td>
                  <td className="flex justify-end gap-2">
                    {can("staff", "edit") && (
                      <>
                        <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => toggleActive(r)}>
                          {r.active ? "Desativar" : "Ativar"}
                        </button>
                        <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(r)}>
                          Editar
                        </button>
                      </>
                    )}
                    {can("staff", "delete") && (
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
          <Field label="Nome completo *">
            <input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={isClinic ? "Especialidade" : "Função"}>
              <input
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder={isClinic ? "Ex.: Clínico geral, Dentista" : "Ex.: Mecânico, Eletricista"}
              />
            </Field>
            {isClinic && (
              <Field label="Registro profissional">
                <input value={form.registry || ""} onChange={(e) => setForm({ ...form, registry: e.target.value })} placeholder="Ex.: CRM 12345" />
              </Field>
            )}
            <Field label="Telefone">
              <input value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
          </div>
          {isClinic && (
            <div>
              <label>Cor na agenda</label>
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    aria-label={`Cor ${c}`}
                    aria-pressed={form.color === c}
                    className={`h-8 w-8 rounded-full border-2 transition-transform ${form.color === c ? "scale-110 border-mist-100" : "border-transparent"}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          )}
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

      <ConfirmDialog
        open={Boolean(toDelete)}
        title={`Excluir ${word.toLowerCase()}`}
        message={`Tem certeza que deseja excluir ${toDelete?.name}?`}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
        danger
      />
    </div>
  );
}
