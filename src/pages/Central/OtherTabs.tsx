import React, { useEffect, useMemo, useState } from "react";
import { StatCard } from "../../components/StatCard";
import { SUBSCRIPTION_GRACE_DAYS } from "../../firebase/tenant";
import { CentralService, LogEntry, PAYMENT_METHODS, PanelRow, PaymentEntry } from "../../services/CentralService";
import { MAX_TRIAL_DAYS, MIN_TRIAL_DAYS, PlatformConfigService } from "../../services/PlatformConfigService";
import { errorMessage } from "../../utils/errors";
import { DAY_MS, daysLeft, describeDays } from "../../utils/trial";
import { ACTION_LABELS, SOON_DAYS, brl } from "./helpers";

const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR") : "—");
const fmtTime = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

/* ====================================================================== */
/*  Financeiro                                                            */
/* ====================================================================== */
export function FinanceTab({ rows, onManage }: { rows: PanelRow[]; onManage: (id: string) => void }) {
  const [pays, setPays] = useState<PaymentEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const now = new Date();
    const since = new Date(now.getFullYear(), now.getMonth() - 1, 1); // mês passado + este
    CentralService.listPayments({ since, max: 300 })
      .then((p) => alive && setPays(p))
      .catch((e) => alive && setError(errorMessage(e) || "Não foi possível carregar os pagamentos."));
    return () => {
      alive = false;
    };
  }, []);

  const { thisMonth, lastMonth, recebidoCount } = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    let a = 0, b = 0, n = 0;
    (pays ?? []).forEach((p) => {
      const t = p.paidAt?.getTime() ?? 0;
      if (t >= start) { a += p.amount; n++; } else b += p.amount;
    });
    return { thisMonth: a, lastMonth: b, recebidoCount: n };
  }, [pays]);

  const subs = rows.filter((p) => p.plan === "active" && !p.suspended);
  const mrr = subs.reduce((t, p) => t + (p.meta.monthlyPrice ?? 0), 0);
  const upcoming = subs
    .filter((p) => p.paidUntil)
    .map((p) => ({ p, left: daysLeft(p.paidUntil) ?? 0 }))
    .filter((x) => x.left <= 30)
    .sort((a, b) => a.left - b.left);
  const noDate = subs.filter((p) => !p.paidUntil).length;

  return (
    <div className="space-y-5">
      {error && <div className="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{error}</div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Recebido neste mês" value={pays ? brl(thisMonth) : "…"} tone="success" icon="coins" hint={`${recebidoCount} pagamento(s) registrado(s)`} />
        <StatCard label="Mês passado" value={pays ? brl(lastMonth) : "…"} tone="neutral" icon="receipt" />
        <StatCard label="Receita mensal combinada" value={brl(mrr)} tone="steel" icon="trendUp" hint={`${subs.length} assinante(s)`} />
        <StatCard label="Assinantes sem vencimento" value={noDate} tone={noDate ? "warn" : "neutral"} icon="alert" hint="não são bloqueados nunca" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="font-semibold">Assinaturas vencendo em até 30 dias</h2>
          <p className="mb-3 text-xs text-mist-500">Depois de vencer, o painel tem {SUBSCRIPTION_GRACE_DAYS} dias de carência e então é bloqueado.</p>
          {upcoming.length === 0 ? (
            <p className="text-sm text-mist-500">Nenhuma assinatura com vencimento neste período.</p>
          ) : (
            <ul className="divide-y divide-ink-600 text-sm">
              {upcoming.map(({ p, left }) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onManage(p.id)}>{p.panelName}</button>
                  <span className={left < 0 ? "text-danger" : left <= SOON_DAYS ? "text-warn" : "text-mist-500"}>{fmt(p.paidUntil)} · {describeDays(left)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-4">
          <h2 className="font-semibold">Pagamentos recentes</h2>
          <p className="mb-3 text-xs text-mist-500">Registre cada pagamento dentro do painel do cliente (aba Plano e dias).</p>
          {!pays ? (
            <p className="text-sm text-mist-500">Carregando…</p>
          ) : pays.length === 0 ? (
            <p className="text-sm text-mist-500">Nenhum pagamento registrado em {new Date().toLocaleDateString("pt-BR", { month: "long" })} nem no mês passado.</p>
          ) : (
            <ul className="divide-y divide-ink-600 text-sm">
              {pays.slice(0, 25).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <button type="button" className="font-medium hover:underline" onClick={() => onManage(p.tenantId)}>{p.panelName}</button>
                    <div className="text-xs text-mist-500">{fmtTime(p.paidAt)} · {PAYMENT_METHODS.find((m) => m.id === p.method)?.label || p.method}{p.months ? ` · ${p.months} mês(es)` : ""}</div>
                  </div>
                  <b>{brl(p.amount)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ====================================================================== */
/*  Atividade                                                             */
/* ====================================================================== */
export function ActivityTab({ rows, onManage }: { rows: PanelRow[]; onManage: (id: string) => void }) {
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const names = useMemo(() => new Map(rows.map((r) => [r.id, r.panelName])), [rows]);

  useEffect(() => {
    let alive = true;
    CentralService.listLog(undefined, 80)
      .then((l) => alive && setLog(l))
      .catch((e) => alive && setError(errorMessage(e) || "Não foi possível carregar a atividade."));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <div className="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger">{error}</div>;
  if (!log) return <p className="py-8 text-center text-sm text-mist-500">Carregando…</p>;

  return (
    <section className="card p-4">
      <h2 className="font-semibold">Atividade recente</h2>
      <p className="mb-3 text-xs text-mist-500">Tudo o que foi feito pela Central, do mais novo para o mais antigo. Serve de auditoria.</p>
      {log.length === 0 ? (
        <p className="text-sm text-mist-500">Nada registrado ainda. As próximas ações aparecem aqui.</p>
      ) : (
        <ul className="space-y-3 text-sm">
          {log.map((e) => (
            <li key={e.id} className="flex gap-3">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-steel" />
              <div className="min-w-0">
                <div>
                  <span className="font-medium">{ACTION_LABELS[e.action] || e.action}</span>
                  {" · "}
                  {names.has(e.tenantId) ? (
                    <button type="button" className="hover:underline" onClick={() => onManage(e.tenantId)}>{names.get(e.tenantId)}</button>
                  ) : (
                    <span className="text-mist-500">{e.tenantId}</span>
                  )}
                </div>
                {e.detail && <div className="break-words text-xs text-mist-500">{e.detail}</div>}
                <div className="text-xs text-mist-700">{fmtTime(e.at)}{e.by ? ` · ${e.by}` : ""}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ====================================================================== */
/*  Ajustes                                                               */
/* ====================================================================== */
export function SettingsTab({
  rows,
  trialDays,
  onSaved,
  reload,
}: {
  rows: PanelRow[];
  trialDays: number;
  onSaved: (days: number) => void;
  reload: () => Promise<void>;
}) {
  const [days, setDays] = useState(String(trialDays));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [includeExpired, setIncludeExpired] = useState(false);
  useEffect(() => setDays(String(trialDays)), [trialDays]);

  const n = Math.round(Number(days));
  const valid = Number.isFinite(n) && n >= MIN_TRIAL_DAYS && n <= MAX_TRIAL_DAYS;

  /** Testes em andamento que passariam a durar `n` dias contados da criação. */
  const aligned = useMemo(() => {
    if (!valid) return [];
    const now = Date.now();
    return rows.filter((p) => {
      if (p.plan !== "trial" || p.suspended || !p.createdAt) return false;
      const newEnd = p.createdAt.getTime() + n * DAY_MS;
      const cur = p.trialEndsAt?.getTime() ?? 0;
      if (newEnd <= cur) return false; // nunca encurta
      if (newEnd <= now) return false; // não adianta: continuaria vencido
      return includeExpired || cur > now;
    });
  }, [rows, n, valid, includeExpired]);

  async function save() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const v = await PlatformConfigService.setTrialDays(n);
      onSaved(v);
      setNotice(`Pronto: painéis novos passam a ter ${v} dia(s) de teste.`);
    } catch (e: unknown) {
      setError(errorMessage(e) || "Não foi possível salvar. Confira se as regras do Firestore foram publicadas.");
    } finally {
      setBusy(false);
    }
  }

  async function align() {
    setBusy(true);
    setError(null);
    setNotice(null);
    let ok = 0;
    let fail = 0;
    for (const p of aligned) {
      try {
        const end = new Date((p.createdAt as Date).getTime() + n * DAY_MS);
        await CentralService.setTrialEnd(p, end, `alinhado à duração de ${n} dias`);
        ok++;
      } catch {
        fail++;
      }
    }
    await reload().catch(() => {});
    setBusy(false);
    setNotice(`${ok} teste(s) alinhado(s) a ${n} dias contados da criação.${fail ? ` ${fail} falharam.` : ""}`);
  }

  return (
    <div className="space-y-5">
      <section className="card p-4">
        <h2 className="font-semibold">Duração do teste grátis</h2>
        <p className="mb-3 text-xs text-mist-500">Vale para painéis NOVOS (cadastro pelo site e painéis criados aqui). Aparece na página inicial e no cadastro. Entre {MIN_TRIAL_DAYS} e {MAX_TRIAL_DAYS} dias.</p>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="st-days">Dias de teste</label>
            <input id="st-days" type="number" min={MIN_TRIAL_DAYS} max={MAX_TRIAL_DAYS} className="!w-28" value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
          <button className="btn-primary" disabled={busy || !valid || n === trialDays} onClick={save}>Salvar</button>
        </div>
        {!valid && <p className="mt-2 text-xs text-danger">Use um número inteiro de {MIN_TRIAL_DAYS} a {MAX_TRIAL_DAYS}.</p>}
      </section>

      <section className="card p-4">
        <h2 className="font-semibold">Alinhar testes que já estão rodando</h2>
        <p className="mb-3 text-xs text-mist-500">
          Mudou a duração e quer que quem já cadastrou ganhe o mesmo prazo? Isto recalcula o fim do teste como <b>data de criação + {valid ? n : "N"} dias</b>.
          Só estende (nunca encurta) e só mexe em quem ainda faz diferença.
        </p>
        <div className="mb-3 flex items-center gap-2">
          <input id="st-expired" type="checkbox" className="!h-4 !min-h-0 !w-4 shrink-0" checked={includeExpired} onChange={(e) => setIncludeExpired(e.target.checked)} />
          <label htmlFor="st-expired" className="!mb-0 cursor-pointer text-sm font-normal">Incluir testes já vencidos que voltariam a valer</label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-secondary" disabled={busy || !valid || aligned.length === 0} onClick={align}>
            Alinhar {aligned.length} teste(s)
          </button>
          {aligned.length > 0 && (
            <span className="text-xs text-mist-500">
              {aligned.slice(0, 4).map((p) => p.panelName).join(", ")}{aligned.length > 4 ? ` e mais ${aligned.length - 4}` : ""}
            </span>
          )}
          {valid && aligned.length === 0 && <span className="text-xs text-mist-500">Nenhum teste precisa de ajuste com {n} dias.</span>}
        </div>
      </section>

      <section className="card p-4">
        <h2 className="font-semibold">Regras em vigor</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-mist-300">
          <li>• Teste vencido: o painel é bloqueado no próximo acesso. Os dados ficam guardados.</li>
          <li>• Assinante <b>sem</b> data de validade: nunca é bloqueado.</li>
          <li>• Assinante <b>com</b> validade: bloqueado {SUBSCRIPTION_GRACE_DAYS} dias depois de vencer (carência).</li>
          <li>• Painéis aparecem como “vencendo” quando faltam {SOON_DAYS} dias ou menos.</li>
        </ul>
      </section>

      {error && <div className="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{error}</div>}
      {notice && <div className="rounded-lg bg-success/10 px-4 py-3 text-sm text-success" role="status">{notice}</div>}
    </div>
  );
}

