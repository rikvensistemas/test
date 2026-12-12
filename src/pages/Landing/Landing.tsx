import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandMark, BrandWordmark } from "../../components/BrandMark";
import { Icon, IconName } from "../../components/Icon";
import { ThemeToggle } from "../../components/ThemeToggle";
import { useAuth } from "../../hooks/useAuth";
import { NICHES, NicheId, getNiche } from "../../utils/niches";
import { SEGMENTS, SegmentId, getSegment } from "../../utils/segments";
import { TRIAL_DAYS } from "../../services/TenantService";
import { CONTENT, COMMON_FAQ } from "./landingContent";
import { JourneyBoard } from "./JourneyBoard";

/* ==========================================================================
   Página inicial — visual tecnológico, sóbrio e focado em segurança.
   Topo, segurança e chamada final ficam sempre escuros (.force-dark); o resto
   segue o tema claro/escuro do site. Só descreve o que o sistema realmente faz.
   ========================================================================== */

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

const TRUST: { icon: IconName; title: string; text: string }[] = [
  { icon: "shield", title: "Dados isolados por empresa", text: "Cada painel usa o seu próprio espaço no banco de dados." },
  { icon: "users", title: "Permissões por módulo e ação", text: "Cada pessoa da equipe vê só o que você liberar." },
  { icon: "clipboardCheck", title: "Histórico de cada ação", text: "Quem fez o quê, e quando, fica registrado em log." },
  { icon: "database", title: "Nuvem Google (Firebase)", text: "Login e banco de dados gerenciados, com conexão segura (HTTPS)." },
];

const LAYERS = [
  { n: "01", title: "Entrada controlada", text: "Login por usuário e senha com o Firebase Authentication, do Google. Depois de várias tentativas erradas, o acesso é bloqueado por alguns minutos." },
  { n: "02", title: "Permissões por pessoa", text: "Você libera módulo por módulo e ação por ação. Cancelar pedidos e apagar pagamentos, por exemplo, exige gerente ou administrador." },
  { n: "03", title: "Isolamento por empresa", text: "As regras do banco rodam no servidor e só abrem os dados do painel a quem tem perfil ativo nele. Um painel não enxerga o outro." },
  { n: "04", title: "Auditoria e cópia de segurança", text: "Cada ação vai para o log, e a equipe não consegue editar nem apagar esses registros. O painel também gera uma cópia de segurança dos dados." },
];

const RULES: { ok: boolean; call: string; why: string }[] = [
  { ok: true, call: "ler os pedidos do próprio painel", why: "perfil ativo neste painel" },
  { ok: false, call: "ler dados de outra empresa", why: "painel diferente do seu perfil" },
  { ok: false, call: "cancelar um pedido como vendedor", why: "exige gerente ou administrador" },
  { ok: false, call: "editar ou apagar um registro do log", why: "registros de auditoria são imutáveis" },
  { ok: true, call: "liberar acesso a um funcionário", why: "ação do administrador do painel" },
];

function LockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* "Console" do produto, mostrado no topo (decorativo, dados fictícios) */
/* ------------------------------------------------------------------ */

