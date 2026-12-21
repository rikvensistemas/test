import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { EmptyState, Field, Notice, Pill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useProductSales } from "../../hooks/useProductSales";
import { AppointmentService } from "../../services/AppointmentService";
import { LogService } from "../../services/LogService";
import { MedicalRecordService } from "../../services/MedicalRecordService";
import { StaffService } from "../../services/StaffService";
import { Appointment, APPOINTMENT_STATUS_LABELS, MedicalRecord, Patient, StaffMember } from "../../types";
import { ageFromBirth, dateBR, todayYMD } from "../../utils/dates";
import { brl } from "../../utils/segmentPayments";
import { APPOINTMENT_TONE } from "../../utils/statusTones";

import { errorMessage } from "../../utils/errors";
type Tab = "prontuario" | "consultas";

const EMPTY_RECORD = {
  date: todayYMD(),
  staffName: "",
  complaint: "",
  diagnosis: "",
  conduct: "",
  prescription: "",
  notes: "",
};

/** Ficha do paciente: dados de saúde, prontuário (evolução) e histórico de consultas. */
export function PatientDetail({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const sellsProducts = useProductSales().enabled;
  const [tab, setTab] = useState<Tab>("prontuario");
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MedicalRecord | null>(null);
  const [form, setForm] = useState(EMPTY_RECORD);
  const [toDelete, setToDelete] = useState<MedicalRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canSeeRecords = can("records", "view");

  useEffect(() => AppointmentService.subscribeByPatient(patient.id, setAppointments), [patient.id]);
  useEffect(() => StaffService.subscribeAll(setStaff), []);
  useEffect(() => {
    if (!canSeeRecords) return;
    return MedicalRecordService.subscribeByPatient(patient.id, setRecords);
  }, [patient.id, canSeeRecords]);

  function openNew() {
    setEditing(null);
    setForm({ ...EMPTY_RECORD, date: todayYMD() });
    setError(null);
    setFormOpen(true);
  }
  function openEdit(r: MedicalRecord) {
    setEditing(r);
    setForm({
      date: r.date,
      staffName: r.staffName,
      complaint: r.complaint,
      diagnosis: r.diagnosis || "",
      conduct: r.conduct || "",
      prescription: r.prescription || "",
      notes: r.notes || "",
    });
    setError(null);
    setFormOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.complaint.trim()) return setError("Descreva a queixa ou o motivo do atendimento.");
    setSaving(true);
    try {
      if (editing) {
        await MedicalRecordService.update(editing.id, form);
      } else {
        await MedicalRecordService.create({
          ...form,
          patientId: patient.id,
          createdBy: user?.id || "",
          createdByName: user?.name || "",
        });
      }
      await LogService.record({
        userId: user?.id || "",
        userName: user?.name || "",
        action: editing ? "prontuario_editado" : "prontuario_criado",
        module: "records",
        recordId: patient.id,
        details: `Prontuário de ${patient.fullName}`,
      });
      setFormOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar a anotação.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!toDelete) return;
    await MedicalRecordService.remove(toDelete.id);
    await LogService.record({
      userId: user?.id || "",
      userName: user?.name || "",
      action: "prontuario_excluido",
      module: "records",
      recordId: patient.id,
      details: `Anotação de ${dateBR(toDelete.date)} excluída do prontuário de ${patient.fullName}`,
    });
    setToDelete(null);
  }

  const age = ageFromBirth(patient.birthDate);

  return (
    <>
    <Modal open onClose={onClose} title={patient.fullName} wide>
      <div className="space-y-5">
        {/* Resumo */}
        <div className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mist-500">Contato</p>
            <p className="mt-0.5 text-mist-100">{patient.phone || "—"}</p>
            {patient.email && <p className="text-mist-500">{patient.email}</p>}
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mist-500">Nascimento</p>
            <p className="mt-0.5 text-mist-100">{patient.birthDate ? `${dateBR(patient.birthDate)}${age ? ` · ${age}` : ""}` : "—"}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mist-500">Convênio</p>
            <p className="mt-0.5 text-mist-100">{patient.insurance ? `${patient.insurance}${patient.insuranceNumber ? ` · ${patient.insuranceNumber}` : ""}` : "Particular"}</p>
          </div>
        </div>

        {(patient.allergies || patient.medications) && (
          <div className="grid gap-3 sm:grid-cols-2">
            {patient.allergies && (
              <Notice tone="warn">
                <b>Alergias:</b> {patient.allergies}
              </Notice>
            )}
            {patient.medications && (
              <div className="rounded-lg border border-ink-600 bg-ink-700/40 px-3 py-2 text-sm text-mist-300">
                <b>Medicamentos em uso:</b> {patient.medications}
              </div>
            )}
          </div>
        )}

        {/* Abas */}
        <div className="seg">
          {(["prontuario", "consultas"] as Tab[]).map((t) => (
            <button key={t} type="button" className={`seg-item ${tab === t ? "seg-item-active" : ""}`} onClick={() => setTab(t)}>
              {t === "prontuario" ? `Prontuário${canSeeRecords ? ` (${records.length})` : ""}` : `Consultas (${appointments.length})`}
            </button>
          ))}
        </div>

        {tab === "prontuario" && (
          <section aria-label="Prontuário">
            {!canSeeRecords ? (
              <Notice tone="warn">Você não tem permissão para ver o prontuário. Peça ao administrador para liberar o módulo “Prontuário”.</Notice>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm text-mist-500">Anotações de cada atendimento, da mais recente para a mais antiga.</p>
                  {can("records", "create") && (
                    <button className="btn-primary !py-1.5 text-sm" onClick={openNew}>
                      + Nova anotação
                    </button>
                  )}
                </div>
                {records.length === 0 ? (
                  <div className="card">
                    <EmptyState icon="fileText" title="Prontuário vazio" text="As anotações dos atendimentos deste paciente aparecem aqui." />
                  </div>
                ) : (
                  <ol className="space-y-3">
                    {records.map((r) => (
                      <li key={r.id} className="card p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="text-sm font-bold text-mist-100">
                            {dateBR(r.date)} <span className="font-normal text-mist-500">· {r.staffName || "Profissional não informado"}</span>
                          </p>
                          <div className="flex gap-1">
                            {can("records", "edit") && (
                              <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openEdit(r)}>
                                Editar
                              </button>
                            )}
                            {can("records", "delete") && (
                              <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToDelete(r)}>
                                Excluir
                              </button>
                            )}
                          </div>
                        </div>
                        <dl className="mt-2 space-y-2 text-sm">
                          {(
                            [
                              ["Queixa / motivo", r.complaint],
                              ["Diagnóstico", r.diagnosis],
                              ["Conduta / procedimento", r.conduct],
                              ["Prescrição", r.prescription],
                              ["Observações", r.notes],
                            ] as [string, string | undefined][]
                          )
                            .filter(([, v]) => v && v.trim())
                            .map(([k, v]) => (
                              <div key={k}>
                                <dt className="text-[11px] font-bold uppercase tracking-wider text-mist-500">{k}</dt>
                                <dd className="whitespace-pre-wrap text-mist-100">{v}</dd>
                              </div>
                            ))}
                        </dl>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </section>
        )}

        {tab === "consultas" && (
          <section aria-label="Consultas">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm text-mist-500">Histórico de agendamentos deste paciente.</p>
              <div className="flex flex-wrap gap-2">
                {sellsProducts && can("sales", "create") && (
                  <button className="btn-secondary !py-1.5 text-sm" onClick={() => navigate(`/vendas?nova=1&cliente=${patient.id}`)}>
                    Vender produto
                  </button>
                )}
                {can("appointments", "create") && (
                  <button className="btn-primary !py-1.5 text-sm" onClick={() => navigate(`/consultas?novo=1&paciente=${patient.id}`)}>
                    + Agendar consulta
                  </button>
                )}
              </div>
            </div>
            {appointments.length === 0 ? (
              <div className="card">
                <EmptyState icon="calendar" title="Nenhuma consulta ainda" />
              </div>
            ) : (
              <div className="card overflow-x-auto">
                <table className="table-shell">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Procedimento</th>
                      <th>Profissional</th>
                      <th>Situação</th>
                      <th>Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.map((a) => (
                      <tr key={a.id}>
                        <td>
                          {dateBR(a.date)} {a.time}
                        </td>
                        <td>{a.serviceName}</td>
                        <td>{a.staffName}</td>
                        <td>
                          <Pill tone={APPOINTMENT_TONE[a.status]}>{APPOINTMENT_STATUS_LABELS[a.status]}</Pill>
                        </td>
                        <td>{brl(Math.max(0, a.price - (a.discount || 0)))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </Modal>

      {/* Anotação do prontuário */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? "Editar anotação" : "Nova anotação no prontuário"} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Data do atendimento">
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Profissional">
              <select value={form.staffName} onChange={(e) => setForm({ ...form, staffName: e.target.value })}>
                <option value="">Selecione...</option>
                {staff
                  .filter((s) => s.active || s.name === form.staffName)
                  .map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </Field>
          </div>
          <Field label="Queixa / motivo do atendimento *">
            <textarea required rows={2} autoFocus value={form.complaint} onChange={(e) => setForm({ ...form, complaint: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Diagnóstico">
              <textarea rows={3} value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} />
            </Field>
            <Field label="Conduta / procedimento realizado">
              <textarea rows={3} value={form.conduct} onChange={(e) => setForm({ ...form, conduct: e.target.value })} />
            </Field>
          </div>
          <Field label="Prescrição">
            <textarea rows={2} value={form.prescription} onChange={(e) => setForm({ ...form, prescription: e.target.value })} />
          </Field>
          <Field label="Observações">
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" disabled={saving}>
              {saving ? "Salvando..." : "Salvar anotação"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Excluir anotação"
        message="Tem certeza? A exclusão fica registrada nos logs do sistema."
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
        danger
      />
    </>
  );
}
