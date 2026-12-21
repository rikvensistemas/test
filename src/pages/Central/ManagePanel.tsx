import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmDialog, Modal } from "../../components/Modal";
import { LEGACY_TENANT_ID } from "../../firebase/tenant";
import {
  CentralService,
  LogEntry,
  PAYMENT_METHODS,
  PanelMeta,
  PanelRow,
  PanelUsage,
  PaymentEntry,
  PaymentMethod,
} from "../../services/CentralService";
import { errorMessage } from "../../utils/errors";
import { getSegment } from "../../utils/segments";
import { computePaidUntil, computeTrialEnd, describeDays, endOfLocalDay, toDateInput } from "../../utils/trial";
import { ACTION_LABELS, MESSAGE_LABELS, MessageKind, brl, buildMessage, situationOf, suggestedMessage, whatsappLink } from "./helpers";

type Tab = "plano" | "contato" | "usuarios" | "historico";

const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR") : "—");
const fmtTime = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
const parseMoney = (s: string): number | null => {
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return s.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
};

const QUICK_DAYS = [-7, -1, 1, 7, 15, 30];

interface Props {
  row: PanelRow;
  defaultTrialDays: number;
  onClose: () => void;
  /** Recarrega a lista (o `row` recebido é atualizado em seguida). */
  onChanged: () => Promise<void> | void;
  onDelete: (row: PanelRow) => void;
}

export function ManagePanel({ row, defaultTrialDays, onClose, onChanged, onDelete }: Props) {
  const [tab, setTab] = useState<Tab>("plano");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; message: string; danger?: boolean; run: () => Promise<unknown> } | null>(null);

  const s = situationOf(row);
  const seg = getSegment(row.segment);
  const isLegacy = row.id === LEGACY_TENANT_ID;

  /** Executa uma ação: bloqueia os botões, mostra erro ou aviso e recarrega a lista. */
  const act = useCallback(
    async (fn: () => Promise<unknown>, ok: string) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await fn();
        await onChanged();
        setNotice(ok);
      } catch (e: unknown) {
        setError(errorMessage(e) || "Não foi possível concluir a ação.");
      } finally {
        setBusy(false);
      }
    },
    [onChanged]
  );

  const tabs: { id: Tab; label: string }[] = [
    { id: "plano", label: "Plano e dias" },
    { id: "contato", label: "Contato e notas" },
    { id: "usuarios", label: "Usuários" },
    { id: "historico", label: "Histórico" },
  ];

  return (
    <>
      <Modal open onClose={onClose} title={row.panelName} wide>
        <div className="-mt-3 mb-4 flex flex-wrap items-center gap-2 text-xs text-mist-500">
          <span className={`badge ${s.cls}`}>{s.label}</span>
          <span>código: <b className="text-mist-300">{row.id}</b></span>
          <span>· {seg.shortLabel}</span>
          <span>· criado em {fmt(row.createdAt)}</span>
        </div>

        <div className="seg mb-4 max-w-full overflow-x-auto">
          {tabs.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`seg-item whitespace-nowrap ${tab === t.id ? "seg-item-active" : ""}`}>
              {t.label}
            </button>
          ))}
        </div>

        {error && <div className="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</div>}
        {notice && <div className="mb-3 rounded-lg bg-success/10 px-3 py-2 text-sm text-success" role="status">{notice}</div>}

        {tab === "plano" && (
          <PlanTab
            row={row}
            busy={busy}
            isLegacy={isLegacy}
            defaultTrialDays={defaultTrialDays}
            act={act}
            ask={setConfirm}
            onClose={onClose}
            onDelete={onDelete}
          />
        )}
        {tab === "contato" && <ContactTab row={row} busy={busy} act={act} />}
        {tab === "usuarios" && <UsersTab row={row} />}
        {tab === "historico" && <HistoryTab row={row} />}
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ""}
        message={confirm?.message ?? ""}
        danger={confirm?.danger}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (c) act(c.run, "Feito.");
        }}
      />
    </>
  );
}

/* ====================================================================== */
/*  Plano e dias                                                          */
/* ====================================================================== */
type Act = (fn: () => Promise<unknown>, ok: string) => Promise<void>;
type Ask = (c: { title: string; message: string; danger?: boolean; run: () => Promise<unknown> }) => void;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-ink-600 p-4">
      <h3 className="font-semibold">{title}</h3>
      {hint && <p className="mb-3 mt-0.5 text-xs text-mist-500">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </section>
  );
}

