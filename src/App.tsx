import Renovar from "./pages/Renovar";
import MeuPlano from "./pages/MeuPlano";
import Fiscal from "./pages/Fiscal";
import SiteEditor from "./pages/Site/SiteEditor";
import PublicSite from "./pages/Site/PublicSite";
import InstalarPdv from "./pages/InstalarPdv";
import "./utils/install";
import { OfflineNotice } from "./components/OfflineNotice";
import React, { Suspense, useEffect } from "react";
import { HashRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./hooks/useAuth";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { MainLayout } from "./layouts/MainLayout";
import { PageLoader } from "./components/PageLoader";
import Login from "./pages/Login";
import Landing from "./pages/Landing/Landing";
import Signup from "./pages/Signup/Signup";
import { SUPPORT_KEY } from "./services/AuthService";
import { SegmentId } from "./utils/segments";
import { useProductSales } from "./hooks/useProductSales";

const Dashboard = lazyPage(() => import("./pages/Dashboard/Dashboard"));
const ClientsList = lazyPage(() => import("./pages/Clients/ClientsList"));
const ProductsList = lazyPage(() => import("./pages/Products/ProductsList"));
const OrdersList = lazyPage(() => import("./pages/Orders/OrdersList"));
const Settings = lazyPage(() => import("./pages/Settings/Settings"));
const Financial = lazyPage(() => import("./pages/Financial/Financial"));
const Expenses = lazyPage(() => import("./pages/Expenses/Expenses"));
const CashFlow = lazyPage(() => import("./pages/CashFlow/CashFlow"));
const CalendarPage = lazyPage(() => import("./pages/Calendar/CalendarPage"));
const InvoicesPage = lazyPage(() => import("./pages/Invoices/InvoicesPage"));
const Reports = lazyPage(() => import("./pages/Reports/Reports"));
const PickingList = lazyPage(() => import("./pages/PickingList/PickingList"));
const LogsPage = lazyPage(() => import("./pages/Logs/LogsPage"));
const MeasureGuidePage = lazyPage(() => import("./pages/MeasureGuide/MeasureGuidePage"));
const DatabasePage = lazyPage(() => import("./pages/Database/DatabasePage"));
const Central = lazyPage(() => import("./pages/Central/Central"));
const ClinicDashboard = lazyPage(() => import("./pages/Clinic/ClinicDashboard"));
const PatientsList = lazyPage(() => import("./pages/Clinic/PatientsList"));
const AppointmentsPage = lazyPage(() => import("./pages/Clinic/AppointmentsPage"));
const WorkshopDashboard = lazyPage(() => import("./pages/Workshop/WorkshopDashboard"));
const CustomersList = lazyPage(() => import("./pages/Workshop/CustomersList"));
const VehiclesList = lazyPage(() => import("./pages/Workshop/VehiclesList"));
const ServiceOrdersList = lazyPage(() => import("./pages/Workshop/ServiceOrdersList"));
const PartsList = lazyPage(() => import("./pages/Workshop/PartsList"));
const StoreDashboard = lazyPage(() => import("./pages/Store/StoreDashboard"));
const SalesPage = lazyPage(() => import("./pages/Store/SalesPage"));
const StoreProductsPage = lazyPage(() => import("./pages/Store/StoreProductsPage"));
const StaffPage = lazyPage(() => import("./pages/Shared/StaffPage"));
const CatalogPage = lazyPage(() => import("./pages/Shared/CatalogPage"));
const SegmentFinancial = lazyPage(() => import("./pages/Shared/SegmentFinancial"));
const BookingsPage = lazyPage(() => import("./pages/Bookings/BookingsPage"));
const PublicBooking = lazyPage(() => import("./pages/Booking/PublicBooking"));
const BarberDashboard = lazyPage(() => import("./pages/Barbearia/BarberDashboard"));
const BarberClients = lazyPage(() => import("./pages/Barbearia/BarberClients"));

/* ==========================================================================
   Carregamento sob demanda: cada tela vira um arquivo separado, baixado só
   quando a pessoa abre aquela tela. Antes, o navegador baixava as telas dos
   cinco sistemas de uma vez (um único arquivo de ~2,6 MB), mesmo na página
   inicial.

   Se um deploy novo trocar os arquivos enquanto a pessoa está com a aba
   aberta, o arquivo antigo some e o download falha: nesse caso a página
   recarrega uma única vez para pegar a versão nova.
   ========================================================================== */
const RELOAD_FLAG = "rikven-chunk-reload";
function lazyPage<T extends React.ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return React.lazy(async () => {
    try {
      const mod = await factory();
      sessionStorage.removeItem(RELOAD_FLAG);
      return mod;
    } catch (err) {
      if (sessionStorage.getItem(RELOAD_FLAG) !== "1") {
        sessionStorage.setItem(RELOAD_FLAG, "1");
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw err;
    }
  });
}

/** Só mostra a tela se o painel for de um dos sistemas indicados; senão volta ao início. */
function Only({ segments, children }: { segments: SegmentId[]; children: React.ReactNode }) {
  const { segment } = useAuth();
  return segments.includes(segment.id) ? <>{children}</> : <Navigate to="/" replace />;
}

/**
 * Telas de venda de produtos (Vendas e Produtos): a loja sempre tem; clínica,
 * barbearia e oficina só quando ligam "Também vendo produtos" nas Configurações.
 */
function OnlyProductSales({ children }: { children: React.ReactNode }) {
  const { enabled, ready } = useProductSales();
  if (!ready) return <PageLoader />;
  return enabled ? <>{children}</> : <Navigate to="/" replace />;
}

/** Tela inicial do painel: cada sistema tem o seu dashboard. */
function Home() {
  const { segment } = useAuth();
  if (segment.id === "clinica") return <ClinicDashboard />;
  if (segment.id === "oficina") return <WorkshopDashboard />;
  if (segment.id === "loja") return <StoreDashboard />;
  if (segment.id === "barbearia") return <BarberDashboard />;
  return <Dashboard />;
}

/** Algumas rotas têm uma tela por sistema (ex.: clientes, financeiro). */
function BySegment({ locacao, oficina, clinica, loja, barbearia }: { locacao: React.ReactNode; oficina?: React.ReactNode; clinica?: React.ReactNode; loja?: React.ReactNode; barbearia?: React.ReactNode }) {
  const { segment } = useAuth();
  if (segment.id === "barbearia") return <>{barbearia ?? <Navigate to="/" replace />}</>;
  if (segment.id === "loja") return <>{loja ?? <Navigate to="/" replace />}</>;
  if (segment.id === "oficina") return <>{oficina ?? <Navigate to="/" replace />}</>;
  if (segment.id === "clinica") return <>{clinica ?? <Navigate to="/" replace />}</>;
  return <>{locacao}</>;
}

/** A raiz do site: visitante vê a página inicial; quem está logado entra no painel. */
function RootGate() {
  const { isAuthenticated, loading } = useAuth();
  const { pathname } = useLocation();

  if (loading) {
    return <PageLoader fullScreen />;
  }
  if (!isAuthenticated) {
    return pathname === "/" ? <Landing /> : <Navigate to="/login" replace />;
  }
  const supportId = sessionStorage.getItem(SUPPORT_KEY);
  return (
    <>
      {supportId && (
        <div className="fixed bottom-4 left-1/2 z-[9999] flex -translate-x-1/2 items-center gap-3 rounded-full bg-black/90 px-4 py-2 text-xs font-semibold text-white shadow-lg">
          Modo suporte · painel “{supportId}”
          <button
            className="rounded-full bg-white/15 px-3 py-1 hover:bg-white/25"
            onClick={() => {
              sessionStorage.removeItem(SUPPORT_KEY);
              window.location.hash = "#/central";
              window.location.reload();
            }}
          >
            Voltar à central
          </button>
        </div>
      )}
      <ProtectedRoute>
        <MainLayout />
      </ProtectedRoute>
    </>
  );
}

export default function App() {
  // Em qualquer campo numérico do sistema, selecionar o conteúdo ao focar —
  // assim, digitar direto já substitui o "0" (ou qualquer valor) que estava
  // ali, em vez de grudar o número novo do lado do antigo.
  useEffect(() => {
    function handleFocusIn(e: FocusEvent) {
      const target = e.target as HTMLElement;
      if (target instanceof HTMLInputElement && target.type === "number") {
        target.select();
      }
    }
    document.addEventListener("focusin", handleFocusIn);
    return () => document.removeEventListener("focusin", handleFocusIn);
  }, []);

  return (
    <ThemeProvider>
    <AuthProvider>
      {/* HashRouter evita configuração extra de servidor no GitHub Pages */}
      <HashRouter>
        <Suspense fallback={<PageLoader fullScreen />}>
        <OfflineNotice />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/inicio" element={<Landing />} />
          <Route path="/criar-painel" element={<Signup />} />
          <Route path="/renovar" element={<Renovar />} />
          <Route path="/central" element={<Central />} />
          {/* Página pública de agendamento: link externo, sem login */}
          <Route path="/site/:codigo" element={<PublicSite />} />
          <Route path="/agendar/:codigo" element={<PublicBooking />} />
          <Route path="/teste-gratis" element={<Navigate to="/criar-painel" replace />} />

          <Route path="/" element={<RootGate />}>
            <Route index element={<Home />} />

            {/* ---- Compartilhadas entre os sistemas ---- */}
            <Route
              path="clientes"
              element={
                <ProtectedRoute requiredModule="clients">
                  <BySegment locacao={<ClientsList />} oficina={<CustomersList />} loja={<CustomersList />} barbearia={<BarberClients />} />
                </ProtectedRoute>
              }
            />
            <Route
              path="financeiro"
              element={
                <ProtectedRoute requiredModule="financial">
                  <BySegment locacao={<Financial />} oficina={<SegmentFinancial />} clinica={<SegmentFinancial />} loja={<SegmentFinancial />} barbearia={<SegmentFinancial />} />
                </ProtectedRoute>
              }
            />
            <Route path="agendamentos-clientes" element={<ProtectedRoute requiredModule="bookings"><BookingsPage /></ProtectedRoute>} />
            <Route path="despesas" element={<ProtectedRoute requiredModule="expenses"><Expenses /></ProtectedRoute>} />
            <Route path="configuracoes" element={<ProtectedRoute requiredModule="settings"><Settings /></ProtectedRoute>} />
            <Route path="logs" element={<LogsPage />} />
            <Route path="instalar-pdv" element={<ProtectedRoute requiredModule="sales"><InstalarPdv /></ProtectedRoute>} />
            <Route path="meu-site" element={<ProtectedRoute adminOnly><SiteEditor /></ProtectedRoute>} />
            <Route path="fiscal" element={<ProtectedRoute adminOnly><Fiscal /></ProtectedRoute>} />
            <Route path="meu-plano" element={<ProtectedRoute adminOnly><MeuPlano /></ProtectedRoute>} />
            <Route path="banco-de-dados" element={<ProtectedRoute adminOnly><DatabasePage /></ProtectedRoute>} />

            {/* ---- Locação ---- */}
            <Route path="estoque" element={<Only segments={["locacao"]}><ProtectedRoute requiredModule="products"><ProductsList /></ProtectedRoute></Only>} />
            <Route path="pedidos" element={<Only segments={["locacao"]}><ProtectedRoute requiredModule="orders"><OrdersList /></ProtectedRoute></Only>} />
            <Route path="caixa" element={<Only segments={["locacao"]}><ProtectedRoute requiredModule="cashFlow"><CashFlow /></ProtectedRoute></Only>} />
            <Route path="agenda" element={<Only segments={["locacao"]}><ProtectedRoute requiredModule="calendar"><CalendarPage /></ProtectedRoute></Only>} />
            <Route path="notas-fiscais" element={<Only segments={["locacao"]}><ProtectedRoute requiredModule="invoices"><InvoicesPage /></ProtectedRoute></Only>} />
            <Route path="relatorios" element={<Only segments={["locacao"]}><ProtectedRoute requiredModule="reports"><Reports /></ProtectedRoute></Only>} />
            <Route path="lista-separacao" element={<Only segments={["locacao"]}><PickingList /></Only>} />
            <Route path="ajuda-medidas" element={<Only segments={["locacao"]}><MeasureGuidePage /></Only>} />

            {/* ---- Clínica ---- */}
            <Route path="pacientes" element={<Only segments={["clinica"]}><ProtectedRoute requiredModule="patients"><PatientsList /></ProtectedRoute></Only>} />
            <Route path="consultas" element={<Only segments={["clinica"]}><ProtectedRoute requiredModule="appointments"><AppointmentsPage /></ProtectedRoute></Only>} />
            <Route path="profissionais" element={<Only segments={["clinica"]}><ProtectedRoute requiredModule="staff"><StaffPage /></ProtectedRoute></Only>} />
            <Route path="procedimentos" element={<Only segments={["clinica"]}><ProtectedRoute requiredModule="catalog"><CatalogPage /></ProtectedRoute></Only>} />

            {/* ---- Venda de produtos: loja (sempre) e clínica / barbearia / oficina (opcional) ---- */}
            <Route path="vendas" element={<Only segments={["loja", "clinica", "barbearia", "oficina"]}><OnlyProductSales><ProtectedRoute requiredModule="sales"><SalesPage /></ProtectedRoute></OnlyProductSales></Only>} />
            <Route path="produtos" element={<Only segments={["loja", "clinica", "barbearia", "oficina"]}><OnlyProductSales><ProtectedRoute requiredModule="storeProducts"><StoreProductsPage /></ProtectedRoute></OnlyProductSales></Only>} />

            {/* ---- Oficina ---- */}
            <Route path="veiculos" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="vehicles"><VehiclesList /></ProtectedRoute></Only>} />
            <Route path="ordens-de-servico" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="serviceOrders"><ServiceOrdersList /></ProtectedRoute></Only>} />
            <Route path="pecas" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="parts"><PartsList /></ProtectedRoute></Only>} />
            <Route path="mecanicos" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="staff"><StaffPage /></ProtectedRoute></Only>} />
            <Route path="servicos" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="catalog"><CatalogPage /></ProtectedRoute></Only>} />
          </Route>
        </Routes>
        </Suspense>
      </HashRouter>
    </AuthProvider>
    </ThemeProvider>
  );
}
