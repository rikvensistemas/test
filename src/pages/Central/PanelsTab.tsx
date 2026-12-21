import React, { useMemo, useState } from "react";
import { ConfirmDialog } from "../../components/Modal";
import { StatCard } from "../../components/StatCard";
import { LEGACY_TENANT_ID } from "../../firebase/tenant";
import { CentralService, PanelRow } from "../../services/CentralService";
import { errorMessage } from "../../utils/errors";
import { getNiche } from "../../utils/niches";
import { SEGMENTS, getSegment } from "../../utils/segments";
import { describeDays } from "../../utils/trial";
import { Bucket, SOON_DAYS, brl, panelsToCsv, situationOf } from "./helpers";

type Filter = "todos" | "teste" | "vencendo" | "vencidos" | "assinantes" | "desativados";
type Sort = "recentes" | "vencimento" | "nome";

const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR") : "—");

interface Props {
  rows: PanelRow[];
  loading: boolean;
  onManage: (id: string) => void;
  /** Roda uma ação e recarrega a lista. */
  reload: () => Promise<void>;
  onCreate: () => void;
}

export function PanelsTab({ rows, loading, onManage, reload, onCreate }: Props) {
  const [filter, setFilter] = useState<Filter>("todos");
  const [segment, setSegment] = useState<string>("todos");
  const [sort, setSort] = useState<Sort>("recentes");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bulkDays, setBulkDays] = useState("7");
  const [confirm, setConfirm] = useState<{ title: string; message: string; danger?: boolean; run: () => Promise<void> } | null>(null);

  const now = Date.now();
  const sit = useMemo(() => new Map(rows.map((p) => [p.id, situationOf(p)])), [rows]);

  /* --------------------------- indicadores --------------------------- */
  const stats = useMemo(() => {
    const count = (b: Bucket[]) => rows.filter((p) => b.includes(sit.get(p.id)!.bucket)).length;
    const subs = rows.filter((p) => p.plan === "active" && !p.suspended);
    const bySegment = SEGMENTS.map((s) => ({ id: s.id, label: s.shortLabel, tone: s.tone, n: rows.filter((p) => getSegment(p.segment).id === s.id).length }));
    return {
      total: rows.length,
      emTeste: rows.filter((p) => p.plan === "trial" && ["teste", "vencendo"].includes(sit.get(p.id)!.bucket)).length,
      vencendo: count(["vencendo"]),
      vencidos: count(["vencido"]),
      assinantes: subs.length,
      desativados: count(["suspenso"]),
      novos30: rows.filter((p) => p.createdAt && now - p.createdAt.getTime() <= 30 * 86_400_000).length,
      mrr: subs.reduce((t, p) => t + (p.meta.monthlyPrice ?? 0), 0),
      semPreco: subs.filter((p) => p.meta.monthlyPrice === null).length,
      bySegment,
    };
  }, [rows, sit, now]);

  const urgent = useMemo(
    () => rows.filter((p) => ["vencendo", "vencido"].includes(sit.get(p.id)!.bucket)).length,
    [rows, sit]
  );

  /* ------------------------------ lista ------------------------------ */
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((p) => {
      const b = sit.get(p.id)!.bucket;
      if (q && !(p.id.includes(q) || p.panelName.toLowerCase().includes(q) || p.meta.contactName.toLowerCase().includes(q) || p.meta.contactPhone.includes(q))) return false;
      if (segment !== "todos" && getSegment(p.segment).id !== segment) return false;
      switch (filter) {
        case "teste": return p.plan === "trial" && (b === "teste" || b === "vencendo");
        case "vencendo": return b === "vencendo";
        case "vencidos": return b === "vencido";
        case "assinantes": return p.plan === "active" && !p.suspended;
        case "desativados": return b === "suspenso";
        default: return true;
      }
    });
    const key = (p: PanelRow) => sit.get(p.id)!.date?.getTime() ?? Number.MAX_SAFE_INTEGER;
    if (sort === "vencimento") list.sort((a, b) => key(a) - key(b));
    else if (sort === "nome") list.sort((a, b) => a.panelName.localeCompare(b.panelName, "pt-BR"));
    return list;
  }, [rows, sit, filter, segment, sort, search]);

  const filters: { id: Filter; label: string; n: number }[] = [
    { id: "todos", label: "Todos", n: stats.total },
    { id: "teste", label: "Em teste", n: stats.emTeste },
    { id: "vencendo", label: `Vencendo (${SOON_DAYS}d)`, n: stats.vencendo },
    { id: "vencidos", label: "Vencidos", n: stats.vencidos },
    { id: "assinantes", label: "Assinantes", n: stats.assinantes },
    { id: "desativados", label: "Desativados", n: stats.desativados },
  ];

  /* ------------------------------ ações ------------------------------ */
  async function run(label: string, ids: string[], fn: (p: PanelRow) => Promise<unknown>) {
    setBusy(label);
    setError(null);
    setNotice(null);
    let ok = 0;
    const failed: string[] = [];
    for (const id of ids) {
      const p = rows.find((r) => r.id === id);
      if (!p) continue;
      try {
        await fn(p);
        ok++;
      } catch (e: unknown) {
        failed.push(`${p.panelName}: ${errorMessage(e) || "erro"}`);
      }
    }
    try {
      await reload();
    } catch {
      /* a lista antiga continua na tela */
    }
    if (failed.length) setError(`${ok} concluído(s), ${failed.length} com erro. ${failed.slice(0, 3).join(" · ")}`);
    else setNotice(`${ok} painel(is) atualizado(s).`);
    setBusy(null);
  }

  const pickedRows = rows.filter((p) => picked.has(p.id));
  const allVisiblePicked = visible.length > 0 && visible.every((p) => picked.has(p.id));
  const toggleAll = () => setPicked(allVisiblePicked ? new Set() : new Set(visible.map((p) => p.id)));
  const toggle = (id: string) => {
    const n = new Set(picked);
    n.has(id) ? n.delete(id) : n.add(id);
    setPicked(n);
  };

  const bulkN = Math.trunc(Number(bulkDays));
  const bulkValid = Number.isFinite(bulkN) && bulkN !== 0 && Math.abs(bulkN) <= 365;
  const bulkTrials = pickedRows.filter((p) => p.plan === "trial" && !p.suspended);

  function exportCsv() {
    const blob = new Blob([panelsToCsv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `paineis-rikven-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* indicadores */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Painéis" value={stats.total} tone="steel" icon="store" hint={`${stats.novos30} novo(s) nos últimos 30 dias`} />
        <StatCard label="Em teste" value={stats.emTeste} tone="neutral" icon="clock" hint={`${stats.vencendo} vencendo em ${SOON_DAYS} dias`} onClick={() => setFilter("teste")} />
        <StatCard label="Assinantes" value={stats.assinantes} tone="success" icon="check" hint={stats.mrr > 0 ? `${brl(stats.mrr)}/mês combinado` : "defina a mensalidade em cada painel"} onClick={() => setFilter("assinantes")} />
        <StatCard label="Teste/assinatura vencidos" value={stats.vencidos} tone={stats.vencidos ? "danger" : "neutral"} icon="alert" hint="bloqueados no próximo acesso" onClick={() => setFilter("vencidos")} />
      </div>

      {/* por sistema */}
      <div className="card p-4">
        <div className="mb-3 text-sm font-semibold">Painéis por sistema</div>
        <div className="space-y-2">
          {stats.bySegment.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSegment(segment === s.id ? "todos" : s.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-1 py-0.5 text-left text-sm hover:bg-ink-700 ${segment === s.id ? "bg-ink-700" : ""}`}
              aria-pressed={segment === s.id}
            >
              <span className="w-28 shrink-0 truncate text-mist-300">{s.label}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-700">
                <span className="block h-full rounded-full" style={{ width: `${stats.total ? (s.n / stats.total) * 100 : 0}%`, background: s.tone }} />
              </span>
              <span className="w-8 shrink-0 text-right font-semibold">{s.n}</span>
            </button>
          ))}
        </div>
      </div>

      {urgent > 0 && filter !== "vencendo" && filter !== "vencidos" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm">
          <span className="font-semibold text-warn">{urgent} painel(is) pedem atenção:</span>
          <span className="text-mist-300">teste ou assinatura vencendo nos próximos {SOON_DAYS} dias, ou já vencidos.</span>
          <button className="btn-secondary ml-auto !px-3 !py-1.5 text-xs" onClick={() => { setFilter("vencendo"); setSort("vencimento"); }}>Ver vencendo</button>
          <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => { setFilter("vencidos"); setSort("vencimento"); }}>Ver vencidos</button>
        </div>
      )}

      {/* filtros */}
      <div className="flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} className={`seg-item ${filter === f.id ? "seg-item-active" : ""}`}>
            {f.label} ({f.n})
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="max-w-xs" aria-label="Buscar painel" placeholder="Buscar por nome, código ou contato" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="max-w-[11rem]" aria-label="Filtrar por sistema" value={segment} onChange={(e) => setSegment(e.target.value)}>
          <option value="todos">Todos os sistemas</option>
          {SEGMENTS.map((s) => <option key={s.id} value={s.id}>{s.shortLabel}</option>)}
        </select>
        <select className="max-w-[12rem]" aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="recentes">Mais recentes</option>
          <option value="vencimento">Vencimento mais próximo</option>
          <option value="nome">Nome (A–Z)</option>
        </select>
        <div className="ml-auto flex gap-2">
          <button className="btn-secondary" onClick={exportCsv} disabled={visible.length === 0}>Exportar planilha</button>
          <button className="btn-primary" onClick={onCreate}>+ Criar painel</button>
        </div>
      </div>

      {error && <div className="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{error}</div>}
      {notice && <div className="rounded-lg bg-success/10 px-4 py-3 text-sm text-success" role="status">{notice}</div>}

      {/* barra de ações em lote */}
      {picked.size > 0 && (
        <div className="card flex flex-wrap items-center gap-3 p-3 text-sm">
          <b>{picked.size} selecionado(s)</b>
          <div className="flex items-center gap-1.5">
            <input className="!w-24" type="number" aria-label="Dias para somar ou tirar" value={bulkDays} onChange={(e) => setBulkDays(e.target.value)} />
            <button
              className="btn-secondary !px-3 !py-1.5 text-xs"
              disabled={!!busy || !bulkValid || bulkTrials.length === 0}
              title={bulkTrials.length === 0 ? "Nenhum dos selecionados está em teste" : ""}
              onClick={() =>
                setConfirm({
                  title: `${bulkN > 0 ? "Somar" : "Tirar"} ${Math.abs(bulkN)} dia(s) de teste?`,
                  message: `Vale para ${bulkTrials.length} painel(is) em teste${pickedRows.length > bulkTrials.length ? ` (${pickedRows.length - bulkTrials.length} ignorado(s): assinantes ou desativados)` : ""}.`,
                  run: () => run("dias", bulkTrials.map((p) => p.id), (p) => CentralService.adjustTrial(p, bulkN, "ajuste em lote")),
                })
              }
            >
              Ajustar dias
            </button>
          </div>
          <button
            className="btn-secondary !px-3 !py-1.5 text-xs"
            disabled={!!busy}
            onClick={() =>
              setConfirm({
                title: "Desativar os painéis selecionados?",
                message: `${pickedRows.filter((p) => !p.suspended && p.id !== LEGACY_TENANT_ID).length} painel(is) ficam sem acesso até você reativar.`,
                danger: true,
                run: () => run("desativar", pickedRows.filter((p) => !p.suspended).map((p) => p.id), (p) => CentralService.setSuspended(p, true)),
              })
            }
          >
            Desativar
          </button>
          <button
            className="btn-secondary !px-3 !py-1.5 text-xs"
            disabled={!!busy}
            onClick={() => run("ativar", pickedRows.filter((p) => p.suspended).map((p) => p.id), (p) => CentralService.setSuspended(p, false))}
          >
            Reativar
          </button>
          <button className="btn-ghost ml-auto !px-3 !py-1.5 text-xs" onClick={() => setPicked(new Set())}>Limpar seleção</button>
          {busy && <span className="text-xs text-mist-500">Aplicando…</span>}
        </div>
      )}

      {/* painel original */}
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="font-semibold">Painel original RIKVEN</div>
          <div className="text-xs text-mist-500">O painel que já existia antes da central. Fica à parte da lista abaixo.</div>
        </div>
        <button className="btn-primary !px-3 !py-1.5 text-xs" onClick={() => CentralService.enterPanel(LEGACY_TENANT_ID)}>Entrar</button>
      </div>

      {/* tabela */}
      <div className="card overflow-x-auto p-0">
        <table className="table-shell">
          <thead>
            <tr>
              <th className="w-10"><input type="checkbox" aria-label="Selecionar todos os listados" checked={allVisiblePicked} onChange={toggleAll} /></th>
              <th>Painel</th>
              <th>Sistema</th>
              <th>Situação</th>
              <th>Vencimento</th>
              <th className="text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="px-4 py-8 text-center text-mist-500">Carregando…</td></tr>}
            {!loading && visible.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-mist-500">Nenhum painel encontrado.</td></tr>}
            {visible.map((p) => {
              const st = sit.get(p.id)!;
              const seg = getSegment(p.segment);
              const isBusy = busy !== null && picked.has(p.id);
              return (
                <tr key={p.id} className={isBusy ? "opacity-50" : ""}>
                  <td className="px-4 py-3"><input type="checkbox" aria-label={`Selecionar ${p.panelName}`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} /></td>
                  <td className="px-4 py-3">
                    <button type="button" className="text-left font-semibold hover:underline" onClick={() => onManage(p.id)}>{p.panelName}</button>
                    <div className="text-xs text-mist-500">
                      {p.id}
                      {p.createdAt && <> · criado {fmt(p.createdAt)}</>}
                      {p.meta.contactName && <> · {p.meta.contactName}</>}
                      {p.meta.notes && <span title="Tem observações" aria-label="Tem observações"> · 📝</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {seg.shortLabel}
                    {seg.id === "locacao" && <span className="block text-xs text-mist-500">{getNiche(p.niche).label}</span>}
                  </td>
                  <td className="px-4 py-3"><span className={`badge ${st.cls}`}>{st.label}</span></td>
                  <td className="px-4 py-3">
                    {st.date ? (
                      <>
                        {fmt(st.date)}
                        <span className="block text-xs text-mist-500">{st.kind === "assinatura" ? "assinatura · " : ""}{describeDays(st.left)}</span>
                      </>
                    ) : p.plan === "active" ? <span className="text-mist-500">sem vencimento</span> : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-nowrap justify-end gap-1.5 whitespace-nowrap">
                      {p.plan === "trial" && !p.suspended && (
                        <>
                          <button className="btn-secondary !px-2.5 !py-1.5 text-xs" disabled={!!busy} title="Somar 7 dias ao teste" onClick={() => run("rapido", [p.id], (r) => CentralService.adjustTrial(r, 7))}>+7d</button>
                          <button className="btn-secondary !px-2.5 !py-1.5 text-xs" disabled={!!busy} title="Somar 30 dias ao teste" onClick={() => run("rapido", [p.id], (r) => CentralService.adjustTrial(r, 30))}>+30d</button>
                        </>
                      )}
                      <button className="btn-primary !px-3 !py-1.5 text-xs" onClick={() => onManage(p.id)}>Gerenciar</button>
                      <button className="btn-secondary !px-3 !py-1.5 text-xs" onClick={() => CentralService.enterPanel(p.id)}>Entrar</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-mist-500">
        {visible.length} de {rows.length} painéis na tela.
        {stats.semPreco > 0 && ` ${stats.semPreco} assinante(s) sem mensalidade definida (não entram na estimativa).`}
      </p>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ""}
        message={confirm?.message ?? ""}
        danger={confirm?.danger}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (c) void c.run();
        }}
      />
    </div>
  );
}
