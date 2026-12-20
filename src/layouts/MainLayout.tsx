import React, { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BrandLockup } from "../components/InteractiveLogo";
import { PageLoader } from "../components/PageLoader";
import { GlobalSearch } from "../components/GlobalSearch";
import { SegmentSearch } from "../components/SegmentSearch";
import { SegmentArtCluster } from "../components/SegmentArt";
import { SegmentNotifications } from "../components/SegmentNotifications";
import { Icon, IconName } from "../components/Icon";
import { NotificationsBell } from "../components/NotificationsBell";
import { ThemeToggle } from "../components/ThemeToggle";
import { useTheme } from "../contexts/ThemeContext";
import { TrialBanner } from "../components/TrialBanner";
import { useAuth } from "../hooks/useAuth";
import { AuthService } from "../services/AuthService";
import { ModuleKey, ROLE_LABELS } from "../types";
import { SegmentId } from "../utils/segments";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  group: string;
  moduleKey?: ModuleKey;
  adminOnly?: boolean;
  /** Só aparece nos nichos que usam esse recurso. */
  feature?: "measures";
  /** Em quais sistemas o item existe. Sem isso, aparece em todos. */
  segments?: SegmentId[];
}

const LOC: SegmentId[] = ["locacao"];
const CLI: SegmentId[] = ["clinica"];
const OFI: SegmentId[] = ["oficina"];
const LOJ: SegmentId[] = ["loja"];
const BAR: SegmentId[] = ["barbearia"];

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: "dashboard", group: "Operação", moduleKey: "dashboard" },

  // Locação
  { to: "/agendamentos-clientes", label: "Agendamentos", icon: "calendarCheck", group: "Operação", moduleKey: "bookings" },
  { to: "/agenda", label: "Agenda", icon: "calendar", group: "Operação", moduleKey: "calendar", segments: LOC },
  { to: "/clientes", label: "Clientes", icon: "users", group: "Operação", moduleKey: "clients", segments: [...LOC, ...OFI, ...LOJ, ...BAR] },
  { to: "/estoque", label: "Estoque", icon: "package", group: "Operação", moduleKey: "products", segments: LOC },
  { to: "/pedidos", label: "Pedidos", icon: "bag", group: "Operação", moduleKey: "orders", segments: LOC },

  // Loja
  { to: "/vendas", label: "Vendas", icon: "cart", group: "Loja", moduleKey: "sales", segments: LOJ },
  { to: "/produtos", label: "Produtos", icon: "package", group: "Loja", moduleKey: "storeProducts", segments: LOJ },

  // Clínica
  { to: "/consultas", label: "Agenda de consultas", icon: "calendar", group: "Atendimento", moduleKey: "appointments", segments: CLI },
  { to: "/pacientes", label: "Pacientes", icon: "users", group: "Atendimento", moduleKey: "patients", segments: CLI },
  { to: "/profissionais", label: "Profissionais", icon: "idCard", group: "Cadastros", moduleKey: "staff", segments: CLI },
  { to: "/procedimentos", label: "Procedimentos", icon: "tag", group: "Cadastros", moduleKey: "catalog", segments: CLI },

  // Oficina
  { to: "/ordens-de-servico", label: "Ordens de serviço", icon: "clipboardCheck", group: "Oficina", moduleKey: "serviceOrders", segments: OFI },
  { to: "/veiculos", label: "Veículos", icon: "car", group: "Oficina", moduleKey: "vehicles", segments: OFI },
  { to: "/pecas", label: "Peças", icon: "package", group: "Oficina", moduleKey: "parts", segments: OFI },
  { to: "/servicos", label: "Serviços", icon: "tag", group: "Cadastros", moduleKey: "catalog", segments: OFI },
  { to: "/mecanicos", label: "Mecânicos", icon: "wrench", group: "Cadastros", moduleKey: "staff", segments: OFI },

  // Dinheiro
  { to: "/financeiro", label: "Financeiro", icon: "coins", group: "Dinheiro", moduleKey: "financial" },
  { to: "/caixa", label: "Caixa", icon: "cash", group: "Dinheiro", moduleKey: "cashFlow", segments: LOC },
  { to: "/despesas", label: "Despesas", icon: "trendDown", group: "Dinheiro", moduleKey: "expenses" },
  { to: "/relatorios", label: "Relatórios", icon: "chart", group: "Dinheiro", moduleKey: "reports", segments: LOC },
  { to: "/notas-fiscais", label: "Notas Fiscais", icon: "receipt", group: "Dinheiro", moduleKey: "invoices", segments: LOC },

  { to: "/lista-separacao", label: "Lista de separação", icon: "clipboard", group: "Ferramentas", segments: LOC },
  { to: "/ajuda-medidas", label: "Ajuda com medidas", icon: "ruler", group: "Ferramentas", feature: "measures", segments: LOC },
  { to: "/configuracoes", label: "Configurações", icon: "settings", group: "Sistema", moduleKey: "settings" },
  { to: "/banco-de-dados", label: "Banco de dados", icon: "database", group: "Sistema", adminOnly: true },
  { to: "/logs", label: "Logs", icon: "fileText", group: "Sistema", adminOnly: true },
];

