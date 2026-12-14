import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { AuthService } from "../../services/AuthService";
import { CentralService, PanelRow } from "../../services/CentralService";
import { NICHES, NicheId, getNiche } from "../../utils/niches";
import { SEGMENTS, SegmentId, getSegment } from "../../utils/segments";
import { LEGACY_TENANT_ID } from "../../firebase/tenant";

import { errorMessage } from "../../utils/errors";
type Filter = "todos" | "ativos" | "desativados" | "teste" | "vencidos";

const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR") : "—");
const daysLeft = (d: Date | null) => (d ? Math.ceil((d.getTime() - Date.now()) / 86400000) : null);

function statusOf(p: PanelRow) {
  if (p.suspended) return { label: "Desativado", cls: "bg-red-500/15 text-red-500" };
  if (p.plan === "active") return { label: "Assinante", cls: "bg-emerald-500/15 text-emerald-500" };
  const left = daysLeft(p.trialEndsAt);
  if (left !== null && left < 0) return { label: "Teste vencido", cls: "bg-amber-500/15 text-amber-500" };
  return { label: left === null ? "Teste" : `Teste · ${left}d`, cls: "bg-sky-500/15 text-sky-500" };
}

export default function Central() {
  const { firebaseUser, loading } = useAuth();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!firebaseUser) return setAllowed(false);
    setAllowed(null);
    AuthService.isPlatformAdmin(firebaseUser.uid).then(setAllowed);
  }, [firebaseUser, loading]);

  if (loading || allowed === null) {
    return <div className="flex h-screen items-center justify-center text-mist-500">Carregando...</div>;
  }
  return allowed ? <Panels /> : <CentralLogin />;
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
        {error && <div className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">{error}</div>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Entrando..." : "Entrar"}</button>
      </form>
    </div>
  );
}

