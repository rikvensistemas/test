import React, { useState } from "react";
import { ConfirmDialog, Modal } from "../../components/Modal";
import { ImageUpload } from "../../components/ImageUpload";
import { EmptyState, Field, Notice, Pill } from "../../components/ui";
import { BookingStaffService } from "../../services/BookingService";
import { BookingStaff, TimeRange } from "../../types";
import { defaultWeekly, WEEKDAYS } from "../../utils/booking";
import { dateBR } from "../../utils/dates";
import { timeToMin } from "../../utils/scheduling";

import { errorMessage } from "../../utils/errors";
type Form = Omit<BookingStaff, "id" | "createdAt" | "updatedAt">;

const COLORS = ["#2f6fa3", "#0f766e", "#c2410c", "#6d28d9", "#be185d", "#b45309", "#0e7490", "#15803d"];

const EMPTY: Form = {
  name: "",
  role: "",
  photoUrl: "",
  bio: "",
  color: COLORS[0],
  active: true,
  weekly: defaultWeekly(),
  breaks: [{ start: "12:00", end: "13:00" }],
  timeOff: [],
};

/** "Seg–Sex 09:00–18:00 · Sáb 09:00–13:00" */
function summary(weekly: Record<string, TimeRange[]>): string {
  const parts = WEEKDAYS.filter((d) => (weekly?.[d.key] || []).length > 0).map((d) => `${d.short} ${weekly[d.key].map((r) => `${r.start}–${r.end}`).join(" e ")}`);
  return parts.length ? parts.join(" · ") : "Sem horários de trabalho";
}

function rangesError(label: string, list: TimeRange[]): string | null {
  const sorted = [...list].sort((a, b) => timeToMin(a.start) - timeToMin(b.start));
  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    if (!r.start || !r.end) return `${label}: preencha o início e o fim.`;
    if (timeToMin(r.end) <= timeToMin(r.start)) return `${label}: o fim precisa ser depois do início (${r.start}–${r.end}).`;
    if (i > 0 && timeToMin(r.start) < timeToMin(sorted[i - 1].end)) return `${label}: dois horários se sobrepõem.`;
  }
  return null;
}