// Breakpoint em que o menu deixa de ser uma gaveta e passa a ficar sempre
// visível. Usamos "lg" (1024px) de propósito — em vez de "md" (768px) —
// porque celulares na horizontal costumam ficar entre 650 e 930px de
// largura, e continuar tratando essa faixa como "gaveta" evita o menu
// disputar espaço com o conteúdo justamente na orientação que mais dava
// problema.
export function MainLayout() {
  const { user, can, isAdmin, tenant, niche, segment } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // O menu recolhido é lembrado entre as visitas (e nunca quebra se o navegador bloquear o armazenamento).
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("rikven-menu-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const { applyCompanyDefault } = useTheme();

  // Tema padrão escolhido pelo administrador da empresa (quem já escolheu o seu, mantém).
  useEffect(() => {
    if (tenant && !tenant.legacy) applyCompanyDefault(tenant.themeDefault);
  }, [tenant?.id, tenant?.themeDefault]);

  // A aba do navegador mostra o nome do painel (que a empresa pode trocar).
  useEffect(() => {
    if (tenant) document.title = `${tenant.panelName} | ${segment.label}`;
  }, [tenant?.panelName, segment.label]);

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.segments && !item.segments.includes(segment.id)) return false;
    if (item.feature && !niche.features[item.feature]) return false;
    if (item.adminOnly) return isAdmin;
    if (item.moduleKey) return can(item.moduleKey, "view");
    return true;
  });

  // Agrupa os itens visíveis, mantendo a ordem; grupos vazios somem.
  const groups: { name: string; items: NavItem[] }[] = [];
  visibleNavItems.forEach((item) => {
    const last = groups[groups.length - 1];
    if (last && last.name === item.group) last.items.push(item);
    else groups.push({ name: item.group, items: [item] });
  });

  async function handleLogout() {
    await AuthService.logout(user);
    navigate("/login");
  }

  const initial = (user?.name || "?").trim().charAt(0).toUpperCase();

  useEffect(() => {
    try {
      localStorage.setItem("rikven-menu-collapsed", collapsed ? "1" : "0");
    } catch {
      /* sem armazenamento: só não lembra */
    }
  }, [collapsed]);

  // Gaveta do celular: Esc fecha e a página de trás não rola enquanto ela está aberta.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  // Trocou de página: a gaveta fecha sozinha.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Tema do sistema: o CSS troca a paleta inteira quando <html data-segment="..."> muda.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.segment = segment.id;
    return () => {
      delete root.dataset.segment;
    };
  }, [segment.id]);

  return (
    <div className="relative min-h-screen">
      {/* Fundo escurecido atrás do menu, só quando ele está aberto como gaveta */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* O menu usa position:fixed com inset-y-0 em vez de uma altura calculada
          (h-screen / 100dvh) — assim ele fica preso à janela de verdade em
          qualquer navegador, sem depender de recálculo de altura durante a
          rolagem (que é o que travava no Safari do iPhone, na horizontal). */}
      <aside
        className={`
          side fixed inset-y-0 left-0 z-40 flex flex-col
          ${collapsed ? "lg:w-[76px]" : "lg:w-64"} w-64
          ${mobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0
          border-r border-ink-600
          transition-transform lg:transition-[width] duration-200
        `}
      >
        {/* Faixa escura de marca: o logotipo é prata sobre preto, então o topo
            do menu fica escuro nos dois temas. Clique na logo para ver o brilho. */}
        <div className="brand-strip relative z-10 flex items-center px-4 h-16 shrink-0">
          {tenant && !tenant.legacy ? (
            <div className="flex items-center gap-3 min-w-0">
              {tenant.logoUrl ? (
                <img src={tenant.logoUrl} alt={`Logo de ${tenant.panelName}`} className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-0.5" draggable={false} />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-steel text-sm font-extrabold text-white">
                  {(tenant.panelName || "?").trim().charAt(0).toUpperCase()}
                </span>
              )}
              <span className={`truncate text-sm font-bold text-white ${collapsed ? "lg:hidden" : ""}`} title={tenant.panelName}>
                {tenant.panelName}
              </span>
            </div>
          ) : (
            <BrandLockup markHeight={26} wordmarkWidth={124} wordmarkClassName={collapsed ? "lg:hidden" : ""} />
          )}
        </div>

        <nav className="flex-1 py-3 px-2 overflow-y-auto overscroll-contain" aria-label="Menu principal">
          {groups.map((g, gi) => (
            <div key={g.name} className={gi > 0 ? "mt-4" : ""}>
              <p
                className={`px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-mist-700 ${
                  collapsed ? "lg:hidden" : ""
                }`}
              >
                {g.name}
              </p>
              {collapsed && gi > 0 && <div className="hidden lg:block mx-3 mb-2 h-px bg-ink-600" />}
              <div className="space-y-0.5">
                {g.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}
                  >
                    <span className="icon-chip">
                      <Icon name={item.icon} size={17} />
                    </span>
                    <span className={`truncate ${collapsed ? "lg:hidden" : ""}`}>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Cartão do sistema, com as figuras do tema */}
        <div className={`relative mx-3 mb-3 overflow-hidden rounded-xl border border-steel/25 bg-steel/10 px-3 py-3 ${collapsed ? "lg:hidden" : ""}`}>
          <SegmentArtCluster segment={segment.id} className="absolute -right-1 bottom-0" />
          <p className="relative text-[10px] font-bold uppercase tracking-[0.14em] text-steel">Sistema</p>
          <p className="relative text-sm font-bold text-mist-100">{segment.shortLabel}</p>
        </div>

        <div className="p-3 border-t border-ink-600 shrink-0">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="btn-ghost w-full !justify-start text-xs mb-3 hidden lg:flex"
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            aria-expanded={!collapsed}
          >
            <Icon name={collapsed ? "chevronsRight" : "chevronsLeft"} size={16} />
            <span className={collapsed ? "hidden" : ""}>Recolher menu</span>
          </button>
          <div className={`flex items-center gap-3 ${collapsed ? "lg:flex-col" : ""}`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-steel/15 text-sm font-bold text-steel ring-1 ring-steel/30">
              {initial}
            </span>
            <div className={`min-w-0 flex-1 ${collapsed ? "lg:hidden" : ""}`}>
              <p className="text-sm font-semibold text-mist-100 truncate">{user?.name}</p>
              <p className="text-xs text-mist-500 truncate">{user?.role ? ROLE_LABELS[user.role] || user.role : ""}</p>
            </div>
            <button
              onClick={handleLogout}
              className="btn-ghost !px-2.5 !py-2 shrink-0"
              aria-label="Sair"
              title="Sair"
            >
              <Icon name="logout" size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Deixa espaço pro menu fixo em telas grandes; no celular o menu fica
          fora da tela, então não precisa de margem nenhuma aqui. */}
      <div className={`min-h-screen flex flex-col ${collapsed ? "lg:pl-[76px]" : "lg:pl-64"} transition-[padding] duration-200`}>
        <div className="sticky top-0 z-20 shrink-0">
        <header className="h-16 border-b border-ink-600 bg-ink-800/80 backdrop-blur-xl flex items-center px-3 md:px-6 gap-2 md:gap-4">
          <button
            className="lg:hidden btn-ghost !px-2.5 !py-2 shrink-0"
            onClick={() => {
              setCollapsed(false);
              setMobileOpen(true);
            }}
            aria-label="Abrir menu"
            aria-expanded={mobileOpen}
          >
            <Icon name="menu" size={18} />
          </button>
          {tenant && !tenant.legacy && (
            <div className="lg:hidden flex min-w-0 max-w-[45%] items-center gap-2 shrink-0">
              {tenant.logoUrl && <img src={tenant.logoUrl} alt="" className="h-8 w-8 shrink-0 rounded-md bg-white object-contain p-0.5" draggable={false} />}
              <span className="truncate text-sm font-bold text-mist-100">{tenant.panelName}</span>
            </div>
          )}
          {segment.id === "locacao" ? <GlobalSearch /> : segment.id === "barbearia" ? <div className="flex-1" /> : <SegmentSearch />}
          <div className="ml-auto flex items-center gap-2 md:gap-3 shrink-0">
            <div className="hidden md:block rounded-full border border-ink-600 bg-ink-700/70 px-3 py-1.5 text-xs text-mist-500 first-letter:uppercase">
              {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}
            </div>
            <ThemeToggle />
            {segment.id === "locacao" ? <NotificationsBell /> : segment.id === "barbearia" ? null : <SegmentNotifications />}
          </div>
        </header>
        <div className="theme-stripe" aria-hidden="true" />
        </div>
        <main className="relative z-10 flex-1 p-3 md:p-6 min-w-0">
          {/* key = rota: a cada troca de página o conteúdo entra com um fade suave */}
          <div key={location.pathname} className="page-enter">
            <TrialBanner />
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
