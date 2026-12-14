import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, Pill, SearchField, phoneOrDash } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { PatientService } from "../../services/PatientService";
import { Patient } from "../../types";
import { ageFromBirth } from "../../utils/dates";
import { PatientDetail } from "./PatientDetail";

import { errorMessage } from "../../utils/errors";
const EMPTY: Omit<Patient, "id" | "createdAt" | "updatedAt"> = {
  fullName: "",
  cpf: "",
  birthDate: "",
  sex: undefined,
  phone: "",
  whatsapp: "",
  email: "",
  city: "",
  address: "",
  insurance: "",
  insuranceNumber: "",
  allergies: "",
  medications: "",
  emergencyContact: "",
  notes: "",
};

export default function PatientsList() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [term, setTerm] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Patient | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => PatientService.subscribeAll(setPatients), []);

  // Atalhos vindos de outras telas: ?novo=1 abre o cadastro; ?paciente=ID abre a ficha.
  useEffect(() => {
    if (params.get("novo") === "1" && can("patients", "create")) {
      openCreate();
      setParams({}, { replace: true });
    }
    const pid = params.get("paciente");
    if (pid) {
      setDetailId(pid);
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const filtered = useMemo(() => PatientService.search(patients, term), [patients, term]);
  const detail = patients.find((p) => p.id === detailId) || null;

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setFormOpen(true);
  }
  function openEdit(p: Patient) {
    const { id, createdAt, updatedAt, ...rest } = p;
    setEditing(p);
    setForm({ ...EMPTY, ...rest });
    setError(null);
    setFormOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim()) return setError("Informe o nome do paciente.");
    if (!form.phone.trim()) return setError("Informe um telefone para contato.");
    setSaving(true);
    try {
      if (editing) await PatientService.update(editing.id, form);
      else await PatientService.create(form);
      setFormOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!toDelete) return;
    try {
      await PatientService.remove(toDelete.id);
    } catch (err: unknown) {
      alert(errorMessage(err) || "Não foi possível excluir.");
    }
    setToDelete(null);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Pacientes" subtitle="Cadastro, dados de saúde e acesso rápido ao prontuário." icon="users">
        {can("patients", "create") && (
          <button className="btn-primary" onClick={openCreate}>
            <span aria-hidden="true">+</span> Novo paciente
          </button>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchField value={term} onChange={setTerm} placeholder="Nome, CPF, telefone ou convênio..." className="w-full max-w-sm" />
        <span className="text-sm text-mist-500">
          {filtered.length} de {patients.length} paciente(s)
        </span>
      </div>

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState
            icon="users"
            title={patients.length === 0 ? "Nenhum paciente cadastrado" : "Nenhum paciente encontrado"}
            text={patients.length === 0 ? "Cadastre o primeiro paciente para começar a agendar consultas." : "Tente outro termo de busca."}
            action={patients.length === 0 && can("patients", "create") ? <button className="btn-primary" onClick={openCreate}>Cadastrar paciente</button> : undefined}
          />
        ) : (
          <table className="table-shell">
            <thead>
              <tr>
                <th>Paciente</th>
                <th>Telefone</th>
                <th>Convênio</th>
                <th>Alertas</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td>
                    <button className="text-left font-semibold text-mist-100 hover:text-steel" onClick={() => setDetailId(p.id)}>
                      {p.fullName}
                    </button>
                    {p.birthDate && <p className="text-xs text-mist-500">{ageFromBirth(p.birthDate)}</p>}
                  </td>
                  <td>{phoneOrDash(p.phone)}</td>
                  <td>{p.insurance || "Particular"}</td>
                  <td>{p.allergies ? <Pill tone="warn">Alergia</Pill> : <span className="text-mist-700">—</span>}</td>
                  <td className="flex justify-end gap-2">
                    <button className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => setDetailId(p.id)}>
                      Abrir ficha
                    </button>
                    {can("patients", "edit") && (
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(p)}>
                        Editar
                      </button>
                    )}
                    {can("patients", "delete") && (
                      <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToDelete(p)}>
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

      {detail && <PatientDetail patient={detail} onClose={() => setDetailId(null)} />}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Editar paciente" : "Novo paciente"} wide>
        <form onSubmit={save} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome completo *" className="sm:col-span-2">
              <input required autoFocus value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </Field>
            <Field label="Telefone *">
              <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="WhatsApp">
              <input value={form.whatsapp || ""} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
            </Field>
            <Field label="Data de nascimento">
              <input type="date" value={form.birthDate || ""} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
            </Field>
            <Field label="Sexo">
              <select value={form.sex || ""} onChange={(e) => setForm({ ...form, sex: (e.target.value || undefined) as Patient["sex"] })}>
                <option value="">Não informado</option>
                <option value="F">Feminino</option>
                <option value="M">Masculino</option>
                <option value="O">Outro</option>
              </select>
            </Field>
            <Field label="CPF">
              <input value={form.cpf || ""} onChange={(e) => setForm({ ...form, cpf: e.target.value })} inputMode="numeric" />
            </Field>
            <Field label="E-mail">
              <input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Cidade">
              <input value={form.city || ""} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label="Endereço">
              <input value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Field>
          </div>

          <div className="border-t border-ink-600 pt-5">
            <p className="mb-3 text-sm font-bold text-mist-100">Saúde e convênio</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Convênio / plano" hint="Deixe vazio para paciente particular.">
                <input value={form.insurance || ""} onChange={(e) => setForm({ ...form, insurance: e.target.value })} />
              </Field>
              <Field label="Nº da carteirinha">
                <input value={form.insuranceNumber || ""} onChange={(e) => setForm({ ...form, insuranceNumber: e.target.value })} />
              </Field>
              <Field label="Alergias">
                <textarea rows={2} value={form.allergies || ""} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="Ex.: dipirona, látex" />
              </Field>
              <Field label="Medicamentos em uso">
                <textarea rows={2} value={form.medications || ""} onChange={(e) => setForm({ ...form, medications: e.target.value })} />
              </Field>
              <Field label="Contato de emergência" className="sm:col-span-2">
                <input value={form.emergencyContact || ""} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} placeholder="Nome e telefone" />
              </Field>
              <Field label="Observações" className="sm:col-span-2">
                <textarea rows={2} value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Field>
            </div>
          </div>

          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" disabled={saving}>
              {saving ? "Salvando..." : "Salvar paciente"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Excluir paciente"
        message={`Tem certeza que deseja excluir ${toDelete?.fullName}? Pacientes com consultas ou prontuário não podem ser excluídos.`}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
        danger
      />
    </div>
  );
}
