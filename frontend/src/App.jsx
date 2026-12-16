import Header from "./components/Header";
import Footer from "./components/Footer";
import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import HomePage from "./pages/HomePage";
import EntrarPage from "./pages/EntrarPage";
import MenuPage from "./pages/MenuPage";
import MenuDigital from "./pages/MenuDigital";
import ServiciosPage from "./pages/ServiciosPage";
import QuienesSomos from "./pages/QuienesSomos";
import EquipoDesarrollo from "./pages/EquipoDesarrollo";
import AdminPage from "./pages/AdminPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Reservas from "./pages/Reservas";
import Mozo from "./pages/Mozo";
import SupervisionPedidos from "./pages/SupervisionPedidos";
import CocinaView from "./pages/CocinaView";
import Caja from "./pages/Caja";
import CajaCarta from "./pages/CajaCarta";
import HistorialCierres from "./pages/HistorialCierres";
import HistorialMesas from "./pages/HistorialMesas";
import "./App.css";
import Products from "./pages/Products";
import AdminSales from "./pages/AdminSales";
import ProtectedRoute from "./components/ProtectedRoute";
import useAuthInitializer from "./hooks/useAuthInitializer";
import AdminReservas from "./pages/AdminReservas";
import CalendarioReservas from "./pages/CalendarioReservas";
import MisReservas from "./pages/MisReservas";
import Empleados from "./pages/Empleados";
import InformePagoTotal from "./pages/InformePagoTotal";
import AdminPasswordResets from "./pages/AdminPasswordResets";
import Dashboard from "./pages/Dashboard";
import SuperadminDashboard from "./pages/SuperadminDashboard";
import Reportes from "./pages/Reportes";
import EmployeePanelLayout from "./components/EmployeePanelLayout";
import useUserStore from "./store/useUserStore";
import { AccessibilityProvider, AccessibilityTrigger } from "./components/AccessibilityWidget";

const employeePaths = ['/admin', '/mozo', '/supervision-pedidos', '/encargado-cocina', '/caja'];
const customerPaths = ['/', '/entrar', '/menu', '/menu-digital', '/reservas', '/servicios', '/quienes-somos', '/equipo-desarrollo', '/login', '/register', '/mis-reservas'];
const standaloneTriggerPaths = ['/register', '/mis-reservas'];

function LegacyResumenDiaRedirect() {
  const { user } = useUserStore();
  const destination = user?.role === 'Cajero' ? '/caja' : '/admin/dashboard';
  return <Navigate to={destination} replace />;
}

