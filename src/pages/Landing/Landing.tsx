import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandMark, BrandWordmark } from "../../components/BrandMark";
import { Icon, IconName } from "../../components/Icon";
import { ThemeToggle } from "../../components/ThemeToggle";
import { useAuth } from "../../hooks/useAuth";
import { NICHES, NicheId, getNiche } from "../../utils/niches";
import { TRIAL_DAYS } from "../../services/TenantService";

/* ==========================================================================
   Página inicial — apresenta o sistema, conta o projeto e leva ao teste grátis.
   O destaque visual é o "quadro do ciclo da peça" no topo: é exatamente o
   caminho que o sistema organiza (da reserva até voltar ao estoque).
   ========================================================================== */

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/* ------------------------------------------------------------------ */
/* Quadro do ciclo da peça                                             */
/* ------------------------------------------------------------------ */

interface Stage {
  label: string;
  title: string;
  note: string;
  /** Números ilustrativos do estoque naquele momento. */
  counts: [number, number, number, number];
}

const STAGES: Stage[] = [
  {
    label: "Reserva",
    title: "Reservada para 14 de março",
    note: "O sistema confere as datas e avisa se outro pedido já usa a peça no mesmo período.",
    counts: [17, 5, 6, 2],
  },
  {
    label: "Separação",
    title: "Na lista de separação de sexta",
    note: "A equipe imprime a lista do dia e separa cada peça por pedido, sem planilha.",
    counts: [17, 5, 6, 2],
  },
  {
    label: "Retirada",
    title: "Saiu com o cliente",
    note: "Contrato e documento de retirada saem em PDF, já com os dados da sua empresa.",
    counts: [17, 4, 7, 2],
  },
  {
    label: "Em uso",
    title: "Em uso até a devolução",
    note: "O estoque marca a peça como alugada e a agenda mostra quando ela volta.",
    counts: [17, 4, 7, 2],
  },
  {
    label: "Devolução",
    title: "Voltou para a loja",
    note: "Você confere o item e dá baixa. Pagamento em aberto continua visível no pedido.",
    counts: [17, 4, 6, 3],
  },
  {
    label: "Revisão",
    title: "Em lavanderia ou manutenção",
    note: "A peça fica fora das reservas até você liberar. Depois, volta ao estoque.",
    counts: [18, 4, 6, 2],
  },
];

const COUNT_LABELS = ["Disponíveis", "Reservadas", "Em uso", "Em revisão"];