function HeroConsole() {
  const kpis = [
    { label: "Hoje", value: "24", tone: "text-steel-soft" },
    { label: "A receber", value: "R$ 18,4 mil", tone: "text-champagne" },
    { label: "Pendências", value: "3", tone: "text-warn" },
    { label: "Estoque ok", value: "96%", tone: "text-success" },
  ];
  const nav: IconName[] = ["dashboard", "package", "calendar", "users", "coins", "shield"];
  const logs = [
    { who: "Marina", what: "criou o pedido nº 000142", t: "09:41" },
    { who: "Carlos", what: "registrou um pagamento", t: "09:38" },
    { who: "Admin", what: "alterou permissões do Financeiro", t: "09:12" },
  ];

  return (
    <div className="rise-in relative" aria-hidden="true">
      <div className="glow-orb -right-10 -top-10 h-56 w-56 bg-steel/30" />
      <div className="glass relative overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="ml-3 flex min-w-0 items-center gap-1.5 truncate rounded-md bg-white/5 px-2.5 py-1 font-mono text-[11px] text-mist-500">
            <span className="text-success"><LockIcon size={11} /></span>
            painel.suaempresa · sessão protegida
          </span>
        </div>

        <div className="grid grid-cols-[48px_1fr]">
          <div className="flex flex-col items-center gap-2 border-r border-white/10 py-3">
            {nav.map((n, i) => (
              <span key={n} className={`icon-chip !h-8 !w-8 ${i === 0 ? "bg-steel text-white" : "text-mist-700"}`}>
                <Icon name={n} size={15} />
              </span>
            ))}
          </div>

          <div className="min-w-0 space-y-3 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-marca text-sm font-bold text-mist-100">Visão geral</span>
              <span className="font-mono text-[10px] text-mist-700">exemplo ilustrativo</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {kpis.map((k) => (
                <div key={k.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                  <p className={`font-marca text-base font-bold tabular-nums leading-tight sm:text-lg ${k.tone}`}>{k.value}</p>
                  <p className="mt-0.5 text-[10px] text-mist-500">{k.label}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-mist-500">Recebimentos no mês</p>
              <svg viewBox="0 0 300 90" className="mt-2 h-20 w-full" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="heroArea" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="rgb(96 165 224)" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="rgb(96 165 224)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M0 70 C30 62 50 66 80 50 S130 55 160 38 S220 42 250 22 S285 18 300 10 L300 90 L0 90 Z" fill="url(#heroArea)" />
                <path className="draw-line" d="M0 70 C30 62 50 66 80 50 S130 55 160 38 S220 42 250 22 S285 18 300 10" fill="none" stroke="rgb(140 190 238)" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-mist-500">
                <Icon name="clipboardCheck" size={12} /> Registro de ações
              </p>
              <ul className="mt-2 space-y-1.5">
                {logs.map((l) => (
                  <li key={l.t} className="flex items-center gap-2 text-[11px] text-mist-300">
                    <span className="font-mono text-mist-700">{l.t}</span>
                    <span className="min-w-0 truncate">
                      <b className="font-semibold text-mist-100">{l.who}</b> {l.what}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="float-y absolute -left-3 top-28 hidden items-center gap-2 rounded-xl border border-success/30 bg-ink-800/90 px-3 py-2 text-xs font-semibold text-mist-100 shadow-pop backdrop-blur sm:flex lg:-left-9">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-success/15 text-success">
          <Icon name="shield" size={13} />
        </span>
        Dados isolados por empresa
      </div>
      <div className="float-y absolute -right-2 bottom-12 hidden items-center gap-2 rounded-xl border border-steel/30 bg-ink-800/90 px-3 py-2 text-xs font-semibold text-mist-100 shadow-pop backdrop-blur [animation-delay:-3s] sm:flex lg:-right-6">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-steel/15 text-steel-soft">
          <Icon name="check" size={13} />
        </span>
        Ação registrada no log
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [segmentId, setSegmentId] = useState<SegmentId>("locacao");
  const [nicheId, setNicheId] = useState<NicheId>("trajes");

  const segment = getSegment(segmentId);
  const content = CONTENT[segmentId];
  const niche = getNiche(nicheId);

  useEffect(() => {
    const previous = document.title;
    document.title = "RIKVEN Sistemas | Gestão segura para locação, clínicas, oficinas e lojas";
    return () => {
      document.title = previous;
    };
  }, []);

  const start = (id: SegmentId = segmentId) => navigate(`/criar-painel?sistema=${id}`);

  /** Escolhe o sistema e leva a pessoa para a parte da página dele. */
  function choose(id: SegmentId) {
    setSegmentId(id);
    window.setTimeout(() => scrollToId("sistema"), 30);
  }

  const faq = [...content.faq, ...COMMON_FAQ];

  return (
    <div className="min-h-screen text-mist-100">
      {/* ----------------------------- Topo ----------------------------- */}
      <header className="force-dark sticky top-0 z-30 border-b border-white/10 bg-ink-900/80 text-mist-100 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/inicio" aria-label="RIKVEN Sistemas" className="flex items-center gap-2.5 rounded-xl py-1.5">
            <BrandMark height={26} />
            <BrandWordmark width={104} className="hidden sm:block" />
          </Link>

          <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="Seções">
            {[
              ["sistemas", "Sistemas"],
              ["fluxo", "Como funciona"],
              ["modulos", "Módulos"],
              ["seguranca", "Segurança"],
              ["perguntas", "Perguntas"],
            ].map(([id, label]) => (
              <button key={id} onClick={() => scrollToId(id)} className="rounded-lg px-3 py-2 text-sm font-medium text-mist-500 transition-colors hover:bg-white/5 hover:text-mist-100">
                {label}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {isAuthenticated ? (
              <Link to="/" className="btn-primary !py-2">
                Ir para o meu painel
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-secondary !py-2">
                  Entrar
                </Link>
                <Link to="/criar-painel" className="btn-primary !py-2">
                  <span className="sm:hidden">Teste grátis</span>
                  <span className="hidden sm:inline">Começar teste grátis</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* ----------------------------- Hero ----------------------------- */}
        <section className="force-dark relative isolate overflow-hidden bg-ink-900 text-mist-100">
          <div className="tech-grid absolute inset-0 -z-10" />
          <div className="glow-orb -left-24 top-10 -z-10 h-72 w-72 bg-steel/20" />
          <div className="glow-orb -bottom-24 right-1/3 -z-10 h-72 w-72 bg-champagne/10" />

          <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:gap-10 lg:pb-24 lg:pt-20">
            <div className="rise-in">
              <span className="inline-flex items-center gap-2 rounded-full border border-steel/30 bg-steel/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-steel-soft">
                <span className="pulse-dot" /> Plataforma em nuvem · dados protegidos
              </span>
              <h1 className="mt-5 font-marca text-[2.5rem] font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-[3.7rem]">
                Gestão sob controle.
                <br />
                <span className="text-gradient">Dados sob proteção.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-mist-300 sm:text-lg">
                Sistemas de gestão para locação, clínicas, oficinas e lojas, num painel só seu: acesso por permissão, dados isolados da sua empresa e o histórico de cada ação.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/criar-painel" className="btn-primary !px-6 !py-3 text-base">
                  Começar teste grátis
                  <Icon name="arrowRight" size={18} />
                </Link>
                <button onClick={() => scrollToId("sistemas")} className="btn-secondary !px-5 !py-3 text-base">
                  Escolher meu sistema
                </button>
              </div>

              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-mist-300">
                {[`${TRIAL_DAYS} dias grátis`, "Sem cartão de crédito", "Pronto em minutos", "No computador e no celular"].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-success/15 text-success">
                      <Icon name="check" size={12} />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <HeroConsole />
          </div>

          {/* Faixa de confiança */}
          <div className="border-t border-white/10 bg-white/[0.02]">
            <ul className="mx-auto grid max-w-6xl gap-px px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
              {TRUST.map((t) => (
                <li key={t.title} className="flex gap-3 py-5 sm:py-6 lg:px-5 lg:first:pl-0">
                  <span className="icon-chip !h-10 !w-10 border border-steel/25 bg-steel/10 text-steel-soft">
                    <Icon name={t.icon} size={19} />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-mist-100">{t.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-mist-500">{t.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ----------------------- Escolha do sistema ----------------------- */}
        <section id="sistemas" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="max-w-2xl">
              <p className="eyebrow">01 · Escolha o seu sistema</p>
              <h2 className="mt-3 font-marca text-3xl font-bold tracking-tight sm:text-4xl">Um painel feito para o seu tipo de negócio</h2>
              <p className="mt-3 text-mist-500">Cada sistema já vem com as telas, os cadastros e o financeiro certos. Você começa a usar no mesmo dia.</p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4" role="list">
              {SEGMENTS.map((s) => {
                const active = s.id === segmentId;
                return (
                  <article
                    key={s.id}
                    role="listitem"
                    className={`card relative flex flex-col overflow-hidden p-5 hover:-translate-y-1 hover:shadow-pop ${active ? "!border-steel/60 shadow-pop" : ""}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: `linear-gradient(90deg, ${s.tone}, transparent)` }} />
                    <span
                      className="icon-chip !h-11 !w-11"
                      style={{ background: `${s.tone}22`, color: s.tone, boxShadow: `inset 0 0 0 1px ${s.tone}55` }}
                    >
                      <Icon name={s.icon} size={22} />
                    </span>
                    <h3 className="mt-4 font-marca text-xl font-bold leading-tight">{s.label}</h3>
                    <p className="mt-1 text-xs font-semibold text-mist-300">{s.audience}</p>
                    <p className="mt-3 text-sm leading-relaxed text-mist-500">{s.tagline}</p>

                    <ul className="mt-4 space-y-2 text-[13px] text-mist-300">
                      {s.highlights.map((h) => (
                        <li key={h} className="flex gap-2">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-steel/15 text-steel">
                            <Icon name="check" size={10} />
                          </span>
                          {h}
                        </li>
                      ))}
                    </ul>

                    <div className="mt-auto space-y-2 pt-6">
                      <button onClick={() => start(s.id)} className="btn-primary w-full !py-2.5">
                        Criar painel grátis
                        <Icon name="arrowRight" size={16} />
                      </button>
                      <button onClick={() => choose(s.id)} className="w-full rounded-lg py-1.5 text-sm font-semibold text-steel transition-colors hover:text-mist-100" aria-label={`Ver detalhes do ${s.label}`}>
                        Ver detalhes
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <p className="mt-6 text-sm text-mist-500">
              {TRIAL_DAYS} dias grátis, sem cartão. Seu painel fica pronto em poucos minutos e você já entra como administrador.
            </p>
          </div>
        </section>

        {/* ----------------------- Detalhes do sistema escolhido ----------------------- */}
        <section id="sistema" className="scroll-mt-20 border-y border-ink-600/70 bg-ink-800/60">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div role="tablist" aria-label="Sistema" className="mb-10 flex flex-wrap gap-2">
              {SEGMENTS.map((s) => {
                const active = s.id === segmentId;
                return (
                  <button
                    key={s.id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSegmentId(s.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                      active ? "border-steel bg-steel/10 text-mist-100" : "border-ink-600 bg-ink-800 text-mist-300 hover:border-ink-500 hover:bg-ink-700"
                    }`}
                  >
                    <span className={`icon-chip !h-8 !w-8 ${active ? "bg-steel text-white" : "bg-ink-700 text-mist-500"}`}>
                      <Icon name={s.icon} size={16} />
                    </span>
                    {s.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
              <div role="tabpanel" aria-label={segment.label}>
                <h2 className="font-marca text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{content.headline}</h2>
                <div className="mt-5 space-y-4 text-base leading-relaxed text-mist-300">
                  {content.intro.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button onClick={() => start()} className="btn-primary !px-6 !py-3 text-base">
                    Começar com o sistema de {segment.shortLabel.toLowerCase()}
                    <Icon name="arrowRight" size={18} />
                  </button>
                  <button onClick={() => scrollToId("fluxo")} className="btn-secondary !px-5 !py-3 text-base">
                    Ver como funciona
                  </button>
                </div>
              </div>

              <JourneyBoard key={segmentId} journey={content.journey} />
            </div>
          </div>
        </section>

        {/* ----------------------------- Fluxo ----------------------------- */}
        <section id="fluxo" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="max-w-2xl">
              <p className="eyebrow">02 · Como funciona</p>
              <h2 className="mt-3 font-marca text-3xl font-bold tracking-tight sm:text-4xl">{content.flowTitle}</h2>
              <p className="mt-3 text-mist-500">{content.flowLead}</p>
            </div>

            <ol className="relative mt-12 space-y-0">
              {content.flow.map((step, i) => (
                <li key={step.title} className="relative grid gap-x-8 gap-y-2 pb-10 pl-12 last:pb-0 md:grid-cols-[1fr_1.5fr] md:pl-16">
                  {i < content.flow.length - 1 && <span className="absolute left-[15px] top-9 bottom-0 w-px bg-ink-500 md:left-[23px]" />}
                  <span className="absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full border border-steel/50 bg-steel/10 text-sm font-extrabold text-steel md:h-12 md:w-12 md:text-base">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-marca text-xl font-bold md:pt-2.5">{step.title}</h3>
                    <p className="mt-2 inline-block rounded-md border border-steel/30 bg-steel/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-steel">{step.where}</p>
                  </div>
                  <p className="text-[15px] leading-relaxed text-mist-300 md:pt-3">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ----------------------------- Módulos ----------------------------- */}
        <section id="modulos" className="scroll-mt-20 border-y border-ink-600/70 bg-ink-800/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="max-w-2xl">
              <p className="eyebrow">03 · Módulos</p>
              <h2 className="mt-3 font-marca text-3xl font-bold tracking-tight sm:text-4xl">O que vem no painel</h2>
              <p className="mt-3 text-mist-500">Tudo que a rotina do seu negócio usa, já ligado entre si desde o primeiro acesso.</p>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {content.modules.map((m, i) => (
                <div key={m.name} className="card p-5 hover:-translate-y-0.5 hover:border-steel/40">
                  <p className="font-mono text-xs font-bold text-steel">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mt-2 font-marca text-lg font-bold">{m.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-mist-300">{m.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ----------------------------- Nichos (só locação) ----------------------------- */}
        {segmentId === "locacao" && (
          <section id="nichos" className="scroll-mt-20">
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
              <div className="max-w-2xl">
                <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">Escolha o seu nicho de locação e comece com tudo no lugar</h2>
                <p className="mt-3 text-mist-500">O nicho prepara as categorias e os recursos do painel. Depois você ajusta como quiser.</p>
              </div>

              <div className="mt-10 grid gap-6 lg:grid-cols-[320px_1fr]">
                <div role="tablist" aria-label="Nichos" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
                  {NICHES.map((n) => {
                    const active = n.id === nicheId;
                    return (
                      <button
                        key={n.id}
                        role="tab"
                        aria-selected={active}
                        onClick={() => setNicheId(n.id)}
                        className={`flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                          active ? "border-steel bg-steel/10 text-mist-100" : "border-ink-600 bg-ink-800 text-mist-300 hover:border-ink-500 hover:bg-ink-700"
                        }`}
                      >
                        <span className={`icon-chip ${active ? "bg-steel text-white" : "bg-ink-700 text-mist-500"}`}>
                          <Icon name={n.icon} size={17} />
                        </span>
                        <span className="whitespace-nowrap lg:whitespace-normal">{n.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div role="tabpanel" className="card p-6 sm:p-8">
                  <h3 className="font-marca text-2xl font-bold">{niche.label}</h3>
                  <p className="mt-1 text-mist-500">{niche.tagline}</p>

                  <div className="mt-6 grid gap-6 sm:grid-cols-2">
                    <div>
                      <p className="text-sm font-bold text-mist-100">Já vem sugerido nos produtos</p>
                      <p className="mt-2 text-sm leading-relaxed text-mist-300">{niche.productTypes.length ? niche.productTypes.join(", ") : "Você cria os seus tipos e categorias."}</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-mist-100">Categorias de cliente no pedido</p>
                      <p className="mt-2 text-sm leading-relaxed text-mist-300">{niche.clientCategories.map((c) => c.label).join(", ")}</p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-sm font-bold text-mist-100">Recursos do nicho</p>
                      <p className="mt-2 text-sm leading-relaxed text-mist-300">
                        {niche.features.fittings && niche.features.measures
                          ? "Data de prova no pedido, medidas das peças e guia de medidas para a equipe."
                          : "Pedido direto, sem etapa de prova ou medidas: retirada, devolução e disponibilidade por período."}
                      </p>
                    </div>
                  </div>

                  <button onClick={() => navigate(`/criar-painel?sistema=locacao&nicho=${niche.id}`)} className="btn-primary mt-8 !px-5 !py-2.5">
                    Começar com este nicho
                    <Icon name="arrowRight" size={16} />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ----------------------------- Segurança ----------------------------- */}
        <section id="seguranca" className="force-dark relative isolate scroll-mt-20 overflow-hidden bg-ink-900 text-mist-100">
          <div className="tech-grid absolute inset-0 -z-10" />
          <div className="glow-orb -right-20 top-1/3 -z-10 h-80 w-80 bg-steel/15" />
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="max-w-3xl">
              <p className="eyebrow !text-steel-soft">Segurança e privacidade</p>
              <h2 className="mt-3 font-marca text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[2.7rem]">
                Seus dados protegidos em camadas, e você enxerga cada uma.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-mist-300 sm:text-lg">
                O que a sua empresa cadastra é só da sua empresa. A proteção não depende de promessa: está nas regras do banco de dados, aplicadas no servidor.
              </p>
            </div>

            <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
              <ol className="space-y-4">
                {LAYERS.map((l) => (
                  <li key={l.n} className="glass flex gap-4 rounded-2xl p-5">
                    <span className="font-mono text-sm font-bold text-steel-soft">{l.n}</span>
                    <div>
                      <h3 className="font-marca text-lg font-bold">{l.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-mist-300">{l.text}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="space-y-4 lg:sticky lg:top-24">
                <div className="glass overflow-hidden rounded-2xl font-mono text-[12.5px]">
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5 text-[11px] text-mist-500">
                    <span>regras do banco · exemplo ilustrativo</span>
                    <span className="flex shrink-0 items-center gap-1.5 text-success">
                      <span className="pulse-dot" /> ativas
                    </span>
                  </div>
                  <ul className="divide-y divide-white/5">
                    {RULES.map((r) => (
                      <li key={r.call} className="flex items-start gap-3 px-4 py-3">
                        <span className={`mt-px font-bold ${r.ok ? "text-success" : "text-danger"}`}>{r.ok ? "✓" : "✕"}</span>
                        <div className="min-w-0">
                          <p className="break-words text-mist-100">{r.call}</p>
                          <p className="mt-0.5 text-mist-500">{r.why}</p>
                        </div>
                        <span className={`ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${r.ok ? "bg-success/15 text-success" : "bg-danger/15 text-danger"}`}>
                          {r.ok ? "PERMITIDO" : "NEGADO"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex gap-3 rounded-2xl border border-champagne/25 bg-champagne/5 p-4 text-sm leading-relaxed text-mist-300">
                  <span className="mt-0.5 shrink-0 text-champagne">
                    <Icon name="alert" size={18} />
                  </span>
                  <p>
                    <b className="text-mist-100">Transparência:</b> o sistema roda no navegador e a proteção dos dados vem do login e das regras do banco. Ao tratar dados pessoais (e de saúde, no caso de clínicas), vale conferir as exigências da LGPD e do seu conselho profissional.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ----------------------------- Perguntas ----------------------------- */}
        <section id="perguntas" className="scroll-mt-20 border-t border-ink-600/70 bg-ink-800/60">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.4fr] lg:gap-16 lg:py-24">
            <div>
              <p className="eyebrow">Dúvidas comuns</p>
              <h2 className="mt-3 font-marca text-3xl font-bold tracking-tight sm:text-4xl">Perguntas frequentes</h2>
              <p className="mt-3 text-mist-500">Sobre o sistema de {segment.shortLabel.toLowerCase()} e o painel em geral.</p>
            </div>
            <div className="divide-y divide-ink-600 border-y border-ink-600">
              {faq.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-bold marker:hidden [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="text-mist-500 transition-transform group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-mist-300">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ----------------------------- Chamada final ----------------------------- */}
        <section className="px-4 py-16 sm:px-6 lg:py-24">
          <div className="force-dark relative isolate mx-auto max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-ink-900 px-6 py-12 text-mist-100 sm:px-12 sm:py-16">
            <div className="tech-grid absolute inset-0 -z-10" />
            <div className="glow-orb -left-16 -top-16 -z-10 h-64 w-64 bg-steel/25" />
            <h2 className="max-w-2xl font-marca text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Crie seu painel de {segment.shortLabel.toLowerCase()} agora e organize o negócio ainda esta semana.
            </h2>
            <ol className="mt-8 grid gap-4 text-sm text-mist-300 sm:grid-cols-3">
              {content.steps.map((st, i) => (
                <li key={st} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <span className="font-mono text-xs font-bold text-steel-soft">0{i + 1}</span>
                  <p className="mt-1 font-bold text-mist-100">{st}</p>
                  <p className="mt-0.5 text-mist-500">{["Prepara as telas certas.", "Você define o código de acesso.", "Comece a usar no mesmo dia."][i]}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button onClick={() => start()} className="btn-primary !px-6 !py-3 text-base">
                Começar teste grátis
                <Icon name="arrowRight" size={18} />
              </button>
              <Link to="/login" className="btn-secondary !px-5 !py-3 text-base">
                Já tenho painel
              </Link>
              <span className="flex items-center gap-2 text-sm text-mist-500">
                <LockIcon size={14} /> {TRIAL_DAYS} dias sem pagar e sem cartão.
              </span>
            </div>
          </div>
        </section>
      </main>

      {/* ----------------------------- Rodapé ----------------------------- */}
      <footer className="force-dark border-t border-white/10 bg-ink-900 text-mist-100">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark height={26} />
              <BrandWordmark width={104} />
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-mist-500">Sistemas de gestão para locação, clínicas, oficinas e lojas, com os dados de cada empresa protegidos e separados.</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mist-300">Sistemas</p>
            <ul className="mt-3 space-y-2 text-sm text-mist-500">
              {SEGMENTS.map((s) => (
                <li key={s.id}>
                  <button onClick={() => choose(s.id)} className="hover:text-mist-100">
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mist-300">Acesso</p>
            <ul className="mt-3 space-y-2 text-sm text-mist-500">
              <li>
                <Link to="/login" className="hover:text-mist-100">Entrar</Link>
              </li>
              <li>
                <Link to="/criar-painel" className="hover:text-mist-100">Teste grátis</Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mist-300">Saiba mais</p>
            <ul className="mt-3 space-y-2 text-sm text-mist-500">
              <li>
                <button onClick={() => scrollToId("seguranca")} className="hover:text-mist-100">Segurança</button>
              </li>
              <li>
                <button onClick={() => scrollToId("perguntas")} className="hover:text-mist-100">Perguntas frequentes</button>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-mist-700 sm:px-6">© {new Date().getFullYear()} RIKVEN Sistemas. Todos os direitos reservados.</p>
        </div>
      </footer>
    </div>
  );
}
