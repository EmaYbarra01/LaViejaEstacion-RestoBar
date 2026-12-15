import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import usePedidosCocina from '../hooks/usePedidosCocina';
import PedidoCard from '../components/cocina/PedidoCard';
import { fetchEstadisticasCocina } from '../api/cocinaAPI';
import useUserStore from '../store/useUserStore';
import './CocinaView.css';

const INTERVALO_ACTUALIZACION_MS = 30000;

/**
 * Vista de Cocina para EncargadoCocina
 * Implementa HU5, HU6: Gestión completa de pedidos en cocina
 * 
 * Características:
 * - Visualización en tiempo real de pedidos
 * - Filtros por estado
 * - Estadísticas en tiempo real
 * - Actualización automática vía sockets
 * - Interfaz intuitiva con indicadores visuales
 */
const CocinaView = () => {
  const rol = useUserStore(state => state.user?.role);
  const soloLectura = rol === 'Gerente';
  const [searchParams, setSearchParams] = useSearchParams();
  const vistaInicial = ['preparacion', 'pendientes', 'listos', 'entregados'].includes(searchParams.get('vista'))
    ? searchParams.get('vista')
    : 'pendientes';
  const [vistaActiva, setVistaActiva] = useState(vistaInicial);
  const [estadisticas, setEstadisticas] = useState(null);
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);
  const [errorEstadisticas, setErrorEstadisticas] = useState(null);
  
  // Hook personalizado para manejar pedidos
  const {
    pedidos,
    loading,
    error,
    setFiltroEstado,
    cargarPedidos,
    marcarEnPreparacion,
    marcarListo,
    pedidoActualizando,
  } = usePedidosCocina({
    estadoInicial: null,
    autoRefresh: true,
    refreshInterval: INTERVALO_ACTUALIZACION_MS
  });

  useEffect(() => {
    const vistaSolicitada = searchParams.get('vista');
    const vista = ['preparacion', 'pendientes', 'listos', 'entregados'].includes(vistaSolicitada)
      ? vistaSolicitada
      : 'pendientes';

    if (vistaSolicitada === 'pagados') {
      setSearchParams({ vista: 'pendientes' }, { replace: true });
    }

    setVistaActiva(vista);
    setFiltroEstado(
      vista === 'pendientes'
        ? 'Pendiente'
        : vista === 'preparacion'
          ? 'En Preparación'
          : vista === 'listos'
            ? 'Listo'
            : vista === 'entregados'
              ? 'Entregado'
              : null
    );
  }, [searchParams, setFiltroEstado, setSearchParams]);

  /**
   * Mantener actualizados los conteos de todos los estados de cocina
   */
  const cargarEstadisticas = useCallback(async () => {
    try {
      const data = await fetchEstadisticasCocina();
      if (data.success) {
        setEstadisticas(data.estadisticas);
        setUltimaActualizacion(new Date());
        setErrorEstadisticas(null);
      } else {
        throw new Error(data.mensaje || 'Error al cargar estadísticas');
      }
    } catch (error) {
      console.error('Error al cargar estadísticas:', error);
      setErrorEstadisticas(error.message || 'No se pudieron actualizar los conteos');
    }
  }, []);

  useEffect(() => {
    cargarEstadisticas();
    const interval = setInterval(cargarEstadisticas, INTERVALO_ACTUALIZACION_MS);
    return () => clearInterval(interval);
  }, [cargarEstadisticas]);

  const iniciarPreparacion = async (pedidoId) => {
    const pedido = await marcarEnPreparacion(pedidoId);
    await cargarEstadisticas();
    return pedido;
  };

  const finalizarPedido = async (pedidoId) => {
    const pedido = await marcarListo(pedidoId);
    await cargarEstadisticas();
    return pedido;
  };

  /**
   * Cambiar vista y aplicar filtro
   */
  const cambiarVista = (vista) => {
    setVistaActiva(vista);
    setSearchParams({ vista });
    
    switch (vista) {
      case 'pendientes':
        setFiltroEstado('Pendiente');
        break;
      case 'preparacion':
        setFiltroEstado('En Preparación');
        break;
      case 'listos':
        setFiltroEstado('Listo');
        break;
      case 'entregados':
        setFiltroEstado('Entregado');
        break;
      default:
        setFiltroEstado(null);
    }
  };

  /**
   * Refrescar todo
   */
  const refrescarTodo = async () => {
    await Promise.all([
      cargarPedidos(true),
      cargarEstadisticas()
    ]);
  };

  /**
   * Filtrar pedidos según la vista activa
   */
  const pedidosFiltrados = () => {
    if (!pedidos) return [];
    
    switch (vistaActiva) {
      case 'pendientes':
        return pedidos.filter(p => p.estado === 'Pendiente');
      case 'preparacion':
        return pedidos.filter(p => p.estado === 'En Preparación');
      case 'listos':
        return pedidos.filter(p => p.estado === 'Listo');
      case 'entregados':
        return pedidos.filter(p => p.estado === 'Entregado');
      default:
        return [];
    }
  };

  return (
    <div className="cocina-view">
      {/* Header */}
      <header className="cocina-header">
        <div className="header-content">
          <div>
            <h1 className="cocina-title">Supervisión de cocina</h1>
            <p className="cocina-subtitle">
              {soloLectura
                ? 'Modo de solo lectura: la gestión de estados está reservada a Cocina y Superadministración.'
                : 'Consulta de pedidos pendientes y en preparación'}
            </p>
          </div>
          <button 
            onClick={refrescarTodo} 
            className="btn-refrescar"
            disabled={loading}
          >
            Actualizar
          </button>
        </div>
      </header>

      {/* Estadísticas */}
      {estadisticas && (
        <div className="estadisticas-bar">
          <div className="stat-item">
            <span className="stat-label">Pendientes</span>
            <span className="stat-value pendientes">{estadisticas.pendientes || 0}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">En Preparación</span>
            <span className="stat-value preparacion">{estadisticas.enPreparacion || 0}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Listos</span>
            <span className="stat-value listos">{estadisticas.listos || 0}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Entregados</span>
            <span className="stat-value total">{estadisticas.entregados || 0}</span>
          </div>
        </div>
      )}

      {/* Filtros / Tabs */}
      <div className="filtros-tabs">
        <button
          className={`tab-btn ${vistaActiva === 'pendientes' ? 'active' : ''}`}
          onClick={() => cambiarVista('pendientes')}
        >
          Pendientes
        </button>
        <button className={`tab-btn ${vistaActiva === 'preparacion' ? 'active' : ''}`} onClick={() => cambiarVista('preparacion')}>
          En Cocina
        </button>
        <button
          className={`tab-btn ${vistaActiva === 'listos' ? 'active' : ''}`}
          onClick={() => cambiarVista('listos')}
        >
          Listos
        </button>
        <button
          className={`tab-btn ${vistaActiva === 'entregados' ? 'active' : ''}`}
          onClick={() => cambiarVista('entregados')}
        >
          Entregados
        </button>
      </div>

      {/* Mensajes de error */}
      {error && (
        <div className="alert alert-error">
          <p>{error}</p>
          <button onClick={() => cargarPedidos(true)}>Reintentar</button>
        </div>
      )}

      {/* Loading */}
      {loading && pedidos.length === 0 && (
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Cargando pedidos...</p>
        </div>
      )}

      {/* Lista de pedidos */}
      <div className="pedidos-container">
        {!loading && pedidosFiltrados().length === 0 && (
          <div className="empty-state">
            <h3>No hay pedidos en estado "{vistaActiva}"</h3>
            <p>Los nuevos pedidos aparecerán automáticamente aquí</p>
          </div>
        )}

        <div className="pedidos-grid">
          {pedidosFiltrados().map((pedido) => (
            <PedidoCard
              key={pedido._id}
              pedido={pedido}
              onIniciar={iniciarPreparacion}
              onFinalizar={finalizarPedido}
              actualizando={pedidoActualizando === pedido._id}
              soloLectura={soloLectura}
            />
          ))}
        </div>
      </div>

      {/* Indicador de actualización automática */}
      <div className="footer-info">
        <span className="conexion-status" role={errorEstadisticas ? 'alert' : undefined}>
          {errorEstadisticas
            ? `No se pudieron actualizar los conteos; se reintentará automáticamente. ${errorEstadisticas}`
            : 'Actualización automática activa'}
        </span>
        <span className="ultimo-update">
          Última actualización: {ultimaActualizacion?.toLocaleTimeString() || 'Pendiente'}
        </span>
      </div>
    </div>
  );
};

export default CocinaView;