function LifecycleBoard() {
  const [index, setIndex] = useState(1);
  const [paused, setPaused] = useState(false);
  const resumeTimer = useRef<number | null>(null);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  useEffect(() => {
    if (paused || reduceMotion.current) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % STAGES.length), 3200);
    return () => window.clearInterval(id);
  }, [paused]);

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

  const stage = STAGES[index];
  const last = STAGES.length - 1;
  const pct = (index / last) * 100;

  return (
    <figure
      className="relative overflow-hidden rounded-3xl border border-white/10 p-5 sm:p-7 text-white shadow-pop"
      style={{ background: "radial-gradient(120% 130% at 85% 0%, #1d2330 0%, #0c0e13 62%)" }}
      aria-label="Exemplo do caminho de uma peça dentro da locadora"
    >
      {/* malha discreta de fundo */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
        }}
      />

      <div className="relative">
        <div className="flex items-center justify-between gap-3 text-xs text-white/55">
          <span className="font-semibold text-white/80">Caminho de uma peça</span>
          <span>Exemplo ilustrativo</span>
        </div>

        {/* Trilho */}
        <div className="relative mt-12 mb-5 px-3">
          {/* etiqueta da peça: desliza pelo trilho */}
          <div
            className="absolute -top-11 z-10 w-0 transition-[left] duration-[900ms] ease-[cubic-bezier(.65,0,.25,1)] motion-reduce:transition-none"
            style={{ left: `calc(12px + (100% - 24px) * ${pct / 100})` }}
          >
            <div className="relative w-max -translate-x-1/2 whitespace-nowrap rounded-lg bg-champagne px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[#1a1408] shadow-[0_8px_18px_-8px_rgb(0_0_0/0.8)]">
              Peça nº 0142
              <span className="absolute left-1/2 top-full -translate-x-1/2 border-x-[6px] border-t-[7px] border-x-transparent border-t-champagne" />
            </div>
          </div>

          <div className="absolute left-[12px] right-[12px] top-[11px] h-[3px] rounded-full bg-white/20" />
          <div
            className="absolute left-[12px] top-[11px] h-[3px] rounded-full bg-steel transition-[width] duration-[900ms] ease-[cubic-bezier(.65,0,.25,1)] motion-reduce:transition-none"
            style={{ width: `calc((100% - 24px) * ${pct / 100})` }}
          />

          <ol className="relative flex justify-between">
            {STAGES.map((s, i) => {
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
                  <span
                    className={`mt-2 hidden w-[74px] text-center text-[11px] font-semibold leading-tight sm:block ${
                      current ? "text-white" : "text-white/45"
                    }`}
                  >
                    {s.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Texto da etapa atual */}
        <div className="min-h-[104px] sm:min-h-[92px]" aria-live="polite">
          <p className="text-[11px] font-semibold text-steel-soft sm:hidden">{stage.label}</p>
          <p className="font-marca text-xl font-bold leading-snug sm:text-2xl">{stage.title}</p>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/60">{stage.note}</p>
        </div>

        {/* Volta ao estoque */}
        <div className="mt-4 flex items-center gap-2 text-[11px] text-white/45">
          <Icon name="refresh" size={13} />
          <span>Depois da revisão, a peça volta ao estoque e pode ser reservada de novo.</span>
        </div>

        {/* Estoque */}
        <dl className="mt-5 grid grid-cols-4 gap-2 border-t border-white/10 pt-4">
          {STAGES[index].counts.map((n, i) => (
            <div key={COUNT_LABELS[i]}>
              <dd className="font-marca text-2xl font-bold tabular-nums leading-none sm:text-3xl">{n}</dd>
              <dt className="mt-1 text-[10px] leading-tight text-white/50 sm:text-[11px]">{COUNT_LABELS[i]}</dt>
            </div>
          ))}
        </dl>
      </div>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* Conteúdo                                                            */
/* ------------------------------------------------------------------ */

const FLOW: { title: string; text: string; where: string }[] = [
  {
    title: "Orçamento e reserva",
    text: "O pedido já nasce com as datas de prova, retirada, evento e devolução. Se a peça estiver comprometida no período, o sistema mostra qual pedido está em conflito antes de você prometer ao cliente.",
    where: "Pedidos · Estoque",
  },
  {
    title: "Separação",
    text: "A lista de separação reúne o que precisa sair em cada dia, por pedido, e pode ser impressa ou exportada em PDF e Excel.",
    where: "Lista de separação",
  },
  {
    title: "Retirada e contrato",
    text: "Contrato, documento de retirada e pedido interno saem em PDF com o modelo e os dados da sua empresa. Pagamentos parciais ficam registrados no pedido.",
    where: "Documentos · Financeiro",
  },
  {
    title: "Devolução",
    text: "O painel mostra o que volta hoje, o que está atrasado e quanto ainda falta receber de cada pedido.",
    where: "Dashboard · Agenda",
  },
  {
    title: "Revisão e volta ao estoque",
    text: "Lavanderia, manutenção ou indisponível: cada situação tira a peça das reservas até você liberar. O estoque se ajusta sozinho conforme o status do pedido muda.",
    where: "Estoque",
  },
];

const MODULES: { name: string; text: string }[] = [
  { name: "Pedidos", text: "Locação e venda, número sequencial, vários pagamentos, desconto, acréscimo e crédito do cliente. Cancelar exige aprovação de administrador ou gerente." },
  { name: "Estoque", text: "Quantidade por status, fotos, código interno, componentes de um mesmo produto e disponibilidade calculada por período." },
  { name: "Agenda", text: "Retiradas, devoluções e eventos próprios no mesmo calendário, puxados direto dos pedidos." },
  { name: "Clientes", text: "Cadastro completo, histórico de pedidos e crédito disponível para usar em compras futuras." },
  { name: "Dinheiro", text: "Financeiro, caixa diário, despesas e relatórios com gráficos e filtros por período. Controle de nota fiscal por pedido." },
  { name: "Equipe", text: "Cada funcionário entra com seu usuário e vê só o que você liberar, módulo por módulo e ação por ação." },
  { name: "Segurança", text: "Log de tudo o que cada pessoa faz, cópia de segurança do banco de dados e uso tranquilo no celular." },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Os dados da minha empresa ficam misturados com os de outras?",
    a: "Não. Cada painel tem o seu próprio espaço no banco de dados. Clientes, pedidos, estoque e financeiro de uma empresa nunca aparecem em outro painel, e as regras do banco bloqueiam esse acesso no servidor.",
  },
  {
    q: "Quem administra o painel?",
    a: "Você. A conta criada no teste já é administradora: cria funcionários, define o que cada um acessa, muda o nome do painel e a cor, e edita contratos e dados da empresa.",
  },
  {
    q: "Preciso instalar alguma coisa?",
    a: "Não. O sistema roda no navegador, no computador ou no celular, e você entra com o código da empresa, seu usuário e sua senha.",
  },
  {
    q: "Posso mudar o nicho depois de criar o painel?",
    a: "O nicho define o ponto de partida: categorias de cliente, sugestões de produto e recursos como prova e medidas. Tudo o que você cadastrar continua seu e pode ser reorganizado do seu jeito.",
  },
];

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [nicheId, setNicheId] = useState<NicheId>("trajes");
  const niche = getNiche(nicheId);

  useEffect(() => {
    const previous = document.title;
    document.title = "RIKVEN Sistemas | Sistema de gestão para locação";
    return () => {
      document.title = previous;
    };
  }, []);

  const startTrial = () => navigate("/criar-painel");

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
              ["projeto", "O projeto"],
              ["fluxo", "Como funciona"],
              ["modulos", "Módulos"],
              ["nichos", "Nichos"],
              ["perguntas", "Perguntas"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => scrollToId(id)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-mist-500 transition-colors hover:bg-ink-700 hover:text-mist-100"
              >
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
        {/* ----------------------------- Hero ----------------------------- */}
        <section className="relative overflow-hidden">
          <div className="dots-bg pointer-events-none absolute inset-0 opacity-70" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-24 lg:pt-20">
            <div>
              <h1 className="font-marca text-[2.4rem] font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-[3.6rem]">
                Cada peça sabe onde está e quando volta.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-mist-300 sm:text-lg">
                Sistema de gestão para locadoras. Pedido, estoque, agenda, caixa e a logística interna da loja num painel só
                seu, sem planilha e sem conflito de datas.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button onClick={startTrial} className="btn-primary !px-6 !py-3 text-base">
                  Começar teste grátis
                  <Icon name="arrowRight" size={18} />
                </button>
                <button onClick={() => scrollToId("fluxo")} className="btn-secondary !px-5 !py-3 text-base">
                  Ver como funciona
                </button>
              </div>
              <p className="mt-4 text-sm text-mist-500">
                {TRIAL_DAYS} dias grátis, sem cartão. Seu painel fica pronto em poucos minutos e você já entra como administrador.
              </p>
            </div>

            <LifecycleBoard />
          </div>
        </section>

        {/* ----------------------------- Projeto ----------------------------- */}
        <section id="projeto" className="scroll-mt-20 border-y border-ink-600/70 bg-ink-800/60">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:py-24">
            <h2 className="font-marca text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Alugar é a parte fácil. Operar a locação todo dia é o que cansa.
            </h2>
            <div className="space-y-5 text-base leading-relaxed text-mist-300">
              <p>
                O contrato e o pagamento todo mundo resolve. O difícil é saber, em qualquer manhã, o que está reservado, o
                que sai hoje, o que volta, o que está na lavanderia e o que ainda pode ser prometido para a próxima data.
              </p>
              <p>
                O RIKVEN Sistemas foi construído para a área de locação com esse foco: processos logísticos internos bem
                organizados, do orçamento à devolução, com uma única fonte de informação para a equipe inteira. Quando o
                status de um pedido muda, o estoque, a agenda e o financeiro acompanham.
              </p>
              <p>
                Agora o sistema pode ser usado por outras locadoras. Cada empresa cria o seu painel, escolhe o nicho em que
                trabalha e organiza tudo do seu jeito, sem interferir nos dados de ninguém.
              </p>
            </div>
          </div>
        </section>

        {/* ----------------------------- Fluxo ----------------------------- */}
        <section id="fluxo" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="max-w-2xl">
              <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">O caminho da peça, do pedido ao estoque</h2>
              <p className="mt-3 text-mist-500">
                Cada etapa tem seu lugar no sistema. Ninguém precisa perguntar no grupo da equipe onde a peça está.
              </p>
            </div>

            <ol className="relative mt-12 space-y-0">
              {FLOW.map((step, i) => (
                <li key={step.title} className="relative grid gap-x-8 gap-y-2 pb-10 pl-12 last:pb-0 md:grid-cols-[1fr_1.5fr] md:pl-16">
                  {/* fio do ciclo */}
                  {i < FLOW.length - 1 && <span className="absolute left-[15px] top-9 bottom-0 w-px bg-ink-500 md:left-[23px]" />}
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
              <p className="mt-3 max-w-sm text-mist-500">
                Tudo que a rotina de uma locadora usa, já ligado entre si desde o primeiro acesso.
              </p>
            </div>
            <dl className="divide-y divide-ink-600">
              {MODULES.map((m) => (
                <div key={m.name} className="grid gap-1 py-4 first:pt-0 sm:grid-cols-[150px_1fr] sm:gap-6">
                  <dt className="font-marca text-lg font-bold">{m.name}</dt>
                  <dd className="text-[15px] leading-relaxed text-mist-300">{m.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ----------------------------- Isolamento ----------------------------- */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div>
            <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">Seu painel, seus dados, suas regras</h2>
            <ul className="mt-8 space-y-6">
              {[
                {
                  icon: "shield" as IconName,
                  title: "Dados separados por empresa",
                  text: "Cada painel usa só o seu espaço no banco. O que acontece no painel de outra locadora não toca no seu, nem no processamento nem nos dados.",
                },
                {
                  icon: "settings" as IconName,
                  title: "Você é o administrador",
                  text: "Renomeie o painel com o nome da sua empresa, escolha a cor, cadastre a equipe e libere o acesso de cada pessoa.",
                },
                {
                  icon: "users" as IconName,
                  title: "Equipe com permissões",
                  text: "Vendedor vê pedidos e clientes. Financeiro e configurações ficam com quem você decidir.",
                },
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

          {/* dois painéis lado a lado, separados */}
          <div className="relative" aria-hidden="true">
            <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
              {[
                { name: "Locadora Aurora", code: "aurora", rows: ["Pedidos", "Clientes", "Estoque"] },
                { name: "Casa de Festas Lume", code: "lume", rows: ["Pedidos", "Clientes", "Estoque"] },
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

        {/* ----------------------------- Nichos ----------------------------- */}
        <section id="nichos" className="scroll-mt-20 border-y border-ink-600/70 bg-ink-800/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="max-w-2xl">
              <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">Escolha o seu nicho e comece com tudo no lugar</h2>
              <p className="mt-3 text-mist-500">
                O nicho prepara as categorias e os recursos do painel. Depois você ajusta como quiser.
              </p>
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
                        active
                          ? "border-steel bg-steel/10 text-mist-100"
                          : "border-ink-600 bg-ink-800 text-mist-300 hover:border-ink-500 hover:bg-ink-700"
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
                    <p className="mt-2 text-sm leading-relaxed text-mist-300">
                      {niche.productTypes.length ? niche.productTypes.join(", ") : "Você cria os seus tipos e categorias."}
                    </p>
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

                <button onClick={() => navigate(`/criar-painel?nicho=${niche.id}`)} className="btn-primary mt-8 !px-5 !py-2.5">
                  Começar com este nicho
                  <Icon name="arrowRight" size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ----------------------------- Perguntas ----------------------------- */}
        <section id="perguntas" className="scroll-mt-20 mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.4fr] lg:gap-16 lg:py-24">
          <h2 className="font-marca text-3xl font-bold tracking-tight sm:text-4xl">Perguntas frequentes</h2>
          <div className="divide-y divide-ink-600 border-y border-ink-600">
            {FAQ.map((item) => (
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
        </section>

        {/* ----------------------------- Chamada final ----------------------------- */}
        <section className="px-4 pb-16 sm:px-6 lg:pb-24">
          <div
            className="mx-auto max-w-6xl overflow-hidden rounded-3xl border border-white/10 px-6 py-12 text-white sm:px-12 sm:py-16"
            style={{ background: "radial-gradient(120% 140% at 10% 0%, #1d2330 0%, #0c0e13 65%)" }}
          >
            <h2 className="max-w-2xl font-marca text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Crie seu painel agora e organize a locação ainda esta semana.
            </h2>
            <ol className="mt-8 grid gap-4 text-sm text-white/70 sm:grid-cols-3">
              <li>
                <span className="font-bold text-white">1. Escolha o nicho.</span> Prepara categorias e recursos.
              </li>
              <li>
                <span className="font-bold text-white">2. Dê o nome da sua empresa.</span> Você define o código de acesso.
              </li>
              <li>
                <span className="font-bold text-white">3. Entre como administrador.</span> Cadastre a equipe e comece.
              </li>
            </ol>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button onClick={startTrial} className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-bold text-[#0c0e13] transition-transform hover:-translate-y-0.5 active:scale-[0.97]">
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
          <span>Sistema de gestão para locação</span>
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
