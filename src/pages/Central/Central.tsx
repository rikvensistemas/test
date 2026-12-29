import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BrandLockup } from "../../components/InteractiveLogo";
import { Modal } from "../../components/Modal";
import { PageLoader } from "../../components/PageLoader";
import { ThemeToggle } from "../../components/ThemeToggle";
import { useAuth } from "../../hooks/useAuth";
import { AuthService } from "../../services/AuthService";
import { CentralService, PanelRow } from "../../services/CentralService";
import { DEFAULT_TRIAL_DAYS, PlatformConfigService } from "../../services/PlatformConfigService";
import { errorMessage } from "../../utils/errors";
import { NICHES, NicheId } from "../../utils/niches";
import { SEGMENTS, SegmentId } from "../../utils/segments";
import { whatsappNumber } from "../../utils/trial";
import { ManagePanel } from "./ManagePanel";
import { ActivityTab, FinanceTab, SettingsTab } from "./OtherTabs";
import { OffersTab } from "./OffersTab";
import { PlansTab } from "./PlansTab";
import { PanelsTab } from "./PanelsTab";
import { FiscalTab } from "./FiscalTab";
import { RulesTab } from "./RulesTab";
import { situationOf } from "./helpers";

type Tab = "paineis" | "financeiro" | "atividade" | "ajustes" | "planos" | "ofertas" | "fiscal" | "regras";

export default function Central() {
  const { firebaseUser, loading } = useAuth();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!firebaseUser) return setAllowed(false);
    setAllowed(null);
    AuthService.isPlatformAdmin(firebaseUser.uid).then(setAllowed);
  }, [firebaseUser, loading]);

  if (loading || allowed === null) return <PageLoader fullScreen />;
  return allowed ? <Shell /> : <CentralLogin />;
}

/* ------------------------------ login ------------------------------ */
function CentralLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await CentralService.login(email, password);
      window.location.reload();
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div>
          <h1 className="font-display text-xl font-bold">Central de painéis</h1>
          <p className="text-sm text-mist-500">Acesso restrito ao dono da plataforma.</p>
        </div>
        <div>
          <label htmlFor="c-email">E-mail</label>
          <input id="c-email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="c-pass">Senha</label>
          <input id="c-pass" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <div className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</div>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Entrando..." : "Entrar"}</button>
      </form>
    </div>
  );
}

/* ------------------------------ estrutura ------------------------------ */
export function Shell() {
  const [rows, setRows] = useState<PanelRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("paineis");
  const [managingId, setManagingId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [toDelete, setToDelete] = useState<PanelRow | null>(null);
  const [trialDays, setTrialDays] = useState(DEFAULT_TRIAL_DAYS);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await CentralService.listPanels());
    } catch (e: unknown) {
      setError("Não foi possível listar os painéis. Confira se as regras do Firestore foram publicadas. " + (errorMessage(e) || ""));
    } finally {
      setLoadingRows(false);
    }
  }, []);
  useEffect(() => {
    load();
    PlatformConfigService.getTrialDays().then(setTrialDays);
  }, [load]);

  const managing = managingId ? rows.find((r) => r.id === managingId) ?? null : null;
  // se o painel sumiu da lista (excluído), fecha a janela
  useEffect(() => {
    if (managingId && !loadingRows && !managing) setManagingId(null);
  }, [managingId, loadingRows, managing]);

  const summary = useMemo(() => {
    const sit = rows.map((r) => situationOf(r).bucket);
    return { total: rows.length, assinantes: rows.filter((r) => r.plan === "active").length, atencao: sit.filter((b) => b === "vencendo" || b === "vencido").length };
  }, [rows]);

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "planos", label: "Planos" },
    { id: "ofertas", label: "Ofertas" },
    { id: "paineis", label: "Painéis", badge: summary.atencao || undefined },
    { id: "financeiro", label: "Financeiro" },
    { id: "atividade", label: "Atividade" },
    { id: "fiscal", label: "Controles fiscais e de tributos" },
    { id: "regras", label: "Regras fiscais" },
    { id: "ajustes", label: "Ajustes" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="brand-strip hidden rounded-xl px-3.5 py-2 sm:inline-flex">
            <BrandLockup as="span" markHeight={22} wordmarkWidth={96} />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold">Central de painéis</h1>
            <p className="text-sm text-mist-500">{summary.total} painéis · {summary.assinantes} assinantes · teste padrão de {trialDays} dias</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button className="btn-secondary" onClick={async () => { await CentralService.logout(); window.location.reload(); }}>Sair</button>
        </div>
      </header>

      <div className="seg max-w-full overflow-x-auto" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`seg-item whitespace-nowrap ${tab === t.id ? "seg-item-active" : ""}`}>
            {t.label}
            {t.badge ? <span className="ml-1.5 rounded-full bg-warn/20 px-1.5 text-[10px] font-bold text-warn">{t.badge}</span> : null}
          </button>
        ))}
      </div>

      {error && <div className="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{error}</div>}

      {tab === "paineis" && <PanelsTab rows={rows} loading={loadingRows} onManage={setManagingId} reload={load} onCreate={() => setShowCreate(true)} />}
      {tab === "fiscal" && <FiscalTab rows={rows} />}
      {tab === "regras" && <RulesTab />}
      {tab === "planos" && <PlansTab />}
      {tab === "ofertas" && <OffersTab />}
      {tab === "financeiro" && <FinanceTab rows={rows} onManage={setManagingId} />}
      {tab === "atividade" && <ActivityTab rows={rows} onManage={setManagingId} />}
      {tab === "ajustes" && <SettingsTab rows={rows} trialDays={trialDays} onSaved={setTrialDays} reload={load} />}

      {managing && <ManagePanel row={managing} defaultTrialDays={trialDays} onClose={() => setManagingId(null)} onChanged={load} onDelete={setToDelete} />}
      {showCreate && <CreateDialog trialDays={trialDays} onClose={() => setShowCreate(false)} onCreated={load} />}
      {toDelete && <DeleteDialog panel={toDelete} onClose={() => setToDelete(null)} onDeleted={() => { setToDelete(null); load(); }} />}
    </div>
  );
}

