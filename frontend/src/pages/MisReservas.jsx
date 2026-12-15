import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { FaCalendarAlt, FaClock, FaUsers, FaTable, FaCheckCircle, FaTimesCircle, FaExclamationCircle, FaTrash, FaArrowLeft } from 'react-icons/fa';
import './MisReservas.css';

const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';
const ACCESS_TOKEN_KEY = 'misReservasAccessToken';

const MisReservas = () => {
  const navigate = useNavigate();
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [email, setEmail] = useState('');
  const [mostrarFormulario, setMostrarFormulario] = useState(true);
  const [estadisticas, setEstadisticas] = useState(null);
  const [accessToken, setAccessToken] = useState('');
  const [mensajeAcceso, setMensajeAcceso] = useState('');

  const fetchReservas = useCallback(async token => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/reservas/cliente`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (response.data.success) {
        setReservas(response.data.reservas);
        setEstadisticas(response.data.estadisticas);
        setEmail(response.data.email);
        setAccessToken(token);
        sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
        setMostrarFormulario(false);
        setError(null);
      }
    } catch (err) {
      console.error('Error al obtener reservas:', err);
      if (err.response?.status === 401 || err.response?.status === 403) {
        sessionStorage.removeItem(ACCESS_TOKEN_KEY);
        setAccessToken('');
        setMostrarFormulario(true);
        setError(err.response.data?.mensaje || 'El acceso venció. Solicitá un nuevo enlace.');
      } else {
        setError('No se pudieron cargar las reservas');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tokenDelEnlace = new URLSearchParams(window.location.hash.slice(1)).get('accessToken');
    if (tokenDelEnlace) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      axios.post(`${API_URL}/reservas/cliente/sesion`, { token: tokenDelEnlace })
        .then(response => fetchReservas(response.data.accessToken))
        .catch(err => {
          console.error('Error al validar el enlace de reservas:', err);
          setError('El enlace de acceso venció o no es válido. Solicitá uno nuevo.');
          setLoading(false);
        });
      return;
    }

    const tokenGuardado = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (tokenGuardado) {
      fetchReservas(tokenGuardado);
    } else {
      setLoading(false);
    }
  }, [fetchReservas]);

  const handleSubmitEmail = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;

    setLoading(true);
    setError(null);
    setMensajeAcceso('');
    try {
      const response = await axios.post(`${API_URL}/reservas/cliente/acceso`, { email: email.trim() });
      setMensajeAcceso(response.data.mensaje);
    } catch (err) {
      console.error('Error al solicitar acceso a reservas:', err);
      setError(err.response?.data?.mensaje || 'No se pudo enviar el enlace. Intentá nuevamente más tarde.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelarReserva = async (id) => {
    if (!window.confirm('¿Estás seguro de que deseas cancelar esta reserva?')) {
      return;
    }

    try {
      await axios.delete(`${API_URL}/reservas/cliente/${id}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      await fetchReservas(accessToken);
      alert('Reserva cancelada correctamente');
    } catch (err) {
      console.error('Error al cancelar reserva:', err);
      if (err.response?.status === 401 || err.response?.status === 403) {
        sessionStorage.removeItem(ACCESS_TOKEN_KEY);
        setAccessToken('');
        setMostrarFormulario(true);
        setError('El acceso venció. Solicitá un nuevo enlace para gestionar tus reservas.');
      } else {
        alert('Error al cancelar la reserva');
      }
    }
  };

  const cambiarEmail = () => {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    setEmail('');
    setReservas([]);
    setEstadisticas(null);
    setAccessToken('');
    setMensajeAcceso('');
    setError(null);
    setMostrarFormulario(true);
  };

  const formatearFecha = (fecha) => {
    return new Date(typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? `${fecha}T12:00:00` : fecha).toLocaleDateString('es-AR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  const getEstadoConfig = (estado) => {
    const configs = {
      'Pendiente': {
        icon: <FaExclamationCircle />,
        color: 'warning',
        texto: 'Pendiente de confirmación'
      },
      'Confirmada': {
        icon: <FaCheckCircle />,
        color: 'success',
        texto: 'Confirmada'
      },
      'Cancelada': {
        icon: <FaTimesCircle />,
        color: 'danger',
        texto: 'Cancelada'
      },
      'Completada': {
        icon: <FaCheckCircle />,
        color: 'info',
        texto: 'Completada'
      }
    };
    return configs[estado] || configs['Pendiente'];
  };

  const esFutura = (fecha, hora) => {
    const ahora = new Date();
    const fechaReserva = new Date(`${fecha.slice(0, 10)}T${hora}:00-03:00`);
    return fechaReserva > ahora;
  };

  // Separar reservas
  const reservasFuturas = reservas.filter(r => 
    esFutura(r.fecha, r.hora) && (r.estado === 'Pendiente' || r.estado === 'Confirmada')
  );
  const reservasPasadas = reservas.filter(r => 
    !esFutura(r.fecha, r.hora) || r.estado === 'Cancelada' || r.estado === 'Completada'
  );

  if (mostrarFormulario) {
    return (
      <div className="mis-reservas-page">
        <div className="mis-reservas-container">
          <button className="btn-volver" onClick={() => navigate('/')}>
            <FaArrowLeft /> Volver al Inicio
          </button>

          <header className="mis-reservas-header">
            <h1>Mis Reservas</h1>
            <p>Consulta tus reservas ingresando tu email</p>
          </header>

          <div className="email-form-container">
            <form onSubmit={handleSubmitEmail} className="email-form">
              <div className="form-grupo">
                <label htmlFor="reservas-email">Email</label>
                <input
                  id="reservas-email"
                  type="email"
                  placeholder="tucorreo@ejemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn-consultar">
                {loading ? 'Enviando enlace...' : 'Enviar enlace de acceso'}
              </button>
            </form>
            <div className="info-privacidad">
              {error && <p className="error-message" role="alert">{error}</p>}
              {mensajeAcceso && <p role="status">{mensajeAcceso}</p>}
              <p>🔒 Te enviaremos un enlace al email para verificar que te pertenece antes de mostrar tus reservas.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mis-reservas-page">
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Cargando reservas...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mis-reservas-page">
      <div className="mis-reservas-container">
        <button className="btn-volver" onClick={() => navigate('/')}>
          <FaArrowLeft /> Volver al Inicio
        </button>

        <header className="mis-reservas-header">
          <h1>Mis Reservas</h1>
          <p>Email: <strong>{email}</strong></p>
          <button className="btn-cambiar-email" onClick={cambiarEmail}>
            Cambiar Email
          </button>
        </header>

        {estadisticas && (
          <div className="estadisticas-container">
            <div className="stat-card">
              <span className="stat-numero">{reservas.length}</span>
              <span className="stat-label">Total de Reservas</span>
            </div>
            <div className="stat-card warning">
              <span className="stat-numero">{estadisticas.pendientes}</span>
              <span className="stat-label">Pendientes</span>
            </div>
            <div className="stat-card success">
              <span className="stat-numero">{estadisticas.confirmadas}</span>
              <span className="stat-label">Confirmadas</span>
            </div>
            <div className="stat-card info">
              <span className="stat-numero">{estadisticas.completadas}</span>
              <span className="stat-label">Completadas</span>
            </div>
          </div>
        )}

        {error && <div className="error-message" role="alert">{error}</div>}

        {reservas.length === 0 ? (
          <div className="no-reservas">
            <p>No tienes reservas registradas con este email.</p>
            <button className="btn-nueva-reserva" onClick={() => navigate('/reservas')}>
              Hacer una Reserva
            </button>
          </div>
        ) : (
          <>
            {/* Reservas Futuras */}
            {reservasFuturas.length > 0 && (
              <section className="seccion-reservas">
                <h2>Próximas Reservas</h2>
                <div className="reservas-grid">
                  {reservasFuturas.map(reserva => {
                    const estadoConfig = getEstadoConfig(reserva.estado);
                    return (
                      <div key={reserva._id} className={`reserva-card ${estadoConfig.color}`}>
                        <div className="reserva-header">
                          <div className={`estado-badge ${estadoConfig.color}`}>
                            {estadoConfig.icon}
                            <span>{estadoConfig.texto}</span>
                          </div>
                          {(reserva.estado === 'Pendiente' || reserva.estado === 'Confirmada') && (
                            <button
                              className="btn-cancelar-mini"
                              onClick={() => handleCancelarReserva(reserva._id)}
                              title="Cancelar reserva"
                            >
                              <FaTrash />
                            </button>
                          )}
                        </div>

                        <div className="reserva-body">
                          <div className="reserva-info-item">
                            <FaCalendarAlt className="icon" />
                            <div>
                              <span className="label">Fecha</span>
                              <span className="value">{formatearFecha(reserva.fecha)}</span>
                            </div>
                          </div>

                          <div className="reserva-info-item">
                            <FaClock className="icon" />
                            <div>
                              <span className="label">Hora</span>
                              <span className="value">{reserva.hora}</span>
                            </div>
                          </div>

                          <div className="reserva-info-item">
                            <FaUsers className="icon" />
                            <div>
                              <span className="label">Comensales</span>
                              <span className="value">{reserva.comensales} personas</span>
                            </div>
                          </div>

                          {reserva.mesa && (
                            <div className="reserva-info-item">
                              <FaTable className="icon" />
                              <div>
                                <span className="label">Mesa</span>
                                <span className="value">Mesa {reserva.mesa.numero}</span>
                              </div>
                            </div>
                          )}

                          {reserva.comentarios && (
                            <div className="reserva-comentarios">
                              <strong>Comentarios:</strong>
                              <p>{reserva.comentarios}</p>
                            </div>
                          )}
                        </div>

                        {reserva.estado === 'Pendiente' && (
                          <div className="reserva-alerta">
                            ⚠️ Revisa tu email para confirmar esta reserva
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Reservas Pasadas */}
            {reservasPasadas.length > 0 && (
              <section className="seccion-reservas">
                <h2>Historial</h2>
                <div className="reservas-grid">
                  {reservasPasadas.map(reserva => {
                    const estadoConfig = getEstadoConfig(reserva.estado);
                    return (
                      <div key={reserva._id} className={`reserva-card ${estadoConfig.color} pasada`}>
                        <div className="reserva-header">
                          <div className={`estado-badge ${estadoConfig.color}`}>
                            {estadoConfig.icon}
                            <span>{estadoConfig.texto}</span>
                          </div>
                        </div>

                        <div className="reserva-body">
                          <div className="reserva-info-item">
                            <FaCalendarAlt className="icon" />
                            <div>
                              <span className="label">Fecha</span>
                              <span className="value">{formatearFecha(reserva.fecha)}</span>
                            </div>
                          </div>

                          <div className="reserva-info-item">
                            <FaClock className="icon" />
                            <div>
                              <span className="label">Hora</span>
                              <span className="value">{reserva.hora}</span>
                            </div>
                          </div>

                          <div className="reserva-info-item">
                            <FaUsers className="icon" />
                            <div>
                              <span className="label">Comensales</span>
                              <span className="value">{reserva.comensales} personas</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MisReservas;
