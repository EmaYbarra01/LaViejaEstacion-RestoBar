import EntregaPedido from '../components/EntregaPedido';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import useSocket from '../hooks/useSocket';
import SocketNotification from '../components/SocketNotification';
import CierreCajaModal from '../components/caja/CierreCajaModal';
import { formatCurrency } from '../utils/currencyFormatter';
import { formatClockDateTime } from '../utils/clockFormat';
import useUserStore from '../store/useUserStore';
import './Caja.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

/**
 * Módulo de Caja
 * Implementa HU7 y HU8: Gestión de cobros de pedidos terminados
 */
const Caja = () => {
  const navigate = useNavigate();
  const { user } = useUserStore();
  const { on, off } = useSocket('caja', user?.role || 'Cajero', 'caja');
  const refreshTimer = useRef(null);
  const [pedidosPendientes, setPedidosPendientes] = useState([]);
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState(null);
  const [pedidoEntregandoId, setPedidoEntregandoId] = useState(null);
  const [metodoPago, setMetodoPago] = useState('Efectivo');
  const [montoPagado, setMontoPagado] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [mostrarTicket, setMostrarTicket] = useState(false);
  const [ticketData, setTicketData] = useState(null);
  const [notification, setNotification] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [mostrarCierreCaja, setMostrarCierreCaja] = useState(false);
  const [mesas, setMesas] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [dashboardError, setDashboardError] = useState(null);
  const [horaActual, setHoraActual] = useState(new Date());
  const [mostrarPedidosPendientes, setMostrarPedidosPendientes] = useState(false);

  useEffect(() => {
    cargarPedidosPendientes();
    cargarDatosSalon();
    const interval = setInterval(() => {
      cargarPedidosPendientes();
      cargarDatosSalon();
      setHoraActual(new Date());
    }, 30000);
    const clockInterval = setInterval(() => setHoraActual(new Date()), 1000);
    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
    };
  }, []);

  // Escuchar eventos Socket.io para actualizaciones en tiempo real
  useEffect(() => {
    const programarRefresco = () => {
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        refreshTimer.current = null;
        cargarPedidosPendientes();
        cargarDatosSalon();
      }, 100);
    };

    const handlePedidoListo = (data) => {
      console.log('🔔 Nuevo pedido listo para cobrar:', data);
      programarRefresco();
      setNotification({
        message: `Pedido #${data.pedido?.numeroPedido || ''} listo para cobrar`,
        type: 'success'
      });
      setTimeout(() => setNotification(null), 4000);
    };

    const handlePedidoActualizado = () => {
      console.log('🔄 Pedido actualizado, recargando lista...');
      programarRefresco();
    };

    const handleNuevoPedidoOnline = (data) => {
      console.log('🔔 Nuevo pedido online:', data);
      programarRefresco();
      setNotification({
        message: `Nuevo pedido de cliente #${data.pedido?.numeroPedido || ''}`,
        type: 'success'
      });
      setTimeout(() => setNotification(null), 4000);
    };

    on('pedido-listo', handlePedidoListo);
    on('pedido-actualizado', handlePedidoActualizado);
    on('nuevo-pedido-online', handleNuevoPedidoOnline);

    return () => {
      off('pedido-listo', handlePedidoListo);
      off('pedido-actualizado', handlePedidoActualizado);
      off('nuevo-pedido-online', handleNuevoPedidoOnline);
      clearTimeout(refreshTimer.current);
    };
  }, [on, off]);

  const cargarPedidosPendientes = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      
      const response = await axios.get(`${API_URL}/pedidos/caja/pendientes`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setPedidosPendientes(response.data);
      setPedidoSeleccionado((actual) => actual
        ? response.data.find((pedido) => pedido._id === actual._id) || actual
        : actual);
      setError(null);
    } catch (err) {
      console.error('Error al cargar pedidos:', err);
      setError('Error al cargar pedidos pendientes');
    } finally {
      setLoading(false);
    }
  };

  const cargarDatosSalon = async () => {
    const token = localStorage.getItem('token');
    const headers = { Authorization: `Bearer ${token}` };
    const hoy = new Date();
    const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const [mesasResult, reservasResult] = await Promise.allSettled([
      axios.get(`${API_URL}/mesas`, { headers }),
      axios.get(`${API_URL}/reservas/fecha/${fecha}`, { headers })
    ]);
    const errores = [];

    if (mesasResult.status === 'fulfilled' && Array.isArray(mesasResult.value.data)) {
      setMesas(mesasResult.value.data);
    } else {
      console.error('Error al cargar las mesas:', mesasResult.status === 'rejected' ? mesasResult.reason : 'Respuesta inválida');
      errores.push('mesas');
    }

    if (reservasResult.status === 'fulfilled' && Array.isArray(reservasResult.value.data?.reservas)) {
      setReservas(reservasResult.value.data.reservas);
    } else {
      console.error('Error al cargar las reservas:', reservasResult.status === 'rejected' ? reservasResult.reason : 'Respuesta inválida');
      errores.push('reservas');
    }

    setDashboardError(errores.length ? `No se pudieron actualizar ${errores.join(' y ')}.` : null);
  };

  const seleccionarPedido = (pedido) => {
    setPedidoSeleccionado(pedido);
    const metodo = pedido.metodoPagoSolicitado || 'Efectivo';
    setMetodoPago(metodo);
    const totalConDescuento = pedido.subtotal * (metodo === 'Efectivo' ? 0.9 : 1);
    setMontoPagado(totalConDescuento.toFixed(2));
    setError(null);
  };

  const puedeConfirmarEntrega = (pedido) => pedido.estado === 'Listo'
    || (pedido.estado === 'Pendiente' && pedido.soloBebidas);

  const confirmarEntregaExterna = async () => {
    if (!pedidoSeleccionado || pedidoSeleccionado.tipoPedido === 'Local') return;
    if (!puedeConfirmarEntrega(pedidoSeleccionado)) {
      setError('El pedido debe estar listo antes de confirmar el retiro o despacho.');
      return;
    }

    try {
      setPedidoEntregandoId(pedidoSeleccionado._id);
      setError(null);
      const token = localStorage.getItem('token');
      const observacion = pedidoSeleccionado.tipoPedido === 'Domicilio'
        ? 'Pedido despachado por Caja'
        : 'Retiro confirmado por Caja';
      await axios.patch(
        `${API_URL}/pedidos/${pedidoSeleccionado._id}/estado`,
        { estado: 'Entregado', observacion },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setPedidoSeleccionado((actual) => actual
        ? { ...actual, estado: 'Entregado' }
        : actual);
      await cargarPedidosPendientes();
      await Swal.fire({
        title: 'Entrega confirmada',
        text: 'El pedido ya puede cobrarse.',
        icon: 'success',
        confirmButtonColor: '#642f3a'
      });
    } catch (requestError) {
      console.error('Error al confirmar la entrega del pedido externo:', requestError);
      const errorMsg = requestError.response?.data?.mensaje || 'No se pudo confirmar la entrega del pedido.';
      setError(errorMsg);
      Swal.fire({ title: 'Error', text: errorMsg, icon: 'error', confirmButtonText: 'Aceptar' });
    } finally {
      setPedidoEntregandoId(null);
    }
  };

  const calcularTotal = () => {
    if (!pedidoSeleccionado) return 0;
    
    // Si es efectivo, aplicar descuento del 10%
    if (metodoPago === 'Efectivo') {
      return pedidoSeleccionado.subtotal * 0.9;
    }
    return pedidoSeleccionado.subtotal;
  };

  const calcularDescuento = () => {
    if (!pedidoSeleccionado || metodoPago !== 'Efectivo') return 0;
    return pedidoSeleccionado.subtotal * 0.1;
  };

  const calcularCambio = () => {
    const montoPagadoNum = parseFloat(montoPagado) || 0;
    const total = calcularTotal();
    const cambio = montoPagadoNum - total;
    return cambio > 0 ? cambio : 0;
  };

  const handleCobrar = async () => {
    if (!pedidoSeleccionado) {
      setError('Selecciona un pedido para cobrar');
      return;
    }
    if (pedidoSeleccionado.estado !== 'Entregado') {
      setError(pedidoSeleccionado.tipoPedido === 'Local'
        ? 'El mozo debe marcar el pedido como entregado antes de cobrarlo.'
        : 'Confirma el retiro o despacho del pedido antes de cobrarlo.');
      return;
    }

    const montoPagadoNum = parseFloat(montoPagado);
    const total = calcularTotal();

    if (!montoPagadoNum || montoPagadoNum <= 0) {
      setError('Ingresa un monto válido');
      return;
    }

    if (montoPagadoNum < total) {
      setError(`Monto insuficiente. Total a pagar: $${formatCurrency(total)}`);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      const token = localStorage.getItem('token');
      
      const response = await axios.post(
        `${API_URL}/pedidos/${pedidoSeleccionado._id}/cobrar`,
        {
          metodoPago,
          montoPagado: montoPagadoNum
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      // Guardar datos del ticket
      setTicketData(response.data.ticket);
      setMostrarTicket(true);

      // Actualizar lista de pedidos
      await cargarPedidosPendientes();
      
      // Limpiar selección
      setPedidoSeleccionado(null);
      setMontoPagado('');

      await Swal.fire({
        title: '¡Cobro Exitoso!',
        text: `Pedido #${response.data.ticket.numeroPedido} cobrado correctamente`,
        icon: 'success',
        confirmButtonText: 'Ver Ticket',
        confirmButtonColor: '#642f3a'
      });

    } catch (err) {
      console.error('Error al cobrar:', err);
      const errorMsg = err.response?.data?.mensaje || 'Error al procesar el cobro';
      setError(errorMsg);
      
      Swal.fire({
        title: 'Error',
        text: errorMsg,
        icon: 'error',
        confirmButtonText: 'Aceptar'
      });
    } finally {
      setLoading(false);
    }
  };

  const imprimirTicket = () => {
    window.print();
  };

  const imprimirPreCuenta = () => {
    if (!pedidoSeleccionado) return;

    const numeroMesa = pedidoSeleccionado.numeroMesa ?? pedidoSeleccionado.mesa?.numero;
    const pedidosMesa = numeroMesa === null || numeroMesa === undefined
      ? [pedidoSeleccionado]
      : pedidosPendientes.filter((pedido) => (
        pedido.tipoPedido === 'Local'
        && String(pedido.numeroMesa ?? pedido.mesa?.numero ?? '') === String(numeroMesa)
      ));
    const pedidosPreCuenta = pedidosMesa.length ? pedidosMesa : [pedidoSeleccionado];
    const ventana = window.open('', '_blank', 'width=420,height=700');
    if (!ventana) {
      Swal.fire({
        title: 'No se pudo abrir la impresión',
        text: 'Permití las ventanas emergentes para imprimir la pre-cuenta.',
        icon: 'warning',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const productosHtml = pedidosPreCuenta.flatMap((pedido) => pedido.productos || [])
      .map((producto) => {
        const subtotal = producto.subtotal ?? producto.precioUnitario * producto.cantidad;
        return `
        <tr>
          <td>${escapeHtml(producto.cantidad)}</td>
          <td>
            ${escapeHtml(producto.nombre)}
            ${producto.observaciones ? `<small>${escapeHtml(producto.observaciones)}</small>` : ''}
          </td>
          <td>$${escapeHtml(formatCurrency(producto.precioUnitario))}</td>
          <td>$${escapeHtml(formatCurrency(subtotal))}</td>
        </tr>
      `;
      }).join('');
    const numerosPedido = pedidosPreCuenta.map((pedido) => pedido.numeroPedido).filter(Boolean).join(', ');
    const mozos = [...new Set(pedidosPreCuenta
      .map((pedido) => pedido.nombreMozo === 'Pedido público'
        ? ''
        : pedido.nombreMozo || pedido.mozo?.nombre)
      .filter(Boolean))].join(', ') || 'Sin asignar';
    const fecha = formatClockDateTime(new Date());
    const importe = pedidosPreCuenta.reduce((total, pedido) => (
      total + Number(pedido.subtotal ?? pedido.total ?? 0)
    ), 0);

    ventana.document.open();
    ventana.document.write(`
      <!doctype html>
      <html lang="es">
        <head>
          <meta charset="utf-8">
          <title>Pre-cuenta - Pedido ${escapeHtml(pedidoSeleccionado.numeroPedido)}</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            * { box-sizing: border-box; }
            body { width: 72mm; margin: 0 auto; color: #241a14; font: 12px Arial, sans-serif; }
            h1, h2, p { margin: 0; }
            header, footer { text-align: center; }
            header { margin-bottom: 12px; }
            h1 { font-size: 18px; }
            h2 { margin-top: 8px; font-size: 14px; letter-spacing: 1px; }
            .subtitulo { margin-top: 3px; }
            .datos { margin: 10px 0; line-height: 1.5; }
            .separador { border-top: 1px dashed #555; margin: 10px 0; }
            table { width: 100%; border-collapse: collapse; font-size: 10px; }
            th, td { padding: 4px 2px; text-align: left; vertical-align: top; }
            th { border-bottom: 1px solid #555; }
            td:first-child, th:first-child { width: 10%; }
            td:nth-child(3), th:nth-child(3) { text-align: right; }
            td:last-child, th:last-child { text-align: right; }
            small { display: block; margin-top: 3px; }
            .total { display: flex; justify-content: space-between; font-size: 15px; font-weight: bold; }
            footer { margin-top: 14px; font-size: 10px; line-height: 1.4; }
            footer p + p { margin-top: 4px; }
          </style>
        </head>
        <body>
          <header>
            <h1>La Vieja Estación</h1>
            <p class="subtitulo">Resto-Bar</p>
            <h2>PRE-CUENTA</h2>
          </header>
          <div class="separador"></div>
          <div class="datos">
            <p><strong>Pedido(s):</strong> ${escapeHtml(numerosPedido || pedidoSeleccionado.numeroPedido)}</p>
            <p><strong>Mesa:</strong> ${escapeHtml(numeroMesa ?? 'S/N')}</p>
            <p><strong>Mozo(s):</strong> ${escapeHtml(mozos)}</p>
            <p><strong>Fecha:</strong> ${escapeHtml(fecha)}</p>
          </div>
          <div class="separador"></div>
          <table>
            <thead>
              <tr><th>Cant.</th><th>Producto</th><th>P. Unit.</th><th>Subtotal</th></tr>
            </thead>
            <tbody>${productosHtml}</tbody>
          </table>
          <div class="separador"></div>
          <p class="total"><span>Total</span><span>$${escapeHtml(formatCurrency(importe))}</span></p>
          <footer>
            <div class="separador"></div>
            <p>Pre-cuenta: no representa un pago.</p>
            <p>El descuento según forma de pago se aplica al cobrar.</p>
          </footer>
        </body>
      </html>
    `);
    ventana.document.close();
    ventana.focus();
    ventana.print();
  };

  const cerrarTicket = () => {
    setMostrarTicket(false);
    setTicketData(null);
  };

  const normalizarBusqueda = (valor) => String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const terminoBusqueda = normalizarBusqueda(busqueda.trim());
  const terminoMesa = terminoBusqueda.replace(/^mesa\s*/, '');

  const pedidosFiltrados = pedidosPendientes.filter((pedido) => {
    if (!terminoBusqueda) return true;

    const valoresGenerales = [
      pedido.numeroPedido,
      pedido.tipoPedido,
      pedido.cliente?.nombre,
      pedido.nombreMozo,
      pedido.mozo?.nombre,
      pedido.mozo?.apellido
    ];
    const numeroMesa = normalizarBusqueda(pedido.numeroMesa || pedido.mesa?.numero);

    return valoresGenerales.some((valor) => normalizarBusqueda(valor).includes(terminoBusqueda))
      || numeroMesa === terminoBusqueda
      || numeroMesa === terminoMesa
      || numeroMesa.includes(terminoMesa);
  });

  const pedidosExternos = pedidosFiltrados.filter((pedido) => pedido.tipoPedido !== 'Local');
  const pedidosListos = pedidosFiltrados.filter((pedido) => pedido.estado === 'Listo');
  const mesasOcupadas = mesas.filter((mesa) => mesa.estado === 'Ocupada').length;
  const mesasLibres = mesas.filter((mesa) => mesa.estado === 'Libre').length;
  const totalAbierto = pedidosPendientes.reduce((total, pedido) => total + Number(pedido.subtotal || 0), 0);
  const reservasProximas = reservas
    .filter((reserva) => ['Pendiente', 'Confirmada'].includes(reserva.estado))
    .map((reserva) => {
      const [horas, minutos] = String(reserva.hora || '').split(':').map(Number);
      const minutosHasta = horas * 60 + minutos - (horaActual.getHours() * 60 + horaActual.getMinutes());
      return { ...reserva, minutosHasta };
    })
    .filter((reserva) => reserva.minutosHasta >= 0 && reserva.minutosHasta <= 60)
    .sort((a, b) => a.minutosHasta - b.minutosHasta)
    .slice(0, 4);
  const obtenerPedidosMesa = (mesa) => pedidosPendientes.filter((pedido) =>
    pedido.tipoPedido === 'Local'
      && String(pedido.numeroMesa ?? pedido.mesa?.numero ?? '') === String(mesa.numero)
  );
  const obtenerZonaMesa = (mesa) => {
    const ubicacion = String(mesa.ubicacion || '').trim();
    const ubicacionNormalizada = ubicacion.toLocaleLowerCase('es-AR');
    if (ubicacionNormalizada.includes('patio')) return 'Patio Exterior';
    if (ubicacionNormalizada.includes('vereda')) return 'Vereda';
    if (ubicacionNormalizada.includes('sal')) return 'Salón';
    return ubicacion || 'Salón';
  };
  const mesasFiltradas = mesas.filter((mesa) => {
    if (!terminoBusqueda) return true;
    const numeroMesa = normalizarBusqueda(mesa.numero);
    const ubicacion = normalizarBusqueda(mesa.ubicacion);
    const coincideMesa = numeroMesa.includes(terminoMesa) || ubicacion.includes(terminoBusqueda);
    const coincidePedido = obtenerPedidosMesa(mesa).some((pedido) => [
      pedido.numeroPedido,
      pedido.nombreMozo,
      pedido.mozo?.nombre,
      pedido.mozo?.apellido
    ].some((valor) => normalizarBusqueda(valor).includes(terminoBusqueda)));
    return coincideMesa || coincidePedido;
  });
  const zonasMesas = [...new Set(mesasFiltradas.map(obtenerZonaMesa))];
  const mostrarEdad = (fecha) => {
    if (!fecha) return '—';
    const minutos = Math.max(0, Math.floor((horaActual.getTime() - new Date(fecha).getTime()) / 60000));
    return `${minutos} min`;
  };

  if (mostrarTicket && ticketData) {
    return (
      <div className="ticket-container">
        <div className="ticket-wrapper">
          <div className="ticket" id="ticket-print">
            <div className="ticket-header">
              <h1>La Vieja Estación</h1>
              <p>Resto-Bar</p>
              <div className="ticket-divider"></div>
            </div>

            <div className="ticket-info">
              <p><strong>Pedido:</strong> {ticketData.numeroPedido}</p>
              <p><strong>Fecha:</strong> {new Date(ticketData.fecha).toLocaleString('es-AR')}</p>
              <p><strong>Mesa:</strong> {ticketData.mesa}</p>
              <p><strong>Mozo:</strong> {ticketData.mozo}</p>
              <p><strong>Cajero:</strong> {ticketData.cajero}</p>
            </div>

            <div className="ticket-divider"></div>

            <div className="ticket-productos">
              <table>
                <thead>
                  <tr>
                    <th>Cant.</th>
                    <th>Producto</th>
                    <th>P. Unit.</th>
                    <th>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {ticketData.productos.map((prod, idx) => (
                    <tr key={idx}>
                      <td>{prod.cantidad}</td>
                      <td>
                        {prod.nombre}
                        {prod.observaciones && (
                          <small className="ticket-obs">({prod.observaciones})</small>
                        )}
                      </td>
                       <td>${formatCurrency(prod.precioUnitario)}</td>
                       <td>${formatCurrency(prod.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ticket-divider"></div>

            <div className="ticket-totales">
              <div className="ticket-linea">
                <span>Subtotal:</span>
                 <span>${formatCurrency(ticketData.subtotal)}</span>
              </div>
              
              {ticketData.descuento.monto > 0 && (
                <div className="ticket-linea descuento">
                  <span>Descuento ({ticketData.descuento.porcentaje}%):</span>
                   <span>-${formatCurrency(ticketData.descuento.monto)}</span>
                </div>
              )}
              
              <div className="ticket-linea total">
                <span><strong>TOTAL:</strong></span>
                 <span><strong>${formatCurrency(ticketData.total)}</strong></span>
              </div>

              <div className="ticket-divider"></div>

              <div className="ticket-linea">
                <span>Método de Pago:</span>
                <span>{ticketData.metodoPago}</span>
              </div>
              
              <div className="ticket-linea">
                <span>Pagado:</span>
                 <span>${formatCurrency(ticketData.montoPagado)}</span>
              </div>
              
              {ticketData.cambio > 0 && (
                <div className="ticket-linea cambio">
                  <span><strong>Cambio:</strong></span>
                   <span><strong>${formatCurrency(ticketData.cambio)}</strong></span>
                </div>
              )}
            </div>

            <div className="ticket-divider"></div>

            <div className="ticket-footer">
              <p>¡Gracias por su visita!</p>
              <p>Vuelva pronto</p>
            </div>
          </div>

          <div className="ticket-acciones no-print">
            <button className="btn btn-primary" onClick={imprimirTicket}>
              🖨️ Imprimir
            </button>
            <button className="btn btn-secondary" onClick={cerrarTicket}>
              ✕ Cerrar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="caja-container">
      <header className="caja-dashboard-header">
        <div className="caja-heading">
          <div>
            <h1>Mesas del local</h1>
            <p>Gestión de mesas y cobros</p>
          </div>
          <div className="caja-live-summary">
            <span>{horaActual.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</span>
            <span>{mesasOcupadas} de {mesas.length} mesas ocupadas</span>
            <strong>Abierto: ${formatCurrency(totalAbierto)}</strong>
          </div>
        </div>
        <div className="caja-actions">
          <label className="caja-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Buscar pedido, mesa o mozo..."
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              aria-label="Buscar pedido, mesa o mozo"
            />
          </label>
          <button
            className="caja-action-secondary"
            type="button"
            onClick={() => setMostrarPedidosPendientes((mostrar) => !mostrar)}
            aria-expanded={mostrarPedidosPendientes}
          >
            {mostrarPedidosPendientes ? 'Ocultar pedidos' : `Pedidos pendientes · ${pedidosPendientes.length}`}
          </button>
          <button
            className="caja-action-secondary"
            onClick={() => navigate('/caja/historial-cierres')}
            title="Consultar cierres registrados"
          >
            Historial de cierres
          </button>
          <button className="caja-action-primary" onClick={() => setMostrarCierreCaja(true)}>
            Cierre de caja
          </button>
        </div>
      </header>

      {dashboardError && <p className="caja-dashboard-error" role="alert">{dashboardError}</p>}

      <div className="caja-dashboard">
        <main className="caja-dashboard-main">
          {zonasMesas.map((zona) => {
            const mesasZona = mesasFiltradas.filter((mesa) => obtenerZonaMesa(mesa) === zona);
            return (
              <section className="caja-zone" key={zona}>
                <h2>{zona}</h2>
                <div className="caja-tables-grid">
                  {mesasZona.map((mesa) => {
                    const pedidosMesa = obtenerPedidosMesa(mesa);
                    const pedido = pedidosMesa.find((item) => item.estado === 'Entregado') || pedidosMesa[0];
                    const cuentaLista = pedidosMesa.some((item) => item.estado === 'Entregado');
                    const mesaOcupada = mesa.estado === 'Ocupada' || pedidosMesa.length > 0;
                    const estado = cuentaLista ? 'cuenta' : mesaOcupada ? 'ocupada' : mesa.estado === 'Reservada' ? 'reservada' : 'libre';
                    const totalMesa = pedidosMesa.reduce((total, item) => total + Number(item.subtotal || 0), 0);
                    return (
                      <button
                        type="button"
                        key={mesa._id || mesa.id || mesa.numero}
                        className={`caja-table-card estado-${estado}`}
                        onClick={() => pedido && seleccionarPedido(pedido)}
                        disabled={!pedido}
                        aria-label={`Mesa ${mesa.numero}, ${mesa.estado}${pedido ? ', abrir pedido ' + pedido.numeroPedido : ''}`}
                      >
                        <strong className="caja-table-number">{mesa.numero}</strong>
                        {mesaOcupada ? (
                          <>
                            <strong className="caja-table-total">${formatCurrency(totalMesa)}</strong>
                            <span>{pedidosMesa.length} {pedidosMesa.length === 1 ? 'pedido' : 'pedidos'} · {pedido?.nombreMozo || 'Sin mozo'}</span>
                            <small className="caja-table-badge">{cuentaLista ? 'Listo para cobrar' : pedido?.estado || 'Ocupada'}</small>
                          </>
                        ) : mesa.estado === 'Reservada' ? (
                          <span>Reservada</span>
                        ) : (
                          <span>{mesa.capacidad} {mesa.capacidad === 1 ? 'lugar' : 'lugares'}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {mesasFiltradas.length === 0 && (
            <section className="caja-zone caja-empty-zone">
              <h2>Mesas</h2>
              <p>{loading ? 'Cargando mesas...' : mesas.length ? 'No se encontraron mesas para esa búsqueda.' : 'No hay mesas registradas para mostrar.'}</p>
            </section>
          )}

          <section className="caja-zone caja-external-orders">
            <div className="caja-section-heading">
              <div>
                <h2>Para llevar y delivery</h2>
                <p>Confirma el retiro o despacho antes de cobrar</p>
              </div>
              <span className="caja-count-pill">{pedidosExternos.length}</span>
            </div>
            {pedidosExternos.length === 0 ? (
              <p className="caja-empty-inline">No hay pedidos externos pendientes.</p>
            ) : (
              <div className="caja-external-list">
                {pedidosExternos.slice(0, 5).map((pedido) => (
                  <button
                    type="button"
                    className="caja-external-order"
                    key={pedido._id}
                    onClick={() => seleccionarPedido(pedido)}
                  >
                    <span>
                      <strong>#{pedido.numeroPedido} · {pedido.cliente?.nombre || pedido.tipoPedido}</strong>
                      <small>{pedido.tipoPedido === 'Domicilio' ? 'Delivery' : 'Para llevar'} · {pedido.productos?.length || 0} productos</small>
                    </span>
                    <span className="caja-external-order-side">
                      <strong>${formatCurrency(pedido.subtotal)}</strong>
                      <small>{pedido.estado}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {mostrarPedidosPendientes && (
            <section className="caja-zone">
              <div className="caja-section-heading">
                <h2>Todos los pedidos pendientes</h2>
                <span className="caja-count-pill">{pedidosFiltrados.length}</span>
              </div>
              {pedidosFiltrados.length === 0 ? (
                <p className="caja-empty-inline">No hay pedidos que coincidan con la búsqueda.</p>
              ) : (
                <div className="caja-all-orders-list">
                  {pedidosFiltrados.map((pedido) => (
                    <button
                      type="button"
                      className="caja-external-order"
                      key={pedido._id}
                      onClick={() => seleccionarPedido(pedido)}
                    >
                      <span>
                        <strong>#{pedido.numeroPedido} · {pedido.tipoPedido === 'Local' ? `Mesa ${pedido.numeroMesa}` : pedido.tipoPedido}</strong>
                        <small>{pedido.nombreMozo || pedido.cliente?.nombre || 'Sin responsable'} · {pedido.estado}</small>
                      </span>
                      <span className="caja-external-order-side">
                        <strong>${formatCurrency(pedido.subtotal)}</strong>
                        <small>{pedido.productos?.length || 0} productos</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>

        <aside className="caja-dashboard-side">
          <section className="caja-side-card caja-occupancy-card">
            <div className="caja-side-card-heading">
              <span>AHORA EN EL LOCAL</span>
              <strong>{horaActual.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</strong>
            </div>
            <div className="caja-metrics">
              <div><span>Mesas ocupadas</span><strong>{mesasOcupadas}<small> de {mesas.length}</small></strong></div>
              <div><span>Mesas libres</span><strong>{mesasLibres}</strong></div>
              <div><span>Pedidos activos</span><strong>{pedidosPendientes.length}</strong></div>
            </div>
            <div className="caja-open-total"><span>Total abierto</span><strong>${formatCurrency(totalAbierto)}</strong></div>
          </section>

          <section className="caja-side-card">
            <div className="caja-side-card-heading">
              <h2>Listos para servir</h2>
              <span className="caja-count-pill">{pedidosListos.length}</span>
            </div>
            {pedidosListos.length === 0 ? (
              <p className="caja-empty-inline">No hay pedidos listos en este momento.</p>
            ) : (
              <div className="caja-ready-list">
                {pedidosListos.slice(0, 5).map((pedido) => (
                  <article className="caja-ready-order" key={pedido._id}>
                    <div className="caja-ready-info">
                      <strong>{pedido.tipoPedido === 'Local' ? `Mesa ${pedido.numeroMesa}` : `${pedido.tipoPedido} #${pedido.numeroPedido}`}</strong>
                      <span>{pedido.productos?.length || 0} productos: {pedido.productos?.slice(0, 2).map((producto) => producto.nombre).join(', ') || 'Pedido listo'}</span>
                    </div>
                    <span className="caja-ready-age">{mostrarEdad(pedido.fechaListo || pedido.fechaCreacion)}</span>
                    <button
                      type="button"
                      className="caja-ready-action"
                      onClick={() => seleccionarPedido(pedido)}
                      aria-label={`Abrir pedido ${pedido.numeroPedido} para cobrar`}
                      title="Abrir pedido para cobrar"
                    >
                      ✓
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="caja-side-card">
            <div className="caja-side-card-heading">
              <h2>Reservas en la próxima hora</h2>
              <span className="caja-count-pill">{reservasProximas.length}</span>
            </div>
            {reservasProximas.length === 0 ? (
              <p className="caja-empty-inline">No hay reservas próximas.</p>
            ) : (
              <div className="caja-reservations-list">
                {reservasProximas.map((reserva) => (
                  <article className="caja-reservation" key={reserva._id}>
                    <strong>{reserva.hora}</strong>
                    <span>
                      <b>{reserva.cliente}</b>
                      <small>{reserva.comensales} {reserva.comensales === 1 ? 'persona' : 'personas'} · {reserva.minutosHasta === 0 ? 'Ahora' : `en ${reserva.minutosHasta} min`}</small>
                    </span>
                  </article>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {pedidoSeleccionado && (
        <div className="caja-checkout-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPedidoSeleccionado(null);
        }}>
          <div className="cobro-panel caja-checkout-dialog" role="dialog" aria-modal="true" aria-labelledby="caja-checkout-title">
          {!pedidoSeleccionado ? (
            <div className="panel-placeholder">
              <div className="placeholder-icon">💰</div>
              <h3>Selecciona un pedido</h3>
              <p>Haz clic en un pedido de la lista para procesarlo</p>
            </div>
          ) : (
            <>
              <div className="panel-header">
                <h2 id="caja-checkout-title">Detalle del Pedido</h2>
                <button 
                  className="btn-close" 
                  onClick={() => setPedidoSeleccionado(null)}
                >
                  ✕
                </button>
              </div>

              <div className="pedido-detalle">
                <EntregaPedido pedido={pedidoSeleccionado} />
                <div className="detalle-info">
                  <div className="info-row">
                    <span>Pedido:</span>
                    <strong>{pedidoSeleccionado.numeroPedido}</strong>
                  </div>
                  <div className="info-row">
                    <span>{pedidoSeleccionado.tipoPedido === 'Local' ? 'Mesa:' : 'Modalidad:'}</span>
                    <strong>{pedidoSeleccionado.tipoPedido === 'Local' ? pedidoSeleccionado.numeroMesa : pedidoSeleccionado.tipoPedido}</strong>
                  </div>
                  <div className="info-row">
                    <span>Mozo:</span>
                    <strong>{pedidoSeleccionado.nombreMozo}</strong>
                  </div>
                  <div className="info-row">
                    <span>Estado:</span>
                    <span className={`badge badge-${pedidoSeleccionado.estado.toLowerCase()}`}>
                      {pedidoSeleccionado.estado}
                    </span>
                  </div>
                </div>

                <div className="detalle-productos">
                  <h3>Productos</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Cant.</th>
                        <th>Producto</th>
                        <th>P. Unit.</th>
                        <th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pedidoSeleccionado.productos.map((prod, idx) => (
                        <tr key={idx}>
                          <td>{prod.cantidad}</td>
                          <td>
                            {prod.nombre}
                            {prod.observaciones && (
                              <small className="observacion">({prod.observaciones})</small>
                            )}
                          </td>
                           <td>${formatCurrency(prod.precioUnitario)}</td>
                           <td>${formatCurrency(prod.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="detalle-totales">
                  <div className="total-linea">
                    <span>Subtotal:</span>
                     <span>${formatCurrency(pedidoSeleccionado.subtotal)}</span>
                  </div>
                  
                  {metodoPago === 'Efectivo' && (
                    <div className="total-linea descuento">
                      <span>Descuento 10% (Efectivo):</span>
                       <span>-${formatCurrency(calcularDescuento())}</span>
                    </div>
                  )}
                  
                  <div className="total-linea total">
                    <strong>TOTAL A PAGAR:</strong>
                     <strong>${formatCurrency(calcularTotal())}</strong>
                  </div>
                </div>

                {pedidoSeleccionado.tipoPedido === 'Local' && (
                  <button
                    type="button"
                    className="caja-precuenta-button"
                    onClick={imprimirPreCuenta}
                  >
                    🧾 Imprimir pre-cuenta
                  </button>
                )}

                {error && (
                  <div className="error-message" role="alert">
                    ⚠️ {error}
                  </div>
                )}

                {pedidoSeleccionado.estado !== 'Entregado' ? (
                  <div className="caja-handoff-required">
                    <p>{pedidoSeleccionado.tipoPedido === 'Local'
                      ? 'Esperando que el mozo confirme que sirvió el pedido.'
                      : 'Confirma que el pedido fue retirado o despachado antes de cobrarlo.'}</p>
                    {pedidoSeleccionado.tipoPedido !== 'Local' && (
                      <button
                        type="button"
                        className="caja-handoff-action"
                        onClick={confirmarEntregaExterna}
                        disabled={!puedeConfirmarEntrega(pedidoSeleccionado) || pedidoEntregandoId === pedidoSeleccionado._id}
                      >
                        {pedidoEntregandoId === pedidoSeleccionado._id
                          ? 'Confirmando...'
                          : puedeConfirmarEntrega(pedidoSeleccionado)
                            ? pedidoSeleccionado.tipoPedido === 'Domicilio' ? 'Confirmar despacho' : 'Confirmar retiro'
                            : 'Disponible cuando esté listo'}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                <div className="forma-pago">
                  <h3>Forma de Pago</h3>
                  <div className="metodos-pago">
                    <button
                      type="button"
                      className={`metodo-info ${metodoPago === 'Efectivo' ? 'active' : ''}`}
                      onClick={() => {
                        setMetodoPago('Efectivo');
                        setMontoPagado((pedidoSeleccionado.subtotal * 0.9).toFixed(2));
                      }}
                    >
                      <span>Efectivo</span>
                      <small>10% descuento</small>
                    </button>
                    <button
                      type="button"
                      className={`metodo-info ${metodoPago === 'Transferencia' ? 'active' : ''}`}
                      onClick={() => {
                        setMetodoPago('Transferencia');
                        setMontoPagado(pedidoSeleccionado.subtotal.toFixed(2));
                      }}
                    >
                      <span>Transferencia</span>
                    </button>
                  </div>

                  <div className="monto-input-group">
                    <label htmlFor="monto-pagado">Monto Pagado</label>
                    <input
                      id="monto-pagado"
                      type="number"
                      min="0"
                      step="0.01"
                      value={montoPagado}
                      onChange={(event) => setMontoPagado(event.target.value)}
                      aria-label="Monto pagado"
                    />
                  </div>

                  {parseFloat(montoPagado) > calcularTotal() && (
                    <div className="cambio-info">
                      <span>Cambio:</span>
                      <strong>${formatCurrency(calcularCambio())}</strong>
                    </div>
                  )}
                </div>

                <button
                  className="btn-cobrar"
                  onClick={handleCobrar}
                  disabled={loading || !montoPagado || parseFloat(montoPagado) < calcularTotal()}
                >
                  {loading ? '⏳ Procesando...' : '💰 Cobrar'}
                </button>
                  </>
                )}
              </div>
            </>
          )}
          </div>
        </div>
      )}

      {/* Notificación Socket.io */}
      {notification && (
        <SocketNotification
          message={notification.message}
          type={notification.type}
        />
      )}

      {/* Modal de Cierre de Caja */}
      <CierreCajaModal
        isOpen={mostrarCierreCaja}
        onClose={() => setMostrarCierreCaja(false)}
        onCierreCreado={(cierre) => {
          console.log('Cierre creado:', cierre);
          cargarPedidosPendientes();
        }}
      />

    </div>
  );
};

export default Caja;
