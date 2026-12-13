import React, { useEffect } from "react";
import { HashRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./hooks/useAuth";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { MainLayout } from "./layouts/MainLayout";
import Login from "./pages/Login";
import Landing from "./pages/Landing/Landing";
import Signup from "./pages/Signup/Signup";
import Dashboard from "./pages/Dashboard/Dashboard";
import ClientsList from "./pages/Clients/ClientsList";
import ProductsList from "./pages/Products/ProductsList";
import OrdersList from "./pages/Orders/OrdersList";
import Settings from "./pages/Settings/Settings";
import Financial from "./pages/Financial/Financial";
import Expenses from "./pages/Expenses/Expenses";
import CashFlow from "./pages/CashFlow/CashFlow";
import CalendarPage from "./pages/Calendar/CalendarPage";
import InvoicesPage from "./pages/Invoices/InvoicesPage";
import Reports from "./pages/Reports/Reports";
import PickingList from "./pages/PickingList/PickingList";
import LogsPage from "./pages/Logs/LogsPage";
import MeasureGuidePage from "./pages/MeasureGuide/MeasureGuidePage";
import DatabasePage from "./pages/Database/DatabasePage";
import Central from "./pages/Central/Central";
import { SUPPORT_KEY } from "./services/AuthService";
import { SegmentId } from "./utils/segments";
import ClinicDashboard from "./pages/Clinic/ClinicDashboard";
import PatientsList from "./pages/Clinic/PatientsList";
import AppointmentsPage from "./pages/Clinic/AppointmentsPage";
import WorkshopDashboard from "./pages/Workshop/WorkshopDashboard";
import CustomersList from "./pages/Workshop/CustomersList";
import VehiclesList from "./pages/Workshop/VehiclesList";
import ServiceOrdersList from "./pages/Workshop/ServiceOrdersList";
import PartsList from "./pages/Workshop/PartsList";
import StoreDashboard from "./pages/Store/StoreDashboard";
import SalesPage from "./pages/Store/SalesPage";
import StoreProductsPage from "./pages/Store/StoreProductsPage";
import StaffPage from "./pages/Shared/StaffPage";
import CatalogPage from "./pages/Shared/CatalogPage";
import SegmentFinancial from "./pages/Shared/SegmentFinancial";
import BookingsPage from "./pages/Bookings/BookingsPage";
import PublicBooking from "./pages/Booking/PublicBooking";
import BarberDashboard from "./pages/Barbearia/BarberDashboard";
import BarberClients from "./pages/Barbearia/BarberClients";

/** Só mostra a tela se o painel for de um dos sistemas indicados; senão volta ao início. */
function Only({ segments, children }: { segments: SegmentId[]; children: React.ReactNode }) {
  const { segment } = useAuth();
  return segments.includes(segment.id) ? <>{children}</> : <Navigate to="/" replace />;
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
    return <div className="h-screen flex items-center justify-center bg-ink-900 text-mist-500">Carregando...</div>;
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
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/inicio" element={<Landing />} />
          <Route path="/criar-painel" element={<Signup />} />
          <Route path="/central" element={<Central />} />
          {/* Página pública de agendamento: link externo, sem login */}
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

            {/* ---- Loja ---- */}
            <Route path="vendas" element={<Only segments={["loja"]}><ProtectedRoute requiredModule="sales"><SalesPage /></ProtectedRoute></Only>} />
            <Route path="produtos" element={<Only segments={["loja"]}><ProtectedRoute requiredModule="storeProducts"><StoreProductsPage /></ProtectedRoute></Only>} />

            {/* ---- Oficina ---- */}
            <Route path="veiculos" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="vehicles"><VehiclesList /></ProtectedRoute></Only>} />
            <Route path="ordens-de-servico" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="serviceOrders"><ServiceOrdersList /></ProtectedRoute></Only>} />
            <Route path="pecas" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="parts"><PartsList /></ProtectedRoute></Only>} />
            <Route path="mecanicos" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="staff"><StaffPage /></ProtectedRoute></Only>} />
            <Route path="servicos" element={<Only segments={["oficina"]}><ProtectedRoute requiredModule="catalog"><CatalogPage /></ProtectedRoute></Only>} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
    </ThemeProvider>
  );
}