function PlanTab({
  row,
  busy,
  isLegacy,
  defaultTrialDays,
  act,
  ask,
  onClose,
  onDelete,
}: {
  row: PanelRow;
  busy: boolean;
  isLegacy: boolean;
  defaultTrialDays: number;
  act: Act;
  ask: Ask;
  onClose: () => void;
  onDelete: (row: PanelRow) => void;
}) {
  const isTrial = row.plan === "trial";
  const s = situationOf(row);

  // ---- teste
  const [delta, setDelta] = useState("");
  const [dateStr, setDateStr] = useState(toDateInput(row.trialEndsAt));
  const [reason, setReason] = useState("");
  useEffect(() => setDateStr(toDateInput(row.trialEndsAt)), [row.trialEndsAt]);

  const deltaN = Math.trunc(Number(delta));
  const deltaValid = delta.trim() !== "" && Number.isFinite(deltaN) && deltaN !== 0 && Math.abs(deltaN) <= 3650;
  const deltaPreview = deltaValid ? computeTrialEnd(isTrial ? row.trialEndsAt : null, deltaN) : null;
  const dateEnd = endOfLocalDay(dateStr);

  // ---- assinatura
  const [months, setMonths] = useState("1");
  const [paidStr, setPaidStr] = useState(toDateInput(row.paidUntil));
  useEffect(() => setPaidStr(toDateInput(row.paidUntil)), [row.paidUntil]);
  const [amount, setAmount] = useState(row.meta.monthlyPrice !== null ? String(row.meta.monthlyPrice).replace(".", ",") : "");
  const [method, setMethod] = useState<PaymentMethod>("pix");
  const [payMonths, setPayMonths] = useState("1");
  const [payNote, setPayNote] = useState("");
  const [backDays, setBackDays] = useState(String(defaultTrialDays));
  const [newName, setNewName] = useState(row.panelName);
  useEffect(() => setNewName(row.panelName), [row.panelName]);

  const payMoney = parseMoney(amount);
  const payUntil = computePaidUntil(row.paidUntil, Number(payMonths) || 0);

  return (
    <div className="space-y-4">
      {/* resumo */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-ink-700 p-3">
          <div className="text-xs text-mist-500">{isTrial ? "Teste termina em" : "Assinatura válida até"}</div>
          <div className="mt-0.5 text-lg font-bold">{isTrial ? fmt(row.trialEndsAt) : row.paidUntil ? fmt(row.paidUntil) : "Sem vencimento"}</div>
          <div className="text-xs text-mist-500">{s.date ? describeDays(s.left) : isTrial ? "sem data definida" : "nunca vence"}</div>
        </div>
        <div className="rounded-xl bg-ink-700 p-3">
          <div className="text-xs text-mist-500">Situação</div>
          <div className="mt-1"><span className={`badge ${s.cls}`}>{s.label}</span></div>
        </div>
        <div className="rounded-xl bg-ink-700 p-3">
          <div className="text-xs text-mist-500">Mensalidade combinada</div>
          <div className="mt-0.5 text-lg font-bold">{row.meta.monthlyPrice !== null ? brl(row.meta.monthlyPrice) : "—"}</div>
          <div className="text-xs text-mist-500">definida na aba Contato e notas</div>
        </div>
      </div>

      {isLegacy && (
        <div className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">Este é o painel original RIKVEN: ele não tem teste nem assinatura.</div>
      )}

      {/* ---------------- TESTE ---------------- */}
      {isTrial && !isLegacy && (
        <Section title="Dias de teste" hint="Some ou tire dias. Se o resultado cair no passado, o teste termina e o painel é bloqueado no próximo acesso.">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_DAYS.map((n) => (
              <button
                key={n}
                type="button"
                disabled={busy}
                className="btn-secondary !px-3 !py-1.5 text-xs"
                onClick={() => act(() => CentralService.adjustTrial(row, n, reason.trim()), `Teste ajustado em ${n > 0 ? "+" : ""}${n} dia(s).`)}
              >
                {n > 0 ? `+${n}` : n} {Math.abs(n) === 1 ? "dia" : "dias"}
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="mp-delta">Outra quantidade (use - para tirar)</label>
              <div className="flex gap-2">
                <input id="mp-delta" type="number" step={1} inputMode="numeric" placeholder="ex.: 10 ou -3" value={delta} onChange={(e) => setDelta(e.target.value)} />
                <button
                  type="button"
                  className="btn-primary shrink-0"
                  disabled={busy || !deltaValid}
                  onClick={() => act(() => CentralService.adjustTrial(row, deltaN, reason.trim()).then(() => setDelta("")), "Teste ajustado.")}
                >
                  Aplicar
                </button>
              </div>
              <p className="mt-1 min-h-[1rem] text-xs text-mist-500">
                {deltaPreview ? `Novo fim: ${fmt(deltaPreview)} (${describeDays(Math.ceil((deltaPreview.getTime() - Date.now()) / 86_400_000))})` : ""}
              </p>
            </div>
            <div>
              <label htmlFor="mp-date">Definir data exata</label>
              <div className="flex gap-2">
                <input id="mp-date" type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} />
                <button
                  type="button"
                  className="btn-primary shrink-0"
                  disabled={busy || !dateEnd || dateEnd.getTime() === row.trialEndsAt?.getTime()}
                  onClick={() => dateEnd && act(() => CentralService.setTrialEnd(row, dateEnd, reason.trim()), "Data do teste definida.")}
                >
                  Definir
                </button>
              </div>
              <p className="mt-1 min-h-[1rem] text-xs text-mist-500">O teste vale até o fim desse dia (23:59).</p>
            </div>
          </div>

          <div className="mt-2">
            <label htmlFor="mp-reason">Motivo (opcional, vai para o histórico)</label>
            <input id="mp-reason" maxLength={120} placeholder="ex.: cliente pediu mais tempo para testar" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-600 pt-4">
            <button
              type="button"
              className="btn-danger !px-3 !py-1.5 text-xs"
              disabled={busy}
              onClick={() =>
                ask({
                  title: "Encerrar o teste agora?",
                  message: `“${row.panelName}” será bloqueado no próximo acesso. Os dados continuam guardados e você pode reativar somando dias.`,
                  danger: true,
                  run: () => CentralService.endTrialNow(row),
                })
              }
            >
              Encerrar teste agora
            </button>
          </div>
        </Section>
      )}

      {/* ---------------- virar assinante ---------------- */}
      {isTrial && !isLegacy && (
        <Section title="Virar assinante" hint="Escolha por quantos meses a assinatura já fica paga, ou deixe sem vencimento (só você controla).">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="mp-months">Validade</label>
              <select id="mp-months" value={months} onChange={(e) => setMonths(e.target.value)}>
                <option value="0">Sem vencimento</option>
                <option value="1">1 mês</option>
                <option value="3">3 meses</option>
                <option value="6">6 meses</option>
                <option value="12">12 meses</option>
              </select>
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => act(() => CentralService.activate(row, Number(months) || undefined), "Painel marcado como assinante.")}
            >
              Marcar como assinante
            </button>
          </div>
        </Section>
      )}

      {/* ---------------- ASSINATURA ---------------- */}
      {!isTrial && !isLegacy && (
        <>
          <Section title="Assinatura" hint={`Com data de validade, o painel é bloqueado ${3} dias depois que ela passar (carência). Sem data, nunca vence.`}>
            <div className="flex flex-wrap gap-1.5">
              {[1, 3, 6, 12].map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={busy}
                  className="btn-secondary !px-3 !py-1.5 text-xs"
                  onClick={() => act(() => CentralService.renewSubscription(row, m), `Assinatura renovada por ${m} mês(es).`)}
                >
                  +{m} {m === 1 ? "mês" : "meses"}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mp-paid">Válida até</label>
                <div className="flex gap-2">
                  <input id="mp-paid" type="date" value={paidStr} onChange={(e) => setPaidStr(e.target.value)} />
                  <button
                    type="button"
                    className="btn-primary shrink-0"
                    disabled={busy || !endOfLocalDay(paidStr)}
                    onClick={() => {
                      const d = endOfLocalDay(paidStr);
                      if (d) act(() => CentralService.setPaidUntil(row, d), "Validade atualizada.");
                    }}
                  >
                    Definir
                  </button>
                </div>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy || !row.paidUntil}
                  onClick={() => act(() => CentralService.setPaidUntil(row, null), "Assinatura sem vencimento.")}
                >
                  Remover vencimento
                </button>
              </div>
            </div>
          </Section>

          <Section title="Registrar pagamento recebido" hint="Anota o valor no financeiro da Central e já renova a assinatura pelos meses informados.">
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="pg-amount">Valor (R$)</label>
                <input id="pg-amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div>
                <label htmlFor="pg-method">Forma</label>
                <select id="pg-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                  {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="pg-months">Cobre quantos meses</label>
                <select id="pg-months" value={payMonths} onChange={(e) => setPayMonths(e.target.value)}>
                  <option value="0">Só registrar (não renova)</option>
                  {[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} {m === 1 ? "mês" : "meses"}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="pg-note">Observação</label>
                <input id="pg-note" maxLength={120} value={payNote} onChange={(e) => setPayNote(e.target.value)} />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-primary"
                disabled={busy || payMoney === null || payMoney <= 0}
                onClick={() =>
                  payMoney &&
                  act(
                    () => CentralService.registerPayment(row, { amount: payMoney, method, months: Number(payMonths) || 0, note: payNote }).then(() => setPayNote("")),
                    "Pagamento registrado."
                  )
                }
              >
                Registrar pagamento
              </button>
              {Number(payMonths) > 0 && <span className="text-xs text-mist-500">Nova validade: {fmt(payUntil)}</span>}
            </div>
          </Section>

          <Section title="Voltar para teste">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor="mp-back">Dias de teste a partir de hoje</label>
                <input id="mp-back" type="number" min={1} max={365} value={backDays} onChange={(e) => setBackDays(e.target.value)} />
              </div>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy || !(Number(backDays) >= 1)}
                onClick={() =>
                  ask({
                    title: "Voltar este painel para teste?",
                    message: `Ele deixa de ser assinante e passa a ter ${Number(backDays)} dia(s) de teste a partir de hoje.`,
                    run: () => CentralService.backToTrial(row, Math.trunc(Number(backDays))),
                  })
                }
              >
                Voltar para teste
              </button>
            </div>
          </Section>
        </>
      )}

      {/* ---------------- acesso ---------------- */}
      <Section title="Acesso e nome">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary !px-3 !py-1.5 text-xs" disabled={busy} onClick={() => CentralService.enterPanel(row.id)}>
            Entrar no painel (suporte)
          </button>
          {!isLegacy && (
            <button
              type="button"
              className="btn-secondary !px-3 !py-1.5 text-xs"
              disabled={busy}
              onClick={() =>
                row.suspended
                  ? act(() => CentralService.setSuspended(row, false), "Painel reativado.")
                  : ask({
                      title: "Desativar este painel?",
                      message: "Ninguém da empresa consegue entrar até você reativar. Os dados continuam guardados.",
                      danger: true,
                      run: () => CentralService.setSuspended(row, true),
                    })
              }
            >
              {row.suspended ? "Reativar painel" : "Desativar painel"}
            </button>
          )}
        </div>
        {!isLegacy && (
          <div className="mt-3 flex max-w-md gap-2">
            <input aria-label="Nome do painel" maxLength={60} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button
              type="button"
              className="btn-secondary shrink-0"
              disabled={busy || !newName.trim() || newName.trim() === row.panelName}
              onClick={() => act(() => CentralService.rename(row, newName), "Nome atualizado.")}
            >
              Renomear
            </button>
          </div>
        )}
      </Section>

      {!isLegacy && (
        <div className="flex justify-end">
          <button type="button" className="btn-danger !px-3 !py-1.5 text-xs" disabled={busy} onClick={() => { onClose(); onDelete(row); }}>
            Excluir painel…
          </button>
        </div>
      )}
    </div>
  );
}

/* ====================================================================== */
/*  Contato e notas                                                       */
/* ====================================================================== */
function ContactTab({ row, busy, act }: { row: PanelRow; busy: boolean; act: Act }) {
  const [meta, setMeta] = useState<PanelMeta>(row.meta);
  const [price, setPrice] = useState(row.meta.monthlyPrice !== null ? String(row.meta.monthlyPrice).replace(".", ",") : "");
  const loginUrl = `${location.origin}${location.pathname}#/login`;
  const [kind, setKind] = useState<MessageKind>(() => suggestedMessage(row));
  const [text, setText] = useState(() => buildMessage(suggestedMessage(row), row, loginUrl));
  const [copied, setCopied] = useState(false);

  const dirty = useMemo(
    () => JSON.stringify({ ...meta, monthlyPrice: parseMoney(price) }) !== JSON.stringify(row.meta),
    [meta, price, row.meta]
  );
  const wa = whatsappLink(meta.contactPhone, text);
  const set = (k: keyof PanelMeta) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setMeta({ ...meta, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <Section title="Contato" hint="Só você vê estes dados (ficam numa área privada da Central, fora do painel do cliente).">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="ct-name">Nome do responsável</label>
            <input id="ct-name" maxLength={80} value={meta.contactName} onChange={set("contactName")} />
          </div>
          <div>
            <label htmlFor="ct-phone">WhatsApp / telefone</label>
            <input id="ct-phone" inputMode="tel" placeholder="(73) 99999-0000" value={meta.contactPhone} onChange={set("contactPhone")} />
          </div>
          <div>
            <label htmlFor="ct-mail">E-mail de contato</label>
            <input id="ct-mail" type="email" value={meta.contactEmail} onChange={set("contactEmail")} />
          </div>
          <div>
            <label htmlFor="ct-price">Mensalidade combinada (R$)</label>
            <input id="ct-price" inputMode="decimal" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
        </div>
        <div className="mt-3">
          <label htmlFor="ct-notes">Observações</label>
          <textarea id="ct-notes" rows={4} maxLength={2000} placeholder="Combinados, dúvidas, o que o cliente pediu…" value={meta.notes} onChange={set("notes")} />
        </div>
        <div className="mt-3">
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !dirty}
            onClick={() => act(() => CentralService.saveMeta(row, { ...meta, monthlyPrice: parseMoney(price) }), "Dados salvos.")}
          >
            Salvar
          </button>
        </div>
      </Section>

      <Section title="Mensagem pronta" hint="Já vem com o texto certo para a situação do painel. Edite à vontade antes de enviar.">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <select
            aria-label="Tipo de mensagem"
            className="max-w-xs"
            value={kind}
            onChange={(e) => {
              const k = e.target.value as MessageKind;
              setKind(k);
              setText(buildMessage(k, { ...row, meta }, loginUrl));
            }}
          >
            {(Object.keys(MESSAGE_LABELS) as MessageKind[]).map((k) => (
              <option key={k} value={k}>{MESSAGE_LABELS[k]}{k === suggestedMessage(row) ? " (sugerida)" : ""}</option>
            ))}
          </select>
        </div>
        <textarea aria-label="Texto da mensagem" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="mt-2 flex flex-wrap gap-2">
          {wa ? (
            <a className="btn-primary !px-3 !py-1.5 text-xs" href={wa} target="_blank" rel="noopener noreferrer">Abrir no WhatsApp</a>
          ) : (
            <span className="self-center text-xs text-mist-500">Informe um telefone válido para abrir no WhatsApp.</span>
          )}
          {meta.contactEmail && (
            <a
              className="btn-secondary !px-3 !py-1.5 text-xs"
              href={`mailto:${meta.contactEmail}?subject=${encodeURIComponent("RIKVEN Sistemas — " + row.panelName)}&body=${encodeURIComponent(text)}`}
            >
              Enviar por e-mail
            </a>
          )}
          <button
            type="button"
            className="btn-secondary !px-3 !py-1.5 text-xs"
            onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => {})}
          >
            {copied ? "Copiado!" : "Copiar mensagem"}
          </button>
        </div>
      </Section>
    </div>
  );
}

