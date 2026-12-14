import React, { useState } from "react";
import { ConfirmDialog, Modal } from "../../components/Modal";
import { ImageUpload } from "../../components/ImageUpload";
import { EmptyState, Field, Notice, Pill } from "../../components/ui";
import { BookingServiceTypes } from "../../services/BookingService";
import { BookingPaymentMode, BookingService, BookingStaff, BOOKING_PAYMENT_MODE_LABELS } from "../../types";
import { amountDueFor, MAX_BOOKING_MIN } from "../../utils/booking";
import { SegmentId } from "../../utils/segments";
import { brl } from "../../utils/segmentPayments";

import { errorMessage } from "../../utils/errors";
type Form = Omit<BookingService, "id" | "createdAt" | "updatedAt">;

const EMPTY: Form = {
  name: "",
  description: "",
  category: "",
  imageUrl: "",
  durationMin: 30,
  bufferMin: 0,
  price: 0,
  paymentMode: "free",
  depositType: "percent",
  depositValue: 30,
  staffIds: [],
  active: true,
  order: 0,
};

/** Ideias de tipos de agendamento para começar rápido (só preenche o formulário). */
const SUGGESTIONS: Record<SegmentId, { name: string; durationMin: number; price: number; category?: string }[]> = {
  barbearia: [
    { name: "Corte masculino", durationMin: 30, price: 40, category: "Cabelo" },
    { name: "Barba", durationMin: 30, price: 30, category: "Barba" },
    { name: "Corte + barba", durationMin: 60, price: 65, category: "Combos" },
    { name: "Sobrancelha", durationMin: 15, price: 15, category: "Cabelo" },
    { name: "Corte feminino", durationMin: 60, price: 80, category: "Cabelo" },
    { name: "Escova", durationMin: 45, price: 50, category: "Cabelo" },
  ],
  locacao: [
    { name: "Prova de roupa", durationMin: 45, price: 0 },
    { name: "Retirada do pedido", durationMin: 20, price: 0 },
    { name: "Atendimento / consultoria", durationMin: 30, price: 0 },
  ],
  clinica: [
    { name: "Consulta", durationMin: 30, price: 0 },
    { name: "Retorno", durationMin: 20, price: 0 },
    { name: "Avaliação", durationMin: 45, price: 0 },
  ],
  oficina: [
    { name: "Orçamento", durationMin: 30, price: 0 },
    { name: "Diagnóstico", durationMin: 45, price: 0 },
    { name: "Revisão", durationMin: 90, price: 0 },
  ],
  loja: [
    { name: "Atendimento personalizado", durationMin: 30, price: 0 },
    { name: "Retirada de pedido", durationMin: 15, price: 0 },
  ],
};

