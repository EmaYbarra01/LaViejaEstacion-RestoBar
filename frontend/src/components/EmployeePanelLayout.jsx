import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { FaBars, FaMoon, FaSun, FaTimes } from 'react-icons/fa';
import useUserStore from '../store/useUserStore';
import './EmployeePanelLayout.css';
import { formatClockDate, formatClockTime } from '../utils/clockFormat';

const employeeNames = {
  SuperAdministrador: 'Lucas Ferreyra',
  Gerente: 'Valeria Medina',
  Mozo: 'Sofía López',
  EncargadoCocina: 'Diego Ruiz',
  Cajero: 'Lucía Pérez'
};

const links = {
  admin: [
    ['/admin/dashboard', 'Dashboard'],
    ['/admin/products', 'Productos'],
    ['/admin/sales', 'Ventas'],
    ['/admin/reservas', 'Reservas'],
    ['/admin/calendario', 'Calendario'],
    ['/admin/empleados', 'Empleados'],
    ['/admin/usuarios', 'Usuarios'],
    ['/supervision-pedidos', 'Supervisión de pedidos'],
    ['/encargado-cocina', 'Supervisión de cocina'],
    ['/caja', 'Caja'],
    ['/admin/reportes', 'Reportes']
  ],
  Mozo: [
    ['/mozo?vista=pedidos', 'Pedidos'],
    ['/mozo?vista=menu', 'Menú'],
    ['/mozo?vista=cuenta', 'Cuenta']
  ],
  EncargadoCocina: [
    ['/encargado-cocina?vista=pendientes', 'Pendientes'],
    ['/encargado-cocina?vista=preparacion', 'En Cocina'],
    ['/encargado-cocina?vista=listos', 'Listos'],
    ['/encargado-cocina?vista=entregados', 'Entregados'],
    ['/encargado-cocina?vista=pagados', 'Pagados']
  ],
  Cajero: [
    ['/caja', 'Cobros'],
    ['/caja/historial-mesas', 'Historial Mesas']
  ]
};

const normalizeRole = (value) => String(value || '').trim().toLowerCase();

const getPanelTitle = (pathname, roleType, role) => {
  if (pathname.startsWith('/admin/products')) return 'Productos';
  if (pathname.startsWith('/admin/sales')) return 'Ventas';
  if (pathname.startsWith('/admin/reservas')) return 'Reservas';
  if (pathname.startsWith('/admin/calendario')) return 'Calendario';
  if (pathname.startsWith('/admin/empleados')) return 'Empleados';
  if (pathname.startsWith('/admin/usuarios')) return 'Usuarios';
  if (pathname.startsWith('/admin/reportes')) return 'Reportes';
  if (pathname.startsWith('/admin/dashboard') || pathname === '/admin') {
    return normalizeRole(role) === 'superadministrador' ? 'Administración' : 'Gerencia';
  }
  if (pathname.startsWith('/supervision-pedidos')) return 'Supervisión de pedidos';
  if (pathname.startsWith('/encargado-cocina')) return 'Supervisión de cocina';
  if (pathname.startsWith('/caja/historial-cierres')) return 'Historial de cierres';
  if (pathname.startsWith('/caja/historial-mesas')) return 'Historial Mesas';
  if (pathname.startsWith('/caja')) return 'Caja - Cobros';
  if (pathname.startsWith('/mozo')) return 'Pedidos';

  if (roleType === 'admin') return normalizeRole(role) === 'superadministrador' ? 'Administración' : 'Gerencia';
  if (role === 'Mozo') return 'Pedidos';
  if (role === 'EncargadoCocina') return 'Cocina';
  if (role === 'Cajero') return 'Caja - Cobros';
  return 'Supervisión de pedidos';
};

function EmployeePanelLayout({
  children,
  roleType = 'admin',
  pageTitle,
  isNightMode,
  onToggleNightMode
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useUserStore();
  const [currentDateTime, setCurrentDateTime] = useState(new Date());
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const role = user?.role || 'SuperAdministrador';
  const normalizedRole = normalizeRole(role);
  const isManagement = ['superadministrador', 'gerente'].includes(normalizedRole);
  const canViewSales = ['superadministrador', 'gerente'].includes(normalizedRole);
  const managementLinks = links.admin.filter(([path]) => (
    (path !== '/admin/empleados' || isManagement)
    && (path !== '/admin/usuarios' || normalizedRole === 'superadministrador')
    && (path !== '/admin/sales' || canViewSales)
  ));
  const panelLinks = isManagement
    ? managementLinks
    : (roleType === 'admin' ? managementLinks : links[role] || links[roleType] || []);
  const title = pageTitle || getPanelTitle(location.pathname, roleType, role);
  const displayName = user?.nombreCompleto || user?.name || employeeNames[role] || 'Usuario';

  useEffect(() => {
    const timer = setInterval(() => setCurrentDateTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isMobileNavOpen) return undefined;

    const closeOnEscape = event => {
      if (event.key === 'Escape') setIsMobileNavOpen(false);
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isMobileNavOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className={`employee-panel${isNightMode ? ' employee-panel-night' : ''}`}>
      {isMobileNavOpen && (
        <button
          type="button"
          className="employee-nav-backdrop"
          aria-label="Cerrar menú del panel"
          onClick={() => setIsMobileNavOpen(false)}
        />
      )}
      <aside
        id="employee-navigation"
        className={`employee-sidebar${isMobileNavOpen ? ' employee-sidebar-open' : ''}`}
      >
        <div className="employee-brand">
          <img src="/logo.svg" alt="La Vieja Estación" />
          <span>Panel de gestión</span>
        </div>
        <div className="employee-user">
          <strong>{displayName}</strong>
          <span>{role}</span>
        </div>
        <nav aria-label="Opciones del panel" className="employee-nav">
          {panelLinks.map(([path, label]) => (
            <NavLink
              key={`${path}-${label}`}
              to={path}
              end
              onClick={() => setIsMobileNavOpen(false)}
              className={({ isActive }) => `employee-nav-link${isActive ? ' active' : ''}`}
            >
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <section className="employee-main">
        <header className="employee-topbar">
          <button
            type="button"
            className="employee-nav-toggle"
            aria-label={isMobileNavOpen ? 'Cerrar navegación' : 'Abrir navegación'}
            aria-expanded={isMobileNavOpen}
            aria-controls="employee-navigation"
            onClick={() => setIsMobileNavOpen(open => !open)}
          >
            {isMobileNavOpen ? <FaTimes /> : <FaBars />}
          </button>
          <h1>LA VIEJA ESTACIÓN</h1>
          <div className="employee-top-actions">
            <div className="employee-clock">
              <span>{formatClockDate(currentDateTime)}</span>
              <strong>{formatClockTime(currentDateTime)}</strong>
            </div>
            <button type="button" className="employee-theme-toggle" onClick={onToggleNightMode} aria-label="Modo nocturno">
              {isNightMode ? <FaSun /> : <FaMoon />}
            </button>
            <button type="button" className="employee-logout" onClick={handleLogout}>↪ Salir</button>
          </div>
        </header>
        <main className="employee-content">
          <div className="employee-content-heading">
            <div>
              <h2>{title}</h2>
              <p>{displayName} · {role}</p>
            </div>
            <span>Panel de gestión</span>
          </div>
          <div className="employee-page-content">{children}</div>
        </main>
        <footer className="employee-footer">© 2026 La Vieja Estación. Todos los derechos reservados.</footer>
      </section>
    </div>
  );
}

export default EmployeePanelLayout;