/* ------------------------------ painel ------------------------------ */
function Panels() {
  const [rows, setRows] = useState<PanelRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("todos");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [toDelete, setToDelete] = useState<PanelRow | null>(null);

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
  useEffect(() => { load(); }, [load]);

  async function run(id: string, fn: () => Promise<unknown>) {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: unknown) {
      setError(errorMessage(e) || "Não foi possível concluir a ação.");
    } finally {
      setBusyId(null);
    }
  }

  const stats = useMemo(() => {
    const expired = (p: PanelRow) => p.plan === "trial" && (daysLeft(p.trialEndsAt) ?? 1) < 0;
    return {
      total: rows.length,
      ativos: rows.filter((p) => !p.suspended).length,
      desativados: rows.filter((p) => p.suspended).length,
      teste: rows.filter((p) => !p.suspended && p.plan === "trial" && !expired(p)).length,
      vencidos: rows.filter((p) => !p.suspended && expired(p)).length,
      assinantes: rows.filter((p) => p.plan === "active").length,
    };
  }, [rows]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((p) => {
      if (q && !(p.id.includes(q) || p.panelName.toLowerCase().includes(q))) return false;
      const expired = p.plan === "trial" && (daysLeft(p.trialEndsAt) ?? 1) < 0;
      if (filter === "ativos") return !p.suspended;
      if (filter === "desativados") return p.suspended;
      if (filter === "teste") return !p.suspended && p.plan === "trial" && !expired;
      if (filter === "vencidos") return !p.suspended && expired;
      return true;
    });
  }, [rows, filter, search]);

  const filters: { id: Filter; label: string; n: number }[] = [
    { id: "todos", label: "Todos", n: stats.total },
    { id: "ativos", label: "Ativos", n: stats.ativos },
    { id: "teste", label: "Em teste", n: stats.teste },
    { id: "vencidos", label: "Teste vencido", n: stats.vencidos },
    { id: "desativados", label: "Desativados", n: stats.desativados },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Central de painéis</h1>
          <p className="text-sm text-mist-500">
            {stats.total} painéis · {stats.assinantes} assinantes · {stats.teste} em teste
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => setShowCreate(true)}>+ Criar painel</button>
          <button className="btn-secondary" onClick={async () => { await CentralService.logout(); window.location.reload(); }}>
            Sair
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`seg-item ${filter === f.id ? "seg-item-active" : ""}`}
          >
            {f.label} ({f.n})
          </button>
        ))}
        <input
          className="ml-auto max-w-xs"
          placeholder="Buscar por nome ou código"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && <div className="rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-500">{error}</div>}

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="font-semibold">Painel original RIKVEN</div>
          <div className="text-xs text-mist-500">O painel que já existia antes da central. Fica à parte da lista abaixo.</div>
        </div>
        <button className="btn-primary !px-3 !py-1.5 text-xs" onClick={() => CentralService.enterPanel(LEGACY_TENANT_ID)}>
          Entrar
        </button>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="table-shell">
          <thead>
            <tr>
              <th>Painel</th>
              <th>Sistema</th>
              <th>Situação</th>
              <th>Teste até</th>
              <th>Criado em</th>
              <th className="text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loadingRows && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-mist-500">Carregando...</td></tr>
            )}
            {!loadingRows && visible.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-mist-500">Nenhum painel encontrado.</td></tr>
            )}
            {visible.map((p) => {
              const st = statusOf(p);
              const busy = busyId === p.id;
              return (
                <tr key={p.id} className={busy ? "opacity-50" : ""}>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{p.panelName}</div>
                    <div className="text-xs text-mist-500">código: {p.id}</div>
                  </td>
                  <td className="px-4 py-3">{getSegment(p.segment).shortLabel}{getSegment(p.segment).id === "locacao" && <span className="block text-xs text-mist-500">{getNiche(p.niche).label}</span>}</td>
                  <td className="px-4 py-3"><span className={`badge ${st.cls}`}>{st.label}</span></td>
                  <td className="px-4 py-3">{p.plan === "active" ? "—" : fmt(p.trialEndsAt)}</td>
                  <td className="px-4 py-3">{fmt(p.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button className="btn-primary !px-3 !py-1.5 text-xs" disabled={busy} onClick={() => CentralService.enterPanel(p.id)}>
                        Entrar
                      </button>
                      <button
                        className="btn-secondary !px-3 !py-1.5 text-xs"
                        disabled={busy}
                        onClick={() => run(p.id, () => CentralService.setSuspended(p.id, !p.suspended))}
                      >
                        {p.suspended ? "Ativar" : "Desativar"}
                      </button>
                      {p.plan === "trial" ? (
                        <>
                          <button className="btn-secondary !px-3 !py-1.5 text-xs" disabled={busy} onClick={() => run(p.id, () => CentralService.extendTrial(p, 14))}>
                            +14 dias
                          </button>
                          <button className="btn-secondary !px-3 !py-1.5 text-xs" disabled={busy} onClick={() => run(p.id, () => CentralService.setPlan(p.id, "active"))}>
                            Marcar assinante
                          </button>
                        </>
                      ) : (
                        <button className="btn-secondary !px-3 !py-1.5 text-xs" disabled={busy} onClick={() => run(p.id, () => CentralService.extendTrial(p, 14))}>
                          Voltar p/ teste
                        </button>
                      )}
                      <button className="btn-danger !px-3 !py-1.5 text-xs" disabled={busy} onClick={() => setToDelete(p)}>
                        Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showCreate && <CreateDialog onClose={() => setShowCreate(false)} onCreated={load} />}
      {toDelete && (
        <DeleteDialog
          panel={toDelete}
          onClose={() => setToDelete(null)}
          onDeleted={() => { setToDelete(null); load(); }}
        />
      )}
    </div>
  );
}

/* ----------------------------- diálogos ----------------------------- */
function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={onClose}>
      <div className="card w-full max-w-md space-y-4 p-6" onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [panelName, setPanelName] = useState("");
  const [segment, setSegment] = useState<SegmentId>("locacao");
  const [niche, setNiche] = useState<NicheId>(NICHES[0].id);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; username: string; password: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setDone(await CentralService.createPanel({ panelName, segment, niche, email, code }));
      onCreated();
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível criar o painel.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const text = `Painel: ${panelName}\nEndereço: ${location.origin}${location.pathname}#/login\nCódigo da empresa: ${done.code}\nUsuário: ${done.username}\nSenha: ${done.password}`;
    return (
      <Overlay onClose={onClose}>
        <h2 className="font-display text-lg font-bold">Painel criado</h2>
        <pre className="whitespace-pre-wrap rounded-lg bg-black/10 p-3 text-xs">{text}</pre>
        <p className="text-xs text-mist-500">Guarde a senha agora: ela não aparece de novo.</p>
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={() => navigator.clipboard.writeText(text)}>Copiar dados</button>
          <button className="btn-secondary" onClick={onClose}>Fechar</button>
        </div>
      </Overlay>
    );
  }

  return (
    <Overlay onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <h2 className="font-display text-lg font-bold">Criar painel</h2>
        <div>
          <label htmlFor="n-name">Nome da empresa</label>
          <input id="n-name" required autoFocus maxLength={60} value={panelName} onChange={(e) => setPanelName(e.target.value)} />
        </div>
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
        <div>
          <label htmlFor="n-email">E-mail do dono</label>
          <input id="n-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <p className="mt-1 text-xs text-mist-500">Precisa ser um e-mail ainda sem conta. Dica: nome+loja@gmail.com funciona.</p>
        </div>
        <div>
          <label htmlFor="n-code">Código (opcional)</label>
          <input id="n-code" value={code} onChange={(e) => setCode(e.target.value.toLowerCase())} placeholder="gerado a partir do nome" />
        </div>
        {error && <div className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">{error}</div>}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={busy}>{busy ? "Criando..." : "Criar painel"}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Overlay>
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
    <Overlay onClose={busy ? () => {} : onClose}>
      <h2 className="font-display text-lg font-bold">Excluir “{panel.panelName}”?</h2>
      <p className="text-sm text-mist-500">
        Apaga todos os dados do painel (pedidos, clientes, estoque, financeiro...). Não dá para desfazer.
        A conta de e-mail do dono continua no Firebase Authentication e precisa ser removida lá se quiser reutilizar o e-mail.
      </p>
      <div>
        <label htmlFor="d-code">Digite <b>{panel.id}</b> para confirmar</label>
        <input id="d-code" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
      {error && <div className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">{error}</div>}
      <div className="flex gap-2">
        <button className="btn-danger flex-1" disabled={busy || typed !== panel.id} onClick={confirm}>
          {busy ? "Excluindo..." : "Excluir definitivamente"}
        </button>
        <button className="btn-secondary" disabled={busy} onClick={onClose}>Cancelar</button>
      </div>
    </Overlay>
  );
}