/* ----------------------------- diálogos ----------------------------- */
function CreateDialog({ trialDays, onClose, onCreated }: { trialDays: number; onClose: () => void; onCreated: () => void }) {
  const [panelName, setPanelName] = useState("");
  const [segment, setSegment] = useState<SegmentId>("locacao");
  const [niche, setNiche] = useState<NicheId>(NICHES[0].id);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [days, setDays] = useState(String(trialDays));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; username: string; password: string; trialAdjusted: boolean } | null>(null);

  const daysN = Math.round(Number(days));
  const daysOk = Number.isFinite(daysN) && daysN >= 1 && daysN <= 365;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!daysOk) return setError("Dias de teste: use um número de 1 a 365.");
    setBusy(true);
    setError(null);
    try {
      setDone(await CentralService.createPanel({ panelName, segment, niche, email, code, trialDays: daysN, contactPhone: phone }));
      onCreated();
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível criar o painel.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const url = `${location.origin}${location.pathname}#/login`;
    const text = `Painel: ${panelName}\nEndereço: ${url}\nCódigo da empresa: ${done.code}\nUsuário: ${done.username}\nSenha: ${done.password}`;
    const wa = whatsappNumber(phone);
    const waText = `Olá! Seu painel ${panelName} da RIKVEN está pronto.\n\nAcesso: ${url}\nCódigo da empresa: ${done.code}\nUsuário: ${done.username}\nSenha: ${done.password}\n\nSugiro trocar a senha no primeiro acesso.`;
    return (
      <Modal open onClose={onClose} title="Painel criado">
        <pre className="whitespace-pre-wrap rounded-lg bg-ink-700 p-3 text-xs">{text}</pre>
        {!done.trialAdjusted && <p className="mt-2 text-xs text-warn">O painel foi criado, mas não consegui ajustar os dias de teste. Ajuste em Gerenciar → Plano e dias.</p>}
        <p className="mt-2 text-xs text-mist-500">Guarde a senha agora: ela não aparece de novo.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-primary flex-1" onClick={() => navigator.clipboard.writeText(text).catch(() => {})}>Copiar dados</button>
          {wa && <a className="btn-secondary" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(waText)}`}>Enviar no WhatsApp</a>}
          <button className="btn-secondary" onClick={onClose}>Fechar</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title="Criar painel">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="n-name">Nome da empresa</label>
          <input id="n-name" required autoFocus maxLength={60} value={panelName} onChange={(e) => setPanelName(e.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="n-segment">Sistema</label>
            <select id="n-segment" value={segment} onChange={(e) => setSegment(e.target.value as SegmentId)}>
              {SEGMENTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          {segment === "locacao" && (
            <div>
              <label htmlFor="n-niche">Nicho</label>
              <select id="n-niche" value={niche} onChange={(e) => setNiche(e.target.value as NicheId)}>
                {NICHES.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
              </select>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="n-email">E-mail do dono</label>
          <input id="n-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <p className="mt-1 text-xs text-mist-500">Precisa ser um e-mail ainda sem conta. Dica: nome+loja@gmail.com funciona.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="n-phone">WhatsApp (opcional)</label>
            <input id="n-phone" inputMode="tel" placeholder="(73) 99999-0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <label htmlFor="n-days">Dias de teste</label>
            <input id="n-days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
            <p className="mt-1 text-xs text-mist-500">Padrão atual: {trialDays} dias.</p>
          </div>
        </div>
        <div>
          <label htmlFor="n-code">Código (opcional)</label>
          <input id="n-code" value={code} onChange={(e) => setCode(e.target.value.toLowerCase())} placeholder="gerado a partir do nome" />
        </div>
        {error && <div className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</div>}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={busy}>{busy ? "Criando..." : "Criar painel"}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({ panel, onClose, onDeleted }: { panel: PanelRow; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await CentralService.deletePanel(panel.id);
      onDeleted();
    } catch (e: unknown) {
      setError(errorMessage(e) || "Não foi possível excluir.");
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={busy ? () => {} : onClose} title={`Excluir “${panel.panelName}”?`}>
      <p className="text-sm text-mist-500">
        Apaga todos os dados do painel (pedidos, clientes, estoque, financeiro...). Não dá para desfazer.
        A conta de e-mail do dono continua no Firebase Authentication e precisa ser removida lá se quiser reutilizar o e-mail.
        O histórico e os pagamentos registrados na Central são mantidos.
      </p>
      <div className="mt-3">
        <label htmlFor="d-code">Digite <b>{panel.id}</b> para confirmar</label>
        <input id="d-code" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </div>
      {error && <div className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</div>}
      <div className="mt-4 flex gap-2">
        <button className="btn-danger flex-1" disabled={busy || typed !== panel.id} onClick={confirm}>{busy ? "Excluindo..." : "Excluir definitivamente"}</button>
        <button className="btn-secondary" disabled={busy} onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  );
}