/* ====================================================================== */
/*  Usuários                                                              */
/* ====================================================================== */
const ROLE_LABEL: Record<string, string> = { admin: "Administrador", manager: "Gerente", staff: "Funcionário" };

function UsersTab({ row }: { row: PanelRow }) {
  const [usage, setUsage] = useState<PanelUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setUsage(null);
    CentralService.getUsage(row)
      .then((u) => alive && setUsage(u))
      .catch((e) => alive && setError(errorMessage(e) || "Não foi possível carregar."));
    return () => {
      alive = false;
    };
  }, [row.id, row.segment]);

  async function reset(id: string, email: string) {
    setSending(id);
    setMsg(null);
    setError(null);
    try {
      await CentralService.sendPasswordReset(row, email);
      setMsg(`E-mail de redefinição enviado para ${email}.`);
    } catch (e: unknown) {
      setError(errorMessage(e) || "Não foi possível enviar o e-mail.");
    } finally {
      setSending(null);
    }
  }

  if (error && !usage) return <div className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</div>;
  if (!usage) return <p className="py-6 text-center text-sm text-mist-500">Carregando…</p>;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {usage.counts.map((c) => (
          <div key={c.label} className="rounded-xl bg-ink-700 p-3">
            <div className="text-xs text-mist-500">{c.label} cadastrados</div>
            <div className="mt-0.5 text-lg font-bold">{c.value ?? "—"}</div>
          </div>
        ))}
        <div className="rounded-xl bg-ink-700 p-3">
          <div className="text-xs text-mist-500">Usuários</div>
          <div className="mt-0.5 text-lg font-bold">{usage.users.length}</div>
        </div>
      </div>
      <p className="text-xs text-mist-500">Painel com zero cadastros depois de vários dias costuma ser quem ainda não começou a usar: bom momento para uma mensagem.</p>

      {msg && <div className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success" role="status">{msg}</div>}
      {error && <div className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</div>}

      <div className="overflow-x-auto rounded-xl border border-ink-600">
        <table className="table-shell">
          <thead><tr><th>Nome</th><th>Usuário</th><th>E-mail</th><th>Função</th><th className="text-right">Senha</th></tr></thead>
          <tbody>
            {usage.users.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-mist-500">Nenhum usuário encontrado.</td></tr>}
            {usage.users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                <td className="px-4 py-2.5">{u.name || "—"}{!u.active && <span className="ml-2 text-xs text-mist-500">(inativo)</span>}</td>
                <td className="px-4 py-2.5">{u.loginUsername || "—"}</td>
                <td className="px-4 py-2.5">{u.email || "—"}</td>
                <td className="px-4 py-2.5">{ROLE_LABEL[u.role] || u.role || "—"}</td>
                <td className="px-4 py-2.5 text-right">
                  <button type="button" className="btn-secondary !px-2.5 !py-1 text-xs" disabled={!u.email || sending === u.id} onClick={() => reset(u.id, u.email)}>
                    {sending === u.id ? "Enviando…" : "Enviar redefinição"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ====================================================================== */
/*  Histórico                                                             */
/* ====================================================================== */
function HistoryTab({ row }: { row: PanelRow }) {
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [pays, setPays] = useState<PaymentEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([CentralService.listLog(row.id), CentralService.listPayments({ tenantId: row.id })])
      .then(([l, p]) => {
        if (!alive) return;
        setLog(l);
        setPays(p);
      })
      .catch((e) => alive && setError(errorMessage(e) || "Não foi possível carregar o histórico."));
    return () => {
      alive = false;
    };
  }, [row.id]);

  if (error) return <div className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</div>;
  if (!log) return <p className="py-6 text-center text-sm text-mist-500">Carregando…</p>;
  const total = pays.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-4">
      <Section title="Pagamentos registrados" hint={pays.length ? `${pays.length} pagamento(s) · total ${brl(total)}` : undefined}>
        {pays.length === 0 ? (
          <p className="text-sm text-mist-500">Nenhum pagamento registrado ainda.</p>
        ) : (
          <ul className="divide-y divide-ink-600 text-sm">
            {pays.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{fmtTime(p.paidAt)} · {PAYMENT_METHODS.find((m) => m.id === p.method)?.label || p.method}{p.months ? ` · ${p.months} mês(es)` : ""}{p.note ? ` · ${p.note}` : ""}</span>
                <b>{brl(p.amount)}</b>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Tudo o que foi feito neste painel">
        {log.length === 0 ? (
          <p className="text-sm text-mist-500">Nada registrado ainda. As próximas ações aparecem aqui.</p>
        ) : (
          <ul className="space-y-2.5 text-sm">
            {log.map((e) => (
              <li key={e.id} className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-steel" />
                <div className="min-w-0">
                  <div className="font-medium">{ACTION_LABELS[e.action] || e.action}</div>
                  {e.detail && <div className="break-words text-xs text-mist-500">{e.detail}</div>}
                  <div className="text-xs text-mist-700">{fmtTime(e.at)}{e.by ? ` · ${e.by}` : ""}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