export function BookingServicesTab({ services, staff, segment }: { services: BookingService[]; staff: BookingStaff[]; segment: SegmentId }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BookingService | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<BookingService | null>(null);

  const staffName = (id: string) => staff.find((s) => s.id === id)?.name || "—";
  const sorted = [...services].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));

  function openCreate(preset?: { name: string; durationMin: number; price: number; category?: string }) {
    setEditing(null);
    setForm({ ...EMPTY, ...(preset || {}), order: services.length });
    setError(null);
    setOpen(true);
  }
  function openEdit(s: BookingService) {
    setEditing(s);
    setForm({ ...EMPTY, ...s });
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError("Dê um nome para este tipo de agendamento.");
    if (form.durationMin < 5) return setError("A duração precisa ser de pelo menos 5 minutos.");
    if (form.durationMin + form.bufferMin > MAX_BOOKING_MIN) return setError(`Duração + intervalo podem ter no máximo ${MAX_BOOKING_MIN / 60} horas.`);
    if (form.price < 0) return setError("O valor não pode ser negativo.");
    if (form.paymentMode !== "free" && form.price <= 0) return setError("Para cobrar, informe o valor do serviço.");
    if (form.paymentMode === "deposit" && (form.depositValue <= 0 || (form.depositType === "percent" && form.depositValue > 100))) return setError("Informe um sinal válido (de 1% a 100%, ou um valor em reais).");
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), description: form.description?.trim() || "", category: form.category?.trim() || "" };
      if (editing) await BookingServiceTypes.update(editing.id, data);
      else await BookingServiceTypes.create(data);
      setOpen(false);
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  const toggleStaff = (id: string) => setForm((f) => ({ ...f, staffIds: f.staffIds.includes(id) ? f.staffIds.filter((x) => x !== id) : [...f.staffIds, id] }));
  const due = amountDueFor(form);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-mist-500">
          Aqui você decide quais tipos de agendamento existem, quanto duram, quem atende e se são pagos ou gratuitos. Só os <strong>ativos</strong> aparecem para o cliente.
        </p>
        <button className="btn-primary" onClick={() => openCreate()}>
          <span aria-hidden="true">+</span> Novo tipo
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="tag"
            title="Nenhum tipo de agendamento ainda"
            text="Crie o primeiro (ou comece por uma sugestão) para a página de agendamento ter o que oferecer."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS[segment].map((s) => (
                  <button key={s.name} className="btn-secondary text-sm" onClick={() => openCreate(s)}>
                    + {s.name}
                  </button>
                ))}
              </div>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {sorted.map((s) => (
            <li key={s.id} className={`card p-4 ${s.active ? "" : "opacity-60"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-bold text-mist-100">{s.name}</p>
                  {s.category && <p className="text-xs text-steel">{s.category}</p>}
                  <p className="mt-1 text-sm text-mist-300">
                    {s.durationMin} min{s.bufferMin ? ` (+${s.bufferMin} de intervalo)` : ""} · {s.price > 0 ? brl(s.price) : "Sem valor"}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Pill tone={s.active ? "success" : "neutral"}>{s.active ? "Na página" : "Oculto"}</Pill>
                  <Pill tone={s.paymentMode === "free" ? "neutral" : "champagne"}>
                    {s.paymentMode === "free" ? "Gratuito" : s.paymentMode === "full" ? `Pago: ${brl(amountDueFor(s))}` : `Sinal: ${brl(amountDueFor(s))}`}
                  </Pill>
                </div>
              </div>
              <p className="mt-2 text-xs text-mist-500">Atende: {s.staffIds?.length ? s.staffIds.map(staffName).join(", ") : "toda a equipe ativa"}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => openEdit(s)}>
                  Editar
                </button>
                <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => BookingServiceTypes.update(s.id, { active: !s.active })}>
                  {s.active ? "Ocultar da página" : "Mostrar na página"}
                </button>
                <button className="btn-ghost !px-3 !py-1.5 text-xs text-danger" onClick={() => setToDelete(s)}>
                  Excluir
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Editar tipo de agendamento" : "Novo tipo de agendamento"} wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome (o que o cliente vê)">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} autoFocus placeholder="Ex.: Corte + barba" />
            </Field>
            <Field label="Categoria (opcional)" hint="Agrupa os serviços na página.">
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} maxLength={40} placeholder="Ex.: Cabelo" />
            </Field>
            <Field label="Descrição (opcional)" className="sm:col-span-2">
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} maxLength={200} />
            </Field>
            <Field label="Duração (minutos)">
              <input type="number" min={5} step={5} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Intervalo depois (min)" hint="Tempo de limpeza/preparo que bloqueia a agenda.">
              <input type="number" min={0} step={5} value={form.bufferMin} onChange={(e) => setForm({ ...form, bufferMin: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Valor do serviço (R$)">
              <input type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Cobrança no agendamento">
              <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value as BookingPaymentMode })}>
                {(Object.keys(BOOKING_PAYMENT_MODE_LABELS) as BookingPaymentMode[]).map((m) => (
                  <option key={m} value={m}>
                    {BOOKING_PAYMENT_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </Field>
            {form.paymentMode === "deposit" && (
              <>
                <Field label="Tipo de sinal">
                  <select value={form.depositType} onChange={(e) => setForm({ ...form, depositType: e.target.value as "fixed" | "percent" })}>
                    <option value="percent">Porcentagem do valor</option>
                    <option value="fixed">Valor fixo (R$)</option>
                  </select>
                </Field>
                <Field label={form.depositType === "percent" ? "Sinal (%)" : "Sinal (R$)"}>
                  <input type="number" min={0} step="0.01" value={form.depositValue} onChange={(e) => setForm({ ...form, depositValue: Number(e.target.value) || 0 })} />
                </Field>
              </>
            )}
          </div>
          {form.paymentMode !== "free" && form.price > 0 && (
            <Notice tone="warn">
              O cliente verá <strong>{brl(due)}</strong> para pagar por Pix ao agendar. A confirmação do pagamento é manual: você confere o Pix na sua conta e registra em “Pagamento” no agendamento.
            </Notice>
          )}

          <div>
            <label>Quem pode atender</label>
            {staff.length === 0 ? (
              <p className="text-xs text-warn">Cadastre a equipe na aba “Equipe e horários” — sem ninguém ativo, nenhum horário aparece para o cliente.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {staff.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleStaff(p.id)}
                      aria-pressed={form.staffIds.includes(p.id)}
                      className={`rounded-full border px-3 py-1 text-sm font-semibold ${form.staffIds.includes(p.id) ? "border-steel bg-steel text-on-diamond" : "border-ink-600 bg-ink-700 text-mist-300"} ${p.active ? "" : "opacity-50"}`}
                    >
                      {p.name}
                      {!p.active && " (inativo)"}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-mist-500">{form.staffIds.length === 0 ? "Nenhuma marcada = qualquer pessoa ativa da equipe pode atender." : "Só as pessoas marcadas aparecem para este serviço."}</p>
              </>
            )}
          </div>

          <Field label="Foto do serviço (opcional)">
            <ImageUpload value={form.imageUrl} onChange={(url) => setForm({ ...form, imageUrl: url })} folder="agendamentos" maxKB={100} />
          </Field>

          <label className="flex items-center gap-2 !mb-0">
            <input type="checkbox" className="!w-auto" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Disponível na página de agendamento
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
        title="Excluir este tipo?"
        message="Ele some da página. Os agendamentos já feitos continuam no histórico."
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          const s = toDelete;
          setToDelete(null);
          if (s) await BookingServiceTypes.remove(s.id);
        }}
      />
    </div>
  );
}
