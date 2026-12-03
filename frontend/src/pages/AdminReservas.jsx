import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { FaSearch, FaEdit, FaCheckCircle, FaTimes, FaTimesCircle, FaClock, FaCalendarAlt, FaUsers, FaTable, FaWhatsapp } from 'react-icons/fa';
import { Button, Divider, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { crearEnlaceConfirmacionWhatsApp } from '../utils/whatsapp';
import './AdminReservas.css';

const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';
const MAX_COMENSALES = 15;
const MAX_FECHA = '9999-12-31';

const AdminReservas = () => {
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cargaInicial, setCargaInicial] = useState(true);
  const [error, setError] = useState(null);
  
  // Filtros
  const [filtroEstado, setFiltroEstado] = useState('');
  const [fechaFiltroTexto, setFechaFiltroTexto] = useState('');
  const [filtroFechaParcial, setFiltroFechaParcial] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const solicitudReservas = useRef(0);
  const [accionesAnchorEl, setAccionesAnchorEl] = useState(null);
  const [reservaAcciones, setReservaAcciones] = useState(null);
  
  // Paginación
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  
  // Modal de edición
  const [showEditModal, setShowEditModal] = useState(false);
  const [reservaEditar, setReservaEditar] = useState(null);
  const [mesas, setMesas] = useState([]);
  const [mesasDisponibles, setMesasDisponibles] = useState([]);
  const [reservaOriginal, setReservaOriginal] = useState(null);
  const [cargandoDisponibilidad, setCargandoDisponibilidad] = useState(false);
  const [errorDisponibilidad, setErrorDisponibilidad] = useState('');
  const [consultaDisponibilidad, setConsultaDisponibilidad] = useState('');
  const fechaEdicion = reservaEditar?.fecha || '';
  const horaEdicion = reservaEditar?.hora || '';
  const claveDisponibilidad = `${fechaEdicion}/${horaEdicion}`;
  const disponibilidadLista = consultaDisponibilidad === claveDisponibilidad &&
    !cargandoDisponibilidad && !errorDisponibilidad;

  const mesaDisponible = (mesa) => {
    const conservaAsignacion = reservaOriginal &&
      ['Pendiente', 'Confirmada'].includes(reservaOriginal.estado) &&
      fechaEdicion === reservaOriginal.fecha &&
      horaEdicion === reservaOriginal.hora &&
      Number(mesa.numero) === Number(reservaOriginal.numeroMesa);
    return disponibilidadLista && (
      conservaAsignacion || mesasDisponibles.some(m => Number(m.numero) === Number(mesa.numero))
    );
  };
  const mesaSeleccionadaValida = !reservaEditar?.numeroMesa || mesas.some(mesa =>
    Number(mesa.numero) === Number(reservaEditar.numeroMesa) &&
    mesaDisponible(mesa) && Number(mesa.capacidad) >= Number(reservaEditar.comensales)
  );

  const cerrarMenuAcciones = () => {
    setAccionesAnchorEl(null);
    setReservaAcciones(null);
  };

  const ejecutarAccionReserva = (accion) => {
    const reserva = reservaAcciones;
    cerrarMenuAcciones();
    if (reserva) accion(reserva);
  };

  const limitarFechaA4Digitos = (value) => {
    if (!value) return value;

    const [anio, mes, dia] = value.split('-');
    if (!anio) return value;

    return [anio.slice(0, 4), mes, dia].filter(Boolean).join('-');
  };

  // Obtener reservas del backend
  const fetchReservas = useCallback(async () => {
    const solicitudActual = ++solicitudReservas.current;
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20'
      });
      
      if (filtroEstado) params.append('estado', filtroEstado);
      if (filtroFechaParcial) params.append('fechaParcial', filtroFechaParcial);
      if (busqueda.trim()) params.append('cliente', busqueda.trim());

      const response = await axios.get(`${API_URL}/reservas?${params}`);
      
      if (solicitudActual !== solicitudReservas.current) return;
      if (response.data.success) {
        setReservas(response.data.reservas);
        setTotal(response.data.total);
        setTotalPages(response.data.totalPages);
      }
      setError(null);
      setCargaInicial(false);
      setLoading(false);
    } catch (err) {
      if (solicitudActual !== solicitudReservas.current) return;
      console.error('Error al obtener reservas:', err);
      setError('Error al cargar las reservas');
      setCargaInicial(false);
      setLoading(false);
    }
  }, [page, filtroEstado, filtroFechaParcial, busqueda]);

  useEffect(() => {
    fetchReservas();
  }, [fetchReservas]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setFiltroFechaParcial(fechaFiltroTexto.replace(/\D/g, '').slice(0, 8));
      setPage(1);
    }, 300);

    return () => clearTimeout(timeout);
  }, [fechaFiltroTexto]);

  // Obtener todas las mesas
  const fetchMesas = useCallback(async () => {
    try {
      // Obtener token de autenticación
      const token = localStorage.getItem('token');
      
      const response = await axios.get(`${API_URL}/mesas`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.data) {
        const mesasData = Array.isArray(response.data) ? response.data : response.data.mesas || [];
        console.log('Mesas cargadas:', mesasData);
        setMesas(mesasData);
      }
    } catch (err) {
      console.error('Error al obtener mesas:', err);
      console.error('Detalles:', err.response?.data);
    }
  }, []);

  useEffect(() => {
    fetchMesas();
  }, [fetchMesas]);

  // Actualizar al abrir el modal y al cambiar fecha u hora.
  useEffect(() => {
    if (!showEditModal || !fechaEdicion || !horaEdicion) return;
    let vigente = true;
    const controller = new AbortController();
    setCargandoDisponibilidad(true);
    setErrorDisponibilidad('');
    setMesasDisponibles([]);
    const consultar = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get(
          `${API_URL}/reservas/disponibilidad/${fechaEdicion}/${horaEdicion}`,
          { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }
        );
        if (!vigente) return;
        setMesasDisponibles(response.data.mesasDisponibles || []);
        setConsultaDisponibilidad(`${fechaEdicion}/${horaEdicion}`);
      } catch (err) {
        if (!vigente) return;
        setErrorDisponibilidad(err.response?.data?.mensaje || 'No se pudo consultar la disponibilidad. Cerrá y volvé a abrir la edición para reintentar.');
      } finally {
        if (vigente) setCargandoDisponibilidad(false);
      }
    };
    consultar();
    return () => {
      vigente = false;
      controller.abort();
    };
  }, [showEditModal, fechaEdicion, horaEdicion]);

  // Filtrar por búsqueda en cliente
  const reservasFiltradas = reservas.filter((reserva) => {
    const termino = busqueda.trim().toLocaleLowerCase();
    return !termino || [reserva.cliente, reserva.email, reserva.telefono].some((value) =>
      String(value || '').toLocaleLowerCase().includes(termino)
    );
  });

  const handleCancelarReserva = async (id) => {
    const result = await Swal.fire({
      title: '¿Cancelar reserva?',
      text: 'La reserva cambiará al estado cancelada y no podrá modificarse.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, cancelar reserva',
      cancelButtonText: 'Volver'
    });

    if (!result.isConfirmed) return;

    try {
      await axios.delete(`${API_URL}/reservas/${id}`);
      fetchReservas();
      
      await Swal.fire({
        icon: 'success',
        title: 'Reserva cancelada',
        text: 'La reserva fue cancelada correctamente',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Error al cancelar reserva:', err);
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'No se pudo cancelar la reserva',
        confirmButtonColor: '#3085d6'
      });
    }
  };

  // Manejar edición
  const handleEditar = (reserva) => {
    const fechaFormateada = new Date(reserva.fecha).toISOString().split('T')[0];
    setReservaEditar({
      ...reserva,
      fecha: fechaFormateada,
      numeroMesa: reserva.numeroMesa || ''
    });
    setReservaOriginal({ ...reserva, fecha: fechaFormateada });
    setMesasDisponibles([]);
    setConsultaDisponibilidad('');
    setErrorDisponibilidad('');
    setShowEditModal(true);
  };

  // Guardar cambios de edición
  const handleGuardarEdicion = async (e) => {
    e.preventDefault();
    if (!disponibilidadLista || !mesaSeleccionadaValida) return;

    try {
      const token = localStorage.getItem('token');
      
      // Preparar datos para enviar
      const datosActualizados = {
        ...reservaEditar,
        numeroMesa: reservaEditar.numeroMesa ? parseInt(reservaEditar.numeroMesa) : null
      };
      
      console.log('[ADMIN RESERVAS] Enviando actualización:', datosActualizados);
      
      const response = await axios.put(
        `${API_URL}/reservas/${reservaEditar._id}`, 
        datosActualizados,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );
      
      console.log('[ADMIN RESERVAS] Respuesta:', response.data);
      
      setShowEditModal(false);
      fetchReservas();
      
      // Mostrar mensaje de éxito con SweetAlert
      if (response.data.reserva && response.data.reserva.numeroMesa) {
        await Swal.fire({
          icon: 'success',
          title: '¡Reserva actualizada!',
          html: `
            <div style="text-align: left;">
              <p><strong>Mesa asignada:</strong> Mesa ${response.data.reserva.numeroMesa}</p>
              <p>${response.data.reserva.estado === 'Confirmada'
                ? 'Si necesitás actualizar al cliente, usá “Reenviar confirmación por WhatsApp”.'
                : 'Cuando confirmes la reserva, podrás preparar y enviar los detalles por WhatsApp.'}</p>
            </div>
          `,
          confirmButtonColor: '#667eea',
          timer: 3000
        });
      } else {
        await Swal.fire({
          icon: 'success',
          title: '¡Reserva actualizada!',
          text: response.data.mensaje || 'Los cambios se guardaron correctamente',
          confirmButtonColor: '#667eea',
          timer: 2000,
          showConfirmButton: false
        });
      }
    } catch (err) {
      console.error('[ADMIN RESERVAS] Error al actualizar reserva:', err);
      console.error('[ADMIN RESERVAS] Detalles:', err.response?.data);
      
      await Swal.fire({
        icon: 'error',
        title: 'Error al actualizar',
        text: err.response?.data?.mensaje || 'No se pudo actualizar la reserva. Por favor, intenta nuevamente.',
        confirmButtonColor: '#3085d6'
      });
    }
  };

  const formatearFecha = (fecha) => {
    return new Date(typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? `${fecha}T12:00:00` : fecha).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  const mostrarEnlaceWhatsApp = (url) => Swal.fire({
    icon: 'info',
    title: 'Confirmación lista',
    html: '<p>La reserva está confirmada. Abrí WhatsApp y presioná <strong>Enviar</strong> para mandar el mensaje.</p>',
    footer: `<a href="${url}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>`,
    confirmButtonText: 'Cerrar',
    confirmButtonColor: '#667eea'
  });

  const handleReenviarWhatsApp = async (reserva) => {
    try {
      const url = crearEnlaceConfirmacionWhatsApp(reserva, formatearFecha);
      const ventanaWhatsApp = window.open(url, '_blank');

      if (ventanaWhatsApp) {
        ventanaWhatsApp.opener = null;
      } else {
        await mostrarEnlaceWhatsApp(url);
      }
    } catch (err) {
      await Swal.fire({
        icon: 'error',
        title: 'No se pudo preparar WhatsApp',
        text: err.message,
        confirmButtonColor: '#667eea'
      });
    }
  };

  // Cambiar estado de reserva
  const handleCambiarEstado = async (id, nuevoEstado) => {
    // Confirmar cambio de estado
    const confirmResult = await Swal.fire({
      title: `¿Cambiar estado a ${nuevoEstado}?`,
      text: nuevoEstado === 'Confirmada'
        ? 'Primero se guardará la confirmación en MySQL. Después se abrirá WhatsApp con el mensaje preparado; deberás presionar Enviar.'
        : 'El estado de la reserva se actualizará en el sistema.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#667eea',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, cambiar',
      cancelButtonText: 'Cancelar'
    });

    if (!confirmResult.isConfirmed) return;

    let ventanaWhatsApp = null;
    let reservaConfirmada = null;
    try {
      if (nuevoEstado === 'Confirmada') {
        ventanaWhatsApp = window.open('about:blank', '_blank');
        const response = await axios.patch(`${API_URL}/reservas/${id}/confirmar`);
        if (!response.data?.success) {
          throw new Error(response.data?.mensaje || 'El servidor no confirmó la reserva.');
        }
        reservaConfirmada = response.data.reserva;
      } else if (nuevoEstado === 'Completada') {
        await axios.patch(`${API_URL}/reservas/${id}/completar`);
      } else {
        await axios.put(`${API_URL}/reservas/${id}`, { estado: nuevoEstado });
      }
      
      fetchReservas();
      
      if (nuevoEstado === 'Confirmada') {
        let url;

        try {
          if (!reservaConfirmada) {
            throw new Error('No se recibieron los datos de la reserva confirmada para preparar el mensaje.');
          }
          url = crearEnlaceConfirmacionWhatsApp(reservaConfirmada, formatearFecha);
        } catch (error) {
          if (ventanaWhatsApp && !ventanaWhatsApp.closed) ventanaWhatsApp.close();
          await Swal.fire({
            icon: 'warning',
            title: 'Reserva confirmada; revisá el teléfono',
            text: `La reserva quedó confirmada en MySQL, pero no se pudo preparar el mensaje de WhatsApp. ${error.message}`,
            confirmButtonColor: '#667eea'
          });
          return;
        }

        if (ventanaWhatsApp && !ventanaWhatsApp.closed) {
          try {
            ventanaWhatsApp.opener = null;
            ventanaWhatsApp.location.replace(url);
          } catch (error) {
            console.warn('[ADMIN RESERVAS] No se pudo abrir WhatsApp automáticamente:', error);
            if (!ventanaWhatsApp.closed) ventanaWhatsApp.close();
            await mostrarEnlaceWhatsApp(url);
            return;
          }
        } else {
          await mostrarEnlaceWhatsApp(url);
          return;
        }

        await Swal.fire({
          icon: 'success',
          title: '¡Reserva confirmada!',
          text: 'WhatsApp se abrió con el mensaje preparado. Revisalo y presioná Enviar.',
          confirmButtonColor: '#667eea'
        });
        return;
      }

      // Mostrar alerta de éxito
      await Swal.fire({
        icon: 'success',
        title: `¡Estado actualizado!`,
        html: `
          <div style="text-align: center;">
            <p>La reserva fue marcada como <strong>${nuevoEstado}</strong></p>
            ${nuevoEstado === 'Completada' ? '<p>✅ La reserva fue completada exitosamente</p>' : ''}
          </div>
        `,
        confirmButtonColor: '#667eea',
        timer: 3000,
        showConfirmButton: false
      });
    } catch (err) {
      if (ventanaWhatsApp && !ventanaWhatsApp.closed) ventanaWhatsApp.close();
      console.error('Error al cambiar estado:', err);
      
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: err.response?.data?.mensaje || err.message || 'No se pudo cambiar el estado de la reserva',
        confirmButtonColor: '#3085d6'
      });
    }
  };

  // Badge de estado
  const getEstadoBadge = (estado) => {
    const badges = {
      'Pendiente': { icon: <FaClock />, color: 'warning' },
      'Confirmada': { icon: <FaCheckCircle />, color: 'success' },
      'Cancelada': { icon: <FaTimesCircle />, color: 'danger' },
      'Completada': { icon: <FaCheckCircle />, color: 'info' }
    };
    
    const badge = badges[estado] || { icon: <FaClock />, color: 'secondary' };
    
    return (
      <span className={`estado-badge ${badge.color}`}>
        {badge.icon} {estado}
      </span>
    );
  };

  if (loading && cargaInicial) {
    return (
      <div className="admin-reservas-page">
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Cargando reservas...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-reservas-page">
      <div className="admin-reservas-container">
        <header className="admin-reservas-header">
          <h1>Gestión de Reservas</h1>
          <p>Panel de administración - {total} reservas totales</p>
        </header>

        {/* Filtros y búsqueda */}
        <div className="filtros-container">
          <div className="filtro-grupo">
            <label>
              <FaSearch /> Buscar Cliente
            </label>
            <input
              type="text"
              placeholder="Nombre, email o teléfono..."
              value={busqueda}
              onChange={(e) => { setBusqueda(e.target.value); setPage(1); }}
              className="input-busqueda"
            />
          </div>

          <div className="filtro-grupo">
            <label>
              <FaCalendarAlt /> Filtrar por Estado
            </label>
            <select
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value);
                setPage(1);
              }}
              className="select-filtro"
            >
              <option value="">Todos los estados</option>
              <option value="Pendiente">Pendiente</option>
              <option value="Confirmada">Confirmada</option>
              <option value="Cancelada">Cancelado</option>
              <option value="Completada">Completado</option>
            </select>
          </div>

          <div className="filtro-grupo">
            <label>
              <FaCalendarAlt /> Filtrar por Fecha
            </label>
            <div className="filtro-fecha-control">
              <input
                type="text"
                value={fechaFiltroTexto}
                onChange={(e) => setFechaFiltroTexto(e.target.value)}
                maxLength={10}
                placeholder="DD/MM/AAAA"
                aria-label="Fecha para filtrar reservas (día, mes y año)"
                className="input-fecha"
              />
            </div>
            <span className="ayuda-filtro-fecha">Los resultados se actualizan mientras escribís.</span>
          </div>

          <button
            className="btn-limpiar-filtros"
            onClick={() => {
              setFiltroEstado('');
              setFiltroFechaParcial('');
              setFechaFiltroTexto('');
              setBusqueda('');
              setPage(1);
            }}
          >
            Limpiar Filtros
          </button>
        </div>

        {/* Tabla de reservas */}
        <div className="tabla-container">
          {loading ? (
            <div className="no-reservas">Buscando reservas...</div>
          ) : error ? (
            <div className="error-message">{error}</div>
          ) : reservasFiltradas.length === 0 ? (
            <div className="no-reservas">
              <p>No se encontraron reservas</p>
            </div>
          ) : (
            <table className="tabla-reservas">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Contacto</th>
                  <th>Fecha</th>
                  <th>Hora</th>
                  <th><FaUsers /> Comensales</th>
                  <th><FaTable /> Mesa</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reservasFiltradas.map((reserva) => (
                  <tr key={reserva._id}>
                    <td className="td-cliente" data-label="Cliente">{reserva.cliente}</td>
                    <td className="td-contacto" data-label="Contacto">
                      <div>{reserva.email}</div>
                      <div className="telefono">{reserva.telefono}</div>
                    </td>
                    <td data-label="Fecha">{formatearFecha(reserva.fecha)}</td>
                    <td className="td-hora" data-label="Hora">{reserva.hora}</td>
                    <td className="td-center" data-label="Comensales">{reserva.comensales}</td>
                    <td className="td-center" data-label="Mesa">
                      {reserva.mesa ? `Mesa ${reserva.mesa.numero}` : 'Sin asignar'}
                    </td>
                    <td data-label="Estado">{getEstadoBadge(reserva.estado)}</td>
                    <td className="td-acciones" data-label="Acciones">
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<MoreVertIcon />}
                        aria-haspopup="menu"
                        aria-label={`Acciones de la reserva de ${reserva.cliente}`}
                        title="Acciones de la reserva"
                        onClick={(event) => {
                          setAccionesAnchorEl(event.currentTarget);
                          setReservaAcciones(reserva);
                        }}
                        sx={{
                          minWidth: 0,
                          px: { xs: 0.5, sm: 1 },
                          borderColor: 'rgba(100, 47, 58, 0.35)',
                          color: 'var(--panel-wine, #4f222b)',
                          textTransform: 'none',
                          '& .MuiButton-startIcon': {
                            mr: { xs: 0, sm: 0.75 }
                          },
                          '&:hover': {
                            borderColor: 'var(--panel-wine, #4f222b)',
                            color: '#f5efe6',
                            backgroundColor: 'var(--panel-wine, #4f222b)'
                          }
                        }}
                      >
                        <span className="acciones-boton-texto">Acciones</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Paginación */}
        {totalPages > 1 && (
          <div className="paginacion">
            <button
              className="btn-paginacion"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              Anterior
            </button>
            <span className="pagina-info">
              Página {page} de {totalPages}
            </span>
            <button
              className="btn-paginacion"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
            >
              Siguiente
            </button>
          </div>
        )}
      </div>

      {/* Modal de edición */}
      {showEditModal && reservaEditar && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>Editar Reserva</h2>
            <form onSubmit={handleGuardarEdicion}>
              <div className="form-grupo">
                <label>Cliente</label>
                <input
                  type="text"
                  value={reservaEditar.cliente}
                  onChange={(e) => setReservaEditar({...reservaEditar, cliente: e.target.value})}
                  required
                />
              </div>

              <div className="form-grupo">
                <label>Email</label>
                <input
                  type="email"
                  value={reservaEditar.email}
                  onChange={(e) => setReservaEditar({...reservaEditar, email: e.target.value})}
                  required
                />
              </div>

              <div className="form-grupo">
                <label>Teléfono</label>
                <input
                  type="tel"
                  value={reservaEditar.telefono}
                  onChange={(e) => setReservaEditar({...reservaEditar, telefono: e.target.value})}
                  required
                />
              </div>

              <div className="form-grupo">
                <label>Fecha</label>
                <input
                  type="date"
                  value={reservaEditar.fecha}
                  onChange={(e) => setReservaEditar({...reservaEditar, fecha: limitarFechaA4Digitos(e.target.value)})}
                  max={MAX_FECHA}
                  required
                />
              </div>

              <div className="form-grupo">
                <label>Hora</label>
                <input
                  type="time"
                  value={reservaEditar.hora}
                  onChange={(e) => setReservaEditar({...reservaEditar, hora: e.target.value})}
                  required
                />
              </div>

              <div className="form-grupo">
                <label>Comensales</label>
                <input
                  type="number"
                  min="1"
                  max={MAX_COMENSALES}
                  value={reservaEditar.comensales}
                  onChange={(e) => setReservaEditar({...reservaEditar, comensales: parseInt(e.target.value)})}
                  required
                />
              </div>

              <div className="form-grupo">
                <label>Mesa Asignada</label>
                <select
                  value={reservaEditar.numeroMesa || ''}
                  disabled={!disponibilidadLista}
                  onChange={(e) => setReservaEditar({...reservaEditar, numeroMesa: e.target.value})}
                >
                  <option value="">Sin asignar</option>
                  {mesas.length > 0 ? (
                    mesas.map(mesa => {
                      const estaDisponible = mesaDisponible(mesa);
                      const capacidadSuficiente = Number(mesa.capacidad) >= Number(reservaEditar.comensales);

                      return (
                        <option 
                          key={mesa._id || mesa.numero} 
                          value={mesa.numero}
                          disabled={!estaDisponible || !capacidadSuficiente}
                        >
                          Mesa {mesa.numero} - Cap: {mesa.capacidad} personas
                          {mesa.ubicacion ? ` - ${mesa.ubicacion}` : ''}
                          {!capacidadSuficiente ? ' (Capacidad insuficiente)' : disponibilidadLista && !estaDisponible ? ' (Ocupada)' : ''}
                        </option>
                      );
                    })
                  ) : (
                    <option value="" disabled>No hay mesas disponibles</option>
                  )}
                </select>
                <small style={{color: '#b0b0b0', fontSize: '0.85rem', marginTop: '5px', display: 'block'}}>
                  {errorDisponibilidad || (!disponibilidadLista ? (
                    'Consultando disponibilidad…'
                  ) : mesas.length === 0 ? (
                    'No se pudieron cargar las mesas.'
                  ) : !mesaSeleccionadaValida ? (
                    'La mesa seleccionada no está disponible o no tiene capacidad suficiente. Elegí otra mesa.'
                  ) : reservaEditar.numeroMesa ? (
                    `Mesa ${reservaEditar.numeroMesa} seleccionada`
                  ) : (
                    'Selecciona una mesa para asignar al cliente'
                  ))}
                </small>
              </div>

              <div className="form-grupo">
                <label>Comentarios</label>
                <textarea
                  value={reservaEditar.comentarios || ''}
                  onChange={(e) => setReservaEditar({...reservaEditar, comentarios: e.target.value})}
                  rows="3"
                />
              </div>

              <div className="modal-acciones">
                <button type="submit" className="btn-guardar" disabled={!disponibilidadLista || !mesaSeleccionadaValida}>
                  Guardar Cambios
                </button>
                <button
                  type="button"
                  className="btn-cancelar"
                  onClick={() => setShowEditModal(false)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Menu
        anchorEl={accionesAnchorEl}
        open={Boolean(accionesAnchorEl)}
        onClose={cerrarMenuAcciones}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        PaperProps={{
          sx: {
            border: '1px solid rgba(100, 47, 58, 0.18)',
            backgroundColor: 'var(--panel-cream, #f3e7cd)',
            color: 'var(--panel-dark, #3b2428)'
          }
        }}
      >
        {reservaAcciones?.estado === 'Pendiente' && (
          <MenuItem onClick={() => ejecutarAccionReserva((reserva) => handleCambiarEstado(reserva._id, 'Confirmada'))}>
            <ListItemIcon sx={{ color: 'var(--panel-wine, #4f222b)' }}>
              <FaCheckCircle />
            </ListItemIcon>
            <ListItemText>Confirmar reserva</ListItemText>
          </MenuItem>
        )}
        {reservaAcciones?.estado === 'Confirmada' && (
          <>
            <MenuItem onClick={() => ejecutarAccionReserva(handleReenviarWhatsApp)}>
              <ListItemIcon sx={{ color: 'var(--panel-wine, #4f222b)' }}>
                <FaWhatsapp />
              </ListItemIcon>
              <ListItemText>Reenviar confirmación por WhatsApp</ListItemText>
            </MenuItem>
            <MenuItem onClick={() => ejecutarAccionReserva((reserva) => handleCambiarEstado(reserva._id, 'Completada'))}>
              <ListItemIcon sx={{ color: 'var(--panel-wine, #4f222b)' }}>
                <FaCheckCircle />
              </ListItemIcon>
              <ListItemText>Marcar como completada</ListItemText>
            </MenuItem>
          </>
        )}
        {['Pendiente', 'Confirmada'].includes(reservaAcciones?.estado) && (
          <Divider sx={{ borderColor: 'rgba(100, 47, 58, 0.18)' }} />
        )}
        <MenuItem onClick={() => ejecutarAccionReserva(handleEditar)}>
          <ListItemIcon sx={{ color: 'var(--panel-wine, #4f222b)' }}>
            <FaEdit />
          </ListItemIcon>
          <ListItemText>Editar reserva</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => ejecutarAccionReserva((reserva) => handleCancelarReserva(reserva._id))}>
          <ListItemIcon sx={{ color: 'var(--panel-wine, #4f222b)' }}>
            <FaTimes />
          </ListItemIcon>
          <ListItemText>Cancelar reserva</ListItemText>
        </MenuItem>
      </Menu>
    </div>
  );
};

export default AdminReservas;
