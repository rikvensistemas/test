import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandMark, BrandWordmark } from "../../components/BrandMark";
import { Icon, IconName } from "../../components/Icon";
import { ThemeToggle } from "../../components/ThemeToggle";
import { useAuth } from "../../hooks/useAuth";
import { NICHES, NicheId, getNiche } from "../../utils/niches";
import { SEGMENTS, SegmentId, getSegment } from "../../utils/segments";
import { SegmentArt } from "../../components/SegmentArt";
import { TRIAL_DAYS } from "../../services/TenantService";
import { CONTENT, COMMON_FAQ, Journey } from "./landingContent";

/* ==========================================================================
   Página inicial — primeiro a pessoa escolhe QUAL sistema precisa (locação,
   clínica ou oficina). Dali em diante a página mostra só o conteúdo do
   sistema escolhido e leva direto ao cadastro dele (/criar-painel?sistema=...).
   ========================================================================== */

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/* ------------------------------------------------------------------ */
/* Quadro do caminho (peça / consulta / ordem de serviço)              */
/* ------------------------------------------------------------------ */

function JourneyBoard({ journey }: { journey: Journey }) {
  const [index, setIndex] = useState(1);
  const [paused, setPaused] = useState(false);
  const resumeTimer = useRef<number | null>(null);
  const reduceMotion = useRef(false);
  const { stages, countLabels } = journey;

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  useEffect(() => {
    if (paused || reduceMotion.current) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % stages.length), 3200);
    return () => window.clearInterval(id);
  }, [paused, stages.length]);

  useEffect(
    () => () => {
      if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    },
    []
  );

  function pick(i: number) {
    setIndex(i);
    setPaused(true);
    if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setPaused(false), 9000);
  }

  const stage = stages[index];
  const last = stages.length - 1;
  const pct = (index / last) * 100;

  return (
    <figure
      className="relative overflow-hidden rounded-3xl border border-white/10 p-5 sm:p-7 text-white shadow-pop"
      style={{ background: "radial-gradient(120% 130% at 85% 0%, #1d2330 0%, #0c0e13 62%)" }}
      aria-label={journey.ariaLabel}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: "linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
        }}
      />

      <div className="relative">
        <div className="flex items-center justify-between gap-3 text-xs text-white/55">
          <span className="font-semibold text-white/80">{journey.heading}</span>
          <span>Exemplo ilustrativo</span>
        </div>

        <div className="relative mt-12 mb-5 px-3">
          <div
            className="absolute -top-11 z-10 w-0 transition-[left] duration-[900ms] ease-[cubic-bezier(.65,0,.25,1)] motion-reduce:transition-none"
            style={{ left: `calc(12px + (100% - 24px) * ${pct / 100})` }}
          >
            <div className="relative w-max -translate-x-1/2 whitespace-nowrap rounded-lg bg-champagne px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[#1a1408] shadow-[0_8px_18px_-8px_rgb(0_0_0/0.8)]">
              {journey.tag}
              <span className="absolute left-1/2 top-full -translate-x-1/2 border-x-[6px] border-t-[7px] border-x-transparent border-t-champagne" />
            </div>
          </div>

          <div className="absolute left-[12px] right-[12px] top-[11px] h-[3px] rounded-full bg-white/20" />
          <div
            className="absolute left-[12px] top-[11px] h-[3px] rounded-full bg-steel transition-[width] duration-[900ms] ease-[cubic-bezier(.65,0,.25,1)] motion-reduce:transition-none"
            style={{ width: `calc((100% - 24px) * ${pct / 100})` }}
          />

          <ol className="relative flex justify-between">
            {stages.map((s, i) => {
              const done = i < index;
              const current = i === index;
              return (
                <li key={s.label} className="flex w-6 flex-col items-center">
                  <button
                    type="button"
                    onClick={() => pick(i)}
                    aria-label={`${s.label}${current ? " (etapa atual)" : ""}`}
                    aria-current={current ? "step" : undefined}
                    className={`relative flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
                      current
                        ? "border-steel bg-steel text-white"
                        : done
                        ? "border-steel bg-[#0c0e13] text-steel"
                        : "border-white/25 bg-[#0c0e13] text-transparent hover:border-white/55"
                    }`}
                  >
                    {done ? <Icon name="check" size={12} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  </button>
                  <span className={`mt-2 hidden w-[74px] text-center text-[11px] font-semibold leading-tight sm:block ${current ? "text-white" : "text-white/45"}`}>
                    {s.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="min-h-[104px] sm:min-h-[92px]" aria-live="polite">
          <p className="text-[11px] font-semibold text-steel-soft sm:hidden">{stage.label}</p>
          <p className="font-marca text-xl font-bold leading-snug sm:text-2xl">{stage.title}</p>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/60">{stage.note}</p>
        </div>

        <div className="mt-4 flex items-center gap-2 text-[11px] text-white/45">
          <Icon name="refresh" size={13} />
          <span>{journey.footnote}</span>
        </div>

        <dl className="mt-5 grid grid-cols-4 gap-2 border-t border-white/10 pt-4">
          {stage.counts.map((n, i) => (
            <div key={countLabels[i]}>
              <dd className="font-marca text-2xl font-bold tabular-nums leading-none sm:text-3xl">{n}</dd>
              <dt className="mt-1 text-[10px] leading-tight text-white/50 sm:text-[11px]">{countLabels[i]}</dt>
            </div>
          ))}
        </dl>
      </div>
    </figure>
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
    document.title = "RIKVEN Sistemas | Sistemas de gestão para locação, clínicas, oficinas e lojas";
    return () => {
      document.title = previous;
    };
  }, []);

  const start = (id: SegmentId = segmentId) => navigate(`/criar-painel?sistema=${id}`);

  /** Escolhe o sistema e leva a pessoa para a parte da página dele. */
  function choose(id: SegmentId) {
    setSegmentId(id);
    // espera a página trocar o conteúdo antes de rolar
    window.setTimeout(() => scrollToId("sistema"), 30);
  }

  const faq = [...content.faq, ...COMMON_FAQ];

  return (
    <div className="min-h-screen text-mist-100">
      {/* ----------------------------- Topo ----------------------------- */}
      <header className="sticky top-0 z-30 border-b border-ink-600/70 bg-ink-900/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/inicio" aria-label="RIKVEN Sistemas" className="brand-strip flex items-center gap-2.5 rounded-xl px-3 py-1.5">
            <BrandMark height={24} />
            <BrandWordmark width={104} className="hidden sm:block" />
          </Link>

          <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="Seções">
            {[
              ["sistemas", "Sistemas"],
              ["sistema", segment.shortLabel],
              ["fluxo", "Como funciona"],
              ["modulos", "Módulos"],
              ["perguntas", "Perguntas"],
            ].map(([id, label]) => (
              <button key={id} onClick={() => scrollToId(id)} className="rounded-lg px-3 py-2 text-sm font-medium text-mist-500 transition-colors hover:bg-ink-700 hover:text-mist-100">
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
                <Link to="/login" className="btn-ghost !py-2">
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
        {/* ----------------------- Hero: escolha do sistema ----------------------- */}
        <section id="sistemas" className="relative scroll-mt-20 overflow-hidden">
          <div className="dots-bg pointer-events-none absolute inset-0 opacity-70" />
          <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:pb-24 lg:pt-20">
            <div className="max-w-3xl">
              <p className="text-sm font-bold uppercase tracking-[0.14em] text-steel">Um ERP, quatro sistemas</p>
              <h1 className="mt-3 font-marca text-[2.4rem] font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-[3.6rem]">
                Qual sistema o seu negócio precisa?
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-mist-300 sm:text-lg">
                Escolha o seu tipo de negócio e entre direto no sistema feito para ele. Cada um já vem com as telas, os cadastros, o financeiro e até o visual certos, em um painel só seu.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4" role="list">
              {SEGMENTS.map((s) => {
                const active = s.id === segmentId;
                return (
                  <article
                    key={s.id}
                    role="listitem"
                    data-segment={s.id}
                    className={`card relative flex flex-col overflow-hidden p-6 ${active ? "!border-steel/60 shadow-pop" : ""}`}
                    style={{ borderTop: `4px solid ${s.tone}` }}
                  >
                    {/* cada cartão já mostra a paleta e as figuras do seu sistema */}
                    <SegmentArt segment={s.id} count={6} className="text-steel opacity-[0.10]" />
                    <span className="icon-chip relative !h-12 !w-12 text-white" style={{ background: s.tone }}>
                      <Icon name={s.icon} size={24} />
                    </span>
                    <h2 className="mt-4 font-marca text-2xl font-bold leading-tight">{s.label}</h2>
                    <p className="mt-1 text-sm font-semibold text-mist-300">{s.audience}</p>
                    <p className="mt-3 text-[15px] leading-relaxed text-mist-500">{s.tagline}</p>

                    <ul className="mt-4 space-y-2 text-sm text-mist-300">
                      {s.highlights.map((h) => (
                        <li key={h} className="flex gap-2.5">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-steel/15 text-steel">
                            <Icon name="check" size={12} />
                          </span>
                          {h}
                        </li>
                      ))}
                    </ul>

                    <p className="mt-4 text-xs text-mist-500">Ex.: {s.examples.join(" · ")}</p>

                    <div className="mt-auto flex flex-wrap gap-2 pt-6">
                      <button onClick={() => start(s.id)} className="btn-primary !px-4 !py-2.5">
                        Criar painel grátis
                        <Icon name="arrowRight" size={16} />
                      </button>
                      <button onClick={() => choose(s.id)} className="btn-secondary !px-4 !py-2.5" aria-label={`Ver detalhes do ${s.label}`}>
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
        <section
          id="sistema"
          data-segment={segmentId}
          className="relative scroll-mt-20 overflow-hidden border-y border-ink-600/70"
          style={{ backgroundColor: "rgb(var(--c-ink-900))", backgroundImage: "radial-gradient(900px 420px at 90% 0%, var(--bg-glow-a), transparent 65%), radial-gradient(700px 420px at 0% 100%, var(--bg-glow-b), transparent 60%)" }}
        >
          <SegmentArt segment={segmentId} className="text-steel opacity-[0.08]" />
          <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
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
              <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">{content.flowTitle}</h2>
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
                    <p className="mt-1 text-xs font-semibold text-steel">{step.where}</p>
                  </div>
                  <p className="text-[15px] leading-relaxed text-mist-300 md:pt-3">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ----------------------------- Módulos ----------------------------- */}
        <section id="modulos" className="scroll-mt-20 border-y border-ink-600/70 bg-ink-800/60">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.4fr] lg:gap-16 lg:py-24">
            <div>
              <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">O que vem no painel</h2>
              <p className="mt-3 max-w-sm text-mist-500">Tudo que a rotina do seu negócio usa, já ligado entre si desde o primeiro acesso.</p>
            </div>
            <dl className="divide-y divide-ink-600">
              {content.modules.map((m) => (
                <div key={m.name} className="grid gap-1 py-4 first:pt-0 sm:grid-cols-[170px_1fr] sm:gap-6">
                  <dt className="font-marca text-lg font-bold">{m.name}</dt>
                  <dd className="text-[15px] leading-relaxed text-mist-300">{m.text}</dd>
                </div>
              ))}
            </dl>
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

        {/* ----------------------------- Isolamento ----------------------------- */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div>
            <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">Seu painel, seus dados, suas regras</h2>
            <ul className="mt-8 space-y-6">
              {[
                { icon: "shield" as IconName, title: "Dados separados por empresa", text: "Cada painel usa só o seu espaço no banco. O que acontece no painel de outra empresa não toca no seu, nem no processamento nem nos dados." },
                { icon: "settings" as IconName, title: "Você é o administrador", text: "Renomeie o painel com o nome da sua empresa, escolha a cor, cadastre a equipe e libere o acesso de cada pessoa." },
                { icon: "users" as IconName, title: "Equipe com permissões", text: "Cada funcionário vê só o que você liberar. Financeiro, configurações e, na clínica, o prontuário, ficam com quem você decidir." },
              ].map((item) => (
                <li key={item.title} className="flex gap-4">
                  <span className="icon-chip mt-0.5 !h-10 !w-10 bg-steel/10 text-steel">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <div>
                    <h3 className="font-marca text-lg font-bold">{item.title}</h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-mist-300">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative" aria-hidden="true">
            <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
              {[
                { name: "Clínica Vida", code: "clinica-vida", rows: ["Agenda", "Pacientes", "Financeiro"] },
                { name: "Auto Center Silva", code: "auto-silva", rows: ["Ordens de serviço", "Veículos", "Financeiro"] },
              ].map((p, i) => (
                <React.Fragment key={p.code}>
                  {i === 1 && (
                    <div className="flex flex-col items-center justify-center gap-2 text-mist-700">
                      <span className="h-full w-px bg-ink-500" />
                      <Icon name="shield" size={18} />
                      <span className="h-full w-px bg-ink-500" />
                    </div>
                  )}
                  <div className="card overflow-hidden">
                    <div className="brand-strip px-4 py-3">
                      <p className="truncate text-sm font-bold text-white">{p.name}</p>
                      <p className="text-[11px] text-white/50">código: {p.code}</p>
                    </div>
                    <ul className="space-y-1.5 p-3">
                      {p.rows.map((r) => (
                        <li key={r} className="flex items-center justify-between rounded-lg bg-ink-700 px-3 py-2 text-xs text-mist-300">
                          <span>{r}</span>
                          <span className="text-mist-700">só deste painel</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>
        </section>

        {/* ----------------------------- Perguntas ----------------------------- */}
        <section id="perguntas" className="scroll-mt-20 border-t border-ink-600/70 bg-ink-800/60">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.4fr] lg:gap-16 lg:py-24">
            <div>
              <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">Perguntas frequentes</h2>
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
          <div
            className="mx-auto max-w-6xl overflow-hidden rounded-3xl border border-white/10 px-6 py-12 text-white sm:px-12 sm:py-16"
            style={{ background: "radial-gradient(120% 140% at 10% 0%, #1d2330 0%, #0c0e13 65%)" }}
          >
            <h2 className="max-w-2xl font-marca text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Crie seu painel de {segment.shortLabel.toLowerCase()} agora e organize o negócio ainda esta semana.
            </h2>
            <ol className="mt-8 grid gap-4 text-sm text-white/70 sm:grid-cols-3">
              <li><span className="font-bold text-white">1. {content.steps[0]}</span> Prepara as telas certas.</li>
              <li><span className="font-bold text-white">2. {content.steps[1]}</span> Você define o código de acesso.</li>
              <li><span className="font-bold text-white">3. {content.steps[2]}</span> Comece a usar no mesmo dia.</li>
            </ol>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button
                onClick={() => start()}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-bold text-[#0c0e13] transition-transform hover:-translate-y-0.5 active:scale-[0.97]"
              >
                Começar teste grátis
                <Icon name="arrowRight" size={18} />
              </button>
              <span className="text-sm text-white/55">{TRIAL_DAYS} dias sem pagar e sem cartão.</span>
            </div>
          </div>
        </section>
      </main>

      {/* ----------------------------- Rodapé ----------------------------- */}
      <footer className="border-t border-ink-600/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-4 py-8 text-sm text-mist-500 sm:px-6">
          <span className="font-semibold text-mist-300">RIKVEN Sistemas</span>
          <span>Sistemas de gestão para locação, clínicas, oficinas e lojas</span>
          <span className="ml-auto flex gap-5">
            <Link to="/login" className="hover:text-mist-100">
              Entrar
            </Link>
            <Link to="/criar-painel" className="hover:text-mist-100">
              Teste grátis
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