function App() {
  const location = useLocation();
  const [isNightMode, setIsNightMode] = useState(() => (
    localStorage.getItem("app-theme") === "night"
  ));
  const isEmployeePath = employeePaths.some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`));
  const hideChrome = ["/", "/entrar", "/menu", "/menu-digital", "/reservas", "/servicios", "/quienes-somos", "/equipo-desarrollo", "/login"].includes(location.pathname) || isEmployeePath;
  const toggleNightMode = () => setIsNightMode((current) => !current);

  // Inicializar la autenticación al cargar la aplicación
  const { authReady, isAuthenticated, user, isLoading } = useAuthInitializer();
  const accessibilityAvailable = authReady && !isAuthenticated && !user && !isLoading
    && customerPaths.includes(location.pathname);

  useEffect(() => {
    const theme = isNightMode ? "night" : "day";
    document.documentElement.dataset.theme = theme;
    document.body.classList.toggle("dark-mode", isNightMode);
    localStorage.setItem("app-theme", theme);
  }, [isNightMode]);

  return (
    <AccessibilityProvider available={accessibilityAvailable}>
      {/* Mostrar Header siempre, la navegación se oculta por rol en Header.jsx */}
      {!hideChrome && (
        <Header
          isNightMode={isNightMode}
          onToggleNightMode={() => setIsNightMode((current) => !current)}
        />
      )}
      <div className={location.pathname === "/" ? "" : "main-content"}>
        <Routes>
          <Route
            path="/"
            element={(
              <HomePage
                isNightMode={isNightMode}
                onToggleNightMode={() => setIsNightMode((current) => !current)}
              />
            )}
          />
          <Route
            path="/entrar"
            element={(
              <EntrarPage
                isNightMode={isNightMode}
                onToggleNightMode={() => setIsNightMode((current) => !current)}
              />
            )}
          />
          <Route
            path="/menu"
            element={(
              <MenuPage
                isNightMode={isNightMode}
                onToggleNightMode={() => setIsNightMode((current) => !current)}
              />
            )}
          />
          {/* HU1: Menú digital público accesible por QR - Sin autenticación */}
          <Route path="/menu-digital" element={(
            <MenuDigital
              isNightMode={isNightMode}
              onToggleNightMode={() => setIsNightMode((current) => !current)}
            />
          )} />
          <Route path="/servicios" element={<ServiciosPage isNightMode={isNightMode} onToggleNightMode={toggleNightMode} />} />
          <Route path="/quienes-somos" element={<QuienesSomos isNightMode={isNightMode} onToggleNightMode={toggleNightMode} />} />
          <Route path="/equipo-desarrollo" element={<EquipoDesarrollo isNightMode={isNightMode} onToggleNightMode={toggleNightMode} />} />
          <Route path="/reservas" element={<Reservas isNightMode={isNightMode} onToggleNightMode={toggleNightMode} />} />
          {/* Módulo del Mozo - Gestión de pedidos - Mozos + Supervisión (Gerente, SuperAdmin) */}
          <Route path="/mozo" element={
            <ProtectedRoute role={["Mozo", "Gerente", "SuperAdministrador"]}>
              <EmployeePanelLayout isNightMode={isNightMode} onToggleNightMode={() => setIsNightMode((current) => !current)} roleType="Mozo">
                <Mozo />
              </EmployeePanelLayout>
            </ProtectedRoute>
          } />
          <Route path="/supervision-pedidos" element={
            <ProtectedRoute role={["Gerente", "SuperAdministrador"]}>
              <EmployeePanelLayout
                pageTitle="Supervisión de pedidos"
                isNightMode={isNightMode}
                onToggleNightMode={() => setIsNightMode((current) => !current)}
              >
                <SupervisionPedidos />
              </EmployeePanelLayout>
            </ProtectedRoute>
          } />
          <Route path="/encargado-cocina" element={
            <ProtectedRoute role={["EncargadoCocina", "Gerente", "SuperAdministrador"]}>
              <EmployeePanelLayout isNightMode={isNightMode} onToggleNightMode={() => setIsNightMode((current) => !current)} roleType="EncargadoCocina">
                <CocinaView />
              </EmployeePanelLayout>
            </ProtectedRoute>
          } />
          <Route path="/caja/carta" element={
            <ProtectedRoute role={["Cajero"]}>
              <EmployeePanelLayout
                isNightMode={isNightMode}
                onToggleNightMode={() => setIsNightMode((current) => !current)}
                roleType="Cajero"
              >
                <CajaCarta />
              </EmployeePanelLayout>
            </ProtectedRoute>
          } />
          <Route path="/caja" element={
            <ProtectedRoute role={["Cajero", "Gerente", "SuperAdministrador"]}>
              <EmployeePanelLayout isNightMode={isNightMode} onToggleNightMode={() => setIsNightMode((current) => !current)} roleType="Cajero">
                <Caja />
              </EmployeePanelLayout>
            </ProtectedRoute>
          } />
          <Route path="/caja/historial-cierres" element={
            <ProtectedRoute role={["Cajero", "Gerente", "SuperAdministrador"]}>
              <EmployeePanelLayout
                isNightMode={isNightMode}
                onToggleNightMode={() => setIsNightMode((current) => !current)}
              >
                <HistorialCierres />
              </EmployeePanelLayout>
            </ProtectedRoute>
          } />
          <Route path="/caja/historial-mesas" element={
            <ProtectedRoute role={["Cajero", "Gerente", "SuperAdministrador"]}>
              <EmployeePanelLayout isNightMode={isNightMode} onToggleNightMode={() => setIsNightMode((current) => !current)} roleType="Cajero">
                <HistorialMesas />
              </EmployeePanelLayout>
            </ProtectedRoute>
          } />
          <Route path="/admin/resumen-dia" element={
            <ProtectedRoute role={["Cajero", "Gerente", "SuperAdministrador"]}>
              <LegacyResumenDiaRedirect />
            </ProtectedRoute>
          } />
          <Route path="/login" element={<Login isNightMode={isNightMode} onToggleNightMode={toggleNightMode} />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<Navigate to="/login" replace />} />
          <Route path="/reset-password" element={<Navigate to="/login" replace />} />
          <Route path="/admin" element={
            <ProtectedRoute role={["SuperAdministrador", "Gerente"]}>
                <AdminPage
                  isNightMode={isNightMode}
                  onToggleNightMode={() => setIsNightMode((current) => !current)}
                />
            </ProtectedRoute>
          }>        
            <Route path="dashboard" element={<SuperadminDashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="sales" element={
              <ProtectedRoute role={["SuperAdministrador", "Gerente"]}>
                <AdminSales />
              </ProtectedRoute>
            } />
            <Route path="reservas" element={<AdminReservas />} />
            <Route path="calendario" element={<CalendarioReservas />} />
            <Route path="empleados" element={
              <ProtectedRoute role={["SuperAdministrador", "Gerente"]}>
                <Empleados />
              </ProtectedRoute>
            } />
            <Route path="empleados/informe-pago-total" element={
              <ProtectedRoute role={["SuperAdministrador", "Gerente"]}>
                <InformePagoTotal />
              </ProtectedRoute>
            } />
            <Route path="usuarios" element={
              <ProtectedRoute role={["SuperAdministrador", "Gerente"]}>
                <AdminPasswordResets />
              </ProtectedRoute>
            } />
            <Route path="reportes" element={
              <ProtectedRoute role={["SuperAdministrador", "Gerente"]}>
                <Reportes />
              </ProtectedRoute>
            } />
          </Route>
          <Route path="/mis-reservas" element={<MisReservas />} />
        </Routes>
      </div>
      {!hideChrome && <Footer />}
      {standaloneTriggerPaths.includes(location.pathname) && (
        <AccessibilityTrigger className="accessibility-standalone-trigger" />
      )}
    </AccessibilityProvider>
  );
}

export default App;