export function BookingStaffTab({ staff }: { staff: BookingStaff[] }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BookingStaff | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<BookingStaff | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [offDate, setOffDate] = useState("");
  const [offAll, setOffAll] = useState(true);
  const [offStart, setOffStart] = useState("12:00");
  const [offEnd, setOffEnd] = useState("14:00");

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, color: COLORS[staff.length % COLORS.length], weekly: defaultWeekly(), breaks: [{ start: "12:00", end: "13:00" }], timeOff: [] });
    setError(null);
    setOpen(true);
  }
  function openEdit(s: BookingStaff) {
    setEditing(s);
    setForm({ ...EMPTY, ...s, weekly: { ...defaultWeekly(), ...(s.weekly || {}) }, breaks: s.breaks || [], timeOff: s.timeOff || [] });
    setError(null);
    setOpen(true);
  }

  const setDay = (key: string, ranges: TimeRange[]) => setForm((f) => ({ ...f, weekly: { ...f.weekly, [key]: ranges } }));
  const patchRange = (key: string, i: number, patch: Partial<TimeRange>) => setDay(key, form.weekly[key].map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  function copyMondayToWeekdays() {
    const mon = form.weekly["1"] || [];
    setForm((f) => ({ ...f, weekly: { ...f.weekly, "2": [...mon], "3": [...mon], "4": [...mon], "5": [...mon] } }));
  }

  function addTimeOff() {
    if (!offDate) return;
    if (!offAll && timeToMin(offEnd) <= timeToMin(offStart)) return setError("Na folga parcial, o fim precisa ser depois do início.");
    setError(null);
    setForm((f) => ({
      ...f,
      timeOff: [...f.timeOff, { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: offDate, allDay: offAll, ...(offAll ? {} : { start: offStart, end: offEnd }) }].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    setOffDate("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Informe o nome.");
    for (const d of WEEKDAYS) {
      const err = rangesError(d.label, form.weekly[d.key] || []);
      if (err) return setError(err);
    }
    const be = rangesError("Pausas", form.breaks);
    if (be) return setError(be);
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), role: form.role?.trim() || "", bio: form.bio?.trim() || "" };
      if (editing) await BookingStaffService.update(editing.id, data);
      else await BookingStaffService.create(data);
      setOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-mist-500">
          Quem atende os clientes e em quais horários. Cada pessoa tem a própria agenda: os horários que o cliente vê já descontam o que está ocupado, as pausas e as folgas.
        </p>
        <button className="btn-primary" onClick={openCreate}>
          <span aria-hidden="true">+</span> Nova pessoa
        </button>
      </div>

      {staff.length === 0 ? (
        <div className="card">
          <EmptyState icon="users" title="Ninguém na equipe ainda" text="Cadastre quem atende (você mesmo também) e defina os dias e horários de trabalho." action={<button className="btn-primary" onClick={openCreate}>Cadastrar a primeira pessoa</button>} />
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {staff.map((s) => (
            <li key={s.id} className={`card p-4 ${s.active ? "" : "opacity-60"}`}>
              <div className="flex items-start gap-3">
                {s.photoUrl ? (
                  <img src={s.photoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white" style={{ background: s.color || "#64748b" }}>
                    {s.name.trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-mist-100">{s.name}</p>
                  {s.role && <p className="text-xs text-steel">{s.role}</p>}
                  <p className="mt-1 text-xs text-mist-500">{summary(s.weekly)}</p>
                </div>
                <Pill tone={s.active ? "success" : "neutral"}>{s.active ? "Ativo" : "Inativo"}</Pill>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => openEdit(s)}>
                  Horários e dados
                </button>
                <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => BookingStaffService.update(s.id, { active: !s.active })}>
                  {s.active ? "Desativar" : "Ativar"}
                </button>
                <button
                  className="btn-ghost !px-3 !py-1.5 text-xs text-danger"
                  onClick={() => {
                    setDeleteError(null);
                    setToDelete(s);
                  }}
                >
                  Excluir
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Editar ${editing.name}` : "Nova pessoa da equipe"} wide>
        <form onSubmit={save} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome (aparece na página)">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} autoFocus />
            </Field>
            <Field label="Função (opcional)">
              <input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} maxLength={40} placeholder="Ex.: Barbeiro, Cabeleireira, Esteticista" />
            </Field>
            <Field label="Apresentação curta (opcional)" className="sm:col-span-2">
              <input value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} maxLength={140} />
            </Field>
            <Field label="Foto (opcional)">
              <ImageUpload value={form.photoUrl} onChange={(url) => setForm({ ...form, photoUrl: url })} folder="agendamentos" maxKB={150} />
            </Field>
            <div>
              <label>Cor na agenda</label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={form.color === c} onClick={() => setForm({ ...form, color: c })} className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-ink-800 ${form.color === c ? "ring-2 ring-mist-100" : ""}`} style={{ background: c }} />
                ))}
              </div>
            </div>
          </div>

          {/* ------------------------- horários de trabalho ------------------------- */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg text-mist-100">Horários de trabalho</h3>
              <button type="button" className="btn-ghost text-xs" onClick={copyMondayToWeekdays}>
                Copiar horário de segunda para terça–sexta
              </button>
            </div>
            <div className="divide-y divide-ink-600 rounded-xl border border-ink-600">
              {WEEKDAYS.map((d) => {
                const ranges = form.weekly[d.key] || [];
                const works = ranges.length > 0;
                return (
                  <div key={d.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <label className="flex w-40 items-center gap-2 !mb-0 text-sm font-semibold text-mist-100">
                      <input type="checkbox" className="!w-auto" checked={works} onChange={(e) => setDay(d.key, e.target.checked ? [{ start: "09:00", end: "18:00" }] : [])} />
                      {d.label}
                    </label>
                    {!works ? (
                      <span className="text-xs text-mist-500">Folga</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {ranges.map((r, i) => (
                          <span key={i} className="flex items-center gap-1.5 rounded-lg bg-ink-700 px-2 py-1">
                            <input type="time" step={900} value={r.start} onChange={(e) => patchRange(d.key, i, { start: e.target.value })} className="!w-28 !py-1" aria-label={`${d.label} início`} />
                            <span className="text-xs text-mist-500">às</span>
                            <input type="time" step={900} value={r.end} onChange={(e) => patchRange(d.key, i, { end: e.target.value })} className="!w-28 !py-1" aria-label={`${d.label} fim`} />
                            {ranges.length > 1 && (
                              <button type="button" className="text-danger" aria-label="Remover faixa" onClick={() => setDay(d.key, ranges.filter((_, idx) => idx !== i))}>
                                ✕
                              </button>
                            )}
                          </span>
                        ))}
                        <button type="button" className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setDay(d.key, [...ranges, { start: "14:00", end: "18:00" }])}>
                          + faixa
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-mist-500">Dica: para um intervalo de almoço, use as pausas abaixo ou crie duas faixas no dia (manhã e tarde).</p>
          </div>

          {/* ------------------------- pausas diárias ------------------------- */}
          <div>
            <h3 className="mb-2 font-display text-lg text-mist-100">Pausas todos os dias</h3>
            <div className="space-y-2">
              {form.breaks.map((b, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="time" step={900} value={b.start} onChange={(e) => setForm({ ...form, breaks: form.breaks.map((x, idx) => (idx === i ? { ...x, start: e.target.value } : x)) })} className="!w-32" aria-label="Início da pausa" />
                  <span className="text-xs text-mist-500">às</span>
                  <input type="time" step={900} value={b.end} onChange={(e) => setForm({ ...form, breaks: form.breaks.map((x, idx) => (idx === i ? { ...x, end: e.target.value } : x)) })} className="!w-32" aria-label="Fim da pausa" />
                  <button type="button" className="btn-ghost !px-2 text-xs text-danger" onClick={() => setForm({ ...form, breaks: form.breaks.filter((_, idx) => idx !== i) })}>
                    remover
                  </button>
                </div>
              ))}
              <button type="button" className="btn-ghost text-xs" onClick={() => setForm({ ...form, breaks: [...form.breaks, { start: "12:00", end: "13:00" }] })}>
                + pausa
              </button>
            </div>
          </div>

          {/* ------------------------- folgas ------------------------- */}
          <div>
            <h3 className="mb-2 font-display text-lg text-mist-100">Folgas e dias bloqueados</h3>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label>Dia</label>
                <input type="date" value={offDate} onChange={(e) => setOffDate(e.target.value)} className="!w-44" />
              </div>
              <label className="flex items-center gap-2 !mb-2 text-sm">
                <input type="checkbox" className="!w-auto" checked={offAll} onChange={(e) => setOffAll(e.target.checked)} /> Dia todo
              </label>
              {!offAll && (
                <>
                  <input type="time" step={900} value={offStart} onChange={(e) => setOffStart(e.target.value)} className="!w-28" aria-label="Início da folga" />
                  <input type="time" step={900} value={offEnd} onChange={(e) => setOffEnd(e.target.value)} className="!w-28" aria-label="Fim da folga" />
                </>
              )}
              <button type="button" className="btn-secondary mb-1" disabled={!offDate} onClick={addTimeOff}>
                Adicionar
              </button>
            </div>
            {form.timeOff.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {form.timeOff.map((o) => (
                  <li key={o.id} className="flex items-center gap-2 rounded-full bg-ink-700 px-3 py-1 text-xs text-mist-300">
                    {dateBR(o.date)} {o.allDay ? "· dia todo" : `· ${o.start}–${o.end}`}
                    <button type="button" className="text-danger" aria-label="Remover folga" onClick={() => setForm({ ...form, timeOff: form.timeOff.filter((x) => x.id !== o.id) })}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1 text-[11px] text-mist-500">Agendamentos que já existem nesses dias não são cancelados sozinhos — remarque-os na agenda.</p>
          </div>

          <label className="flex items-center gap-2 !mb-0">
            <input type="checkbox" className="!w-auto" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Recebe agendamentos pela página
          </label>

          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button className="btn-primary" disabled={saving}>
              {saving ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        danger
        title={deleteError ? "Não foi possível excluir" : "Excluir esta pessoa?"}
        message={deleteError || "Ela deixa de aparecer na página. Quem já tem agendamentos só pode ser desativado."}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (deleteError || !toDelete) return setToDelete(null);
          try {
            await BookingStaffService.remove(toDelete.id);
            setToDelete(null);
          } catch (e: unknown) {
            setDeleteError(errorMessage(e) || "Erro ao excluir.");
          }
        }}
      />
    </div>
  );
}
