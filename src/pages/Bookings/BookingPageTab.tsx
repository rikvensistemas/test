import React, { useEffect, useState } from "react";
import { ImageUpload } from "../../components/ImageUpload";
import { Field, Notice, Pill } from "../../components/ui";
import { BookingConfigService } from "../../services/BookingService";
import { BookingConfig, BookingService, BookingStaff, PixKeyType, PIX_KEY_TYPE_LABELS } from "../../types";
import { bookingPublicUrl, formatPhone } from "../../utils/booking";
import { dateBR } from "../../utils/dates";

import { errorMessage } from "../../utils/errors";
const COLORS = ["#2f6fa3", "#0f766e", "#c2410c", "#6d28d9", "#be185d", "#b45309", "#0e7490", "#15803d", "#111827"];

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-600 bg-ink-800 p-3 !mb-0">
      <input type="checkbox" className="!w-auto mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-semibold text-mist-100">{label}</span>
        {hint && <span className="block text-xs text-mist-500">{hint}</span>}
      </span>
    </label>
  );
}

export function BookingPageTab({
  config,
  exists,
  tenantId,
  services,
  staff,
}: {
  config: BookingConfig;
  exists: boolean;
  tenantId: string;
  services: BookingService[];
  staff: BookingStaff[];
}) {
  const [draft, setDraft] = useState<BookingConfig>(config);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [closeDate, setCloseDate] = useState("");

  useEffect(() => {
    if (!dirty) setDraft(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const set = (patch: Partial<BookingConfig>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setMsg(null);
  };

  const url = bookingPublicUrl(tenantId);
  const activeServices = services.filter((s) => s.active).length;
  const workingStaff = staff.filter((s) => s.active && Object.values(s.weekly || {}).some((r) => r.length > 0)).length;
  const ready = activeServices > 0 && workingStaff > 0;

  async function save(next = draft) {
    setSaving(true);
    setMsg(null);
    try {
      if (next.pix.enabled && (!next.pix.key.trim() || !next.pix.beneficiary.trim() || !next.pix.city.trim())) {
        throw new Error("Para ativar o Pix, preencha a chave, o nome do favorecido e a cidade.");
      }
      await BookingConfigService.save(next);
      setDirty(false);
      setMsg({ tone: "success", text: "Salvo! A página já está atualizada." });
    } catch (e: unknown) {
      setMsg({ tone: "danger", text: errorMessage(e) || "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(v: boolean) {
    const next = { ...draft, enabled: v };
    setDraft(next);
    await save(next);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* o link continua visível para copiar à mão */
    }
  }

  return (
    <div className="space-y-6">
      {/* --------------------------- link --------------------------- */}
      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-mist-100">Sua página de agendamento</h2>
            <p className="text-sm text-mist-500">Um link público, fora do sistema, onde o cliente agenda sem login. Mande no WhatsApp, ponha no Instagram ou no Google.</p>
          </div>
          <label className="flex items-center gap-2 !mb-0 rounded-full border border-ink-600 bg-ink-700 px-3 py-1.5 text-sm font-semibold">
            <input type="checkbox" className="!w-auto" checked={draft.enabled} disabled={saving} onChange={(e) => toggleEnabled(e.target.checked)} />
            {draft.enabled ? "Página ativa" : "Página desligada"}
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 font-mono text-xs" aria-label="Link da página" />
          <button className="btn-primary" onClick={copy}>
            {copied ? "✓ Copiado" : "Copiar link"}
          </button>
          <a className="btn-secondary" href={url} target="_blank" rel="noreferrer">
            Abrir página
          </a>
          <a className="btn-secondary" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Agende seu horário online: ${url}`)}`}>
            Compartilhar
          </a>
        </div>

        <ul className="flex flex-wrap gap-2 text-xs">
          <li><Pill tone={exists ? "success" : "warn"}>{exists ? "Página criada" : "Salve uma vez para criar"}</Pill></li>
          <li><Pill tone={activeServices ? "success" : "warn"}>{activeServices} tipo(s) de agendamento ativo(s)</Pill></li>
          <li><Pill tone={workingStaff ? "success" : "warn"}>{workingStaff} pessoa(s) com horário de trabalho</Pill></li>
        </ul>
        {!ready && <Notice tone="warn">Para os clientes verem horários, cadastre pelo menos um tipo de agendamento e uma pessoa da equipe com dias e horários de trabalho.</Notice>}
        {!exists && <Notice tone="warn">A página só passa a existir depois de salvar. Ajuste o que quiser abaixo e clique em “Salvar”, ou ligue a chave “Página ativa”.</Notice>}
      </section>

      {/* --------------------------- aparência --------------------------- */}
      <section className="card space-y-4 p-5">
        <h2 className="font-display text-xl text-mist-100">Aparência</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Título"><input value={draft.title} onChange={(e) => set({ title: e.target.value })} maxLength={60} /></Field>
          <Field label="Texto do botão final"><input value={draft.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} maxLength={30} /></Field>
          <Field label="Subtítulo" className="sm:col-span-2"><input value={draft.subtitle} onChange={(e) => set({ subtitle: e.target.value })} maxLength={140} /></Field>
          <Field label="Sobre você / boas-vindas (opcional)" className="sm:col-span-2"><textarea rows={3} value={draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} /></Field>
          <Field label="Foto de capa (opcional)"><ImageUpload value={draft.coverUrl} onChange={(u) => set({ coverUrl: u })} folder="agendamentos" maxKB={350} /></Field>
          <Field label="Logo da página (opcional)" hint="Se ficar vazia, usa a logo da empresa cadastrada em Configurações › Painel. O nome da empresa aparece sempre."><ImageUpload value={draft.logoUrl} onChange={(u) => set({ logoUrl: u })} folder="agendamentos" maxKB={120} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label>Cor da página</label>
            <div className="flex flex-wrap items-center gap-2">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={draft.accent === c} onClick={() => set({ accent: c })} className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-ink-800 ${draft.accent === c ? "ring-2 ring-mist-100" : ""}`} style={{ background: c }} />
              ))}
              <input type="color" value={draft.accent} onChange={(e) => set({ accent: e.target.value })} className="!h-8 !w-10 !p-0" aria-label="Escolher outra cor" />
            </div>
          </div>
          <Field label="Tema">
            <select value={draft.theme} onChange={(e) => set({ theme: e.target.value as BookingConfig["theme"] })}>
              <option value="auto">Automático (segue o celular do cliente)</option>
              <option value="light">Sempre claro</option>
              <option value="dark">Sempre escuro</option>
            </select>
          </Field>
        </div>
        <div className="overflow-hidden rounded-2xl border border-ink-600" aria-label="Prévia">
          <div className="px-5 py-6 text-center" style={{ background: `linear-gradient(135deg, ${draft.accent}, ${draft.accent}cc)` }}>
            <p className="font-display text-xl font-bold text-white">{draft.title || "Seu título"}</p>
            <p className="text-sm text-white/85">{draft.subtitle}</p>
            <span className="mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-bold" style={{ color: draft.accent }}>{draft.buttonLabel || "Agendar"}</span>
          </div>
        </div>
      </section>

      {/* --------------------------- contato --------------------------- */}
      <section className="card space-y-4 p-5">
        <h2 className="font-display text-xl text-mist-100">Contato e regras do local</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="WhatsApp (recebe comprovantes e pedidos de remarcação)"><input value={draft.whatsapp || ""} onChange={(e) => set({ whatsapp: formatPhone(e.target.value) })} inputMode="tel" placeholder="(00) 00000-0000" /></Field>
          <Field label="Instagram (opcional)"><input value={draft.instagram || ""} onChange={(e) => set({ instagram: e.target.value })} placeholder="@seuperfil" /></Field>
          <Field label="Endereço (opcional)"><input value={draft.address || ""} onChange={(e) => set({ address: e.target.value })} maxLength={120} /></Field>
          <Field label="Link do Google Maps (opcional)"><input value={draft.mapsUrl || ""} onChange={(e) => set({ mapsUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" /></Field>
          <Field label="Política de cancelamento / avisos (opcional)" className="sm:col-span-2"><textarea rows={3} value={draft.policy || ""} onChange={(e) => set({ policy: e.target.value })} maxLength={500} placeholder="Ex.: Remarcações com até 2h de antecedência." /></Field>
          <Field label="Mensagem após agendar (opcional)" className="sm:col-span-2"><input value={draft.successMessage || ""} onChange={(e) => set({ successMessage: e.target.value })} maxLength={160} /></Field>
        </div>
      </section>

      {/* --------------------------- regras --------------------------- */}
      <section className="card space-y-4 p-5">
        <h2 className="font-display text-xl text-mist-100">Como os agendamentos funcionam</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Antecedência mínima (horas)"><input type="number" min={0} value={draft.minAdvanceHours} onChange={(e) => set({ minAdvanceHours: Math.max(0, Number(e.target.value) || 0) })} /></Field>
          <Field label="Agendar até (dias à frente)"><input type="number" min={1} max={365} value={draft.maxDaysAhead} onChange={(e) => set({ maxDaysAhead: Math.min(365, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
          <Field label="Horários de quanto em quanto tempo">
            <select value={draft.slotStepMin} onChange={(e) => set({ slotStepMin: Number(e.target.value) })}>
              {[15, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutos</option>)}
            </select>
          </Field>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle label="Confirmar automaticamente" hint="Desligado: cada pedido fica “aguardando” até você aprovar." checked={draft.autoConfirm} onChange={(v) => set({ autoConfirm: v })} />
          <Toggle label="Deixar escolher “sem preferência”" hint="O cliente vê os horários de toda a equipe." checked={draft.allowAnyStaff} onChange={(v) => set({ allowAnyStaff: v })} />
          <Toggle label="Mostrar preços" checked={draft.showPrices} onChange={(v) => set({ showPrices: v })} />
          <Toggle label="Mostrar fotos da equipe" checked={draft.showStaffPhotos} onChange={(v) => set({ showStaffPhotos: v })} />
          <Toggle label="Pedir e-mail do cliente" checked={draft.askEmail} onChange={(v) => set({ askEmail: v })} />
          <Toggle label="Campo de observações" checked={draft.askNotes} onChange={(v) => set({ askNotes: v })} />
        </div>
        <div>
          <label>Dias fechados para todos (feriados, recesso)</label>
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} className="!w-44" />
            <button type="button" className="btn-secondary" disabled={!closeDate || draft.closedDates.includes(closeDate)} onClick={() => { set({ closedDates: [...draft.closedDates, closeDate].sort() }); setCloseDate(""); }}>
              Fechar este dia
            </button>
          </div>
          {draft.closedDates.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {draft.closedDates.map((d) => (
                <li key={d} className="flex items-center gap-2 rounded-full bg-ink-700 px-3 py-1 text-xs text-mist-300">
                  {dateBR(d)}
                  <button type="button" className="text-danger" aria-label={`Reabrir ${dateBR(d)}`} onClick={() => set({ closedDates: draft.closedDates.filter((x) => x !== d) })}>✕</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* --------------------------- pix --------------------------- */}
      <section className="card space-y-4 p-5">
        <div>
          <h2 className="font-display text-xl text-mist-100">Cobrança por Pix</h2>
          <p className="text-sm text-mist-500">Só vale para tipos de agendamento marcados como pagos (sinal ou total). Os gratuitos nunca cobram.</p>
        </div>
        <Toggle label="Mostrar Pix para o cliente pagar" checked={draft.pix.enabled} onChange={(v) => set({ pix: { ...draft.pix, enabled: v } })} />
        {draft.pix.enabled && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo da chave">
              <select value={draft.pix.keyType} onChange={(e) => set({ pix: { ...draft.pix, keyType: e.target.value as PixKeyType } })}>
                {(Object.keys(PIX_KEY_TYPE_LABELS) as PixKeyType[]).map((k) => <option key={k} value={k}>{PIX_KEY_TYPE_LABELS[k]}</option>)}
              </select>
            </Field>
            <Field label="Chave Pix"><input value={draft.pix.key} onChange={(e) => set({ pix: { ...draft.pix, key: e.target.value } })} /></Field>
            <Field label="Nome do favorecido"><input value={draft.pix.beneficiary} onChange={(e) => set({ pix: { ...draft.pix, beneficiary: e.target.value } })} maxLength={25} /></Field>
            <Field label="Cidade"><input value={draft.pix.city} onChange={(e) => set({ pix: { ...draft.pix, city: e.target.value } })} maxLength={15} /></Field>
            <Field label="Foto do QR Code (opcional)"><ImageUpload value={draft.pix.qrUrl} onChange={(u) => set({ pix: { ...draft.pix, qrUrl: u } })} folder="agendamentos" maxKB={150} /></Field>
            <Field label="Instruções (opcional)"><input value={draft.pix.instructions || ""} onChange={(e) => set({ pix: { ...draft.pix, instructions: e.target.value } })} maxLength={140} /></Field>
          </div>
        )}
        <Notice tone="warn">
          O sistema gera o Pix “copia e cola” com o valor certo, mas <strong>não vê</strong> se o cliente pagou: você confere na sua conta e registra em “Pagamento” no agendamento. A chave Pix fica visível na página pública, como qualquer chave que você divulga.
        </Notice>
      </section>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-ink-600 bg-ink-800/95 p-3 shadow-pop backdrop-blur">
        {msg && <span className={`mr-auto text-sm ${msg.tone === "success" ? "text-success" : "text-danger"}`}>{msg.text}</span>}
        {dirty && !msg && <span className="mr-auto text-sm text-warn">Há alterações não salvas.</span>}
        <button className="btn-primary" disabled={saving || (!dirty && exists)} onClick={() => save()}>
          {saving ? "Salvando…" : "Salvar página"}
        </button>
      </div>
    </div>
  );
}
