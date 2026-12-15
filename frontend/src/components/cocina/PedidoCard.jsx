import PropTypes from 'prop-types';
import { FaCheck, FaUser } from 'react-icons/fa';
import './PedidoCard.css';

/**
 * Componente para mostrar un pedido individual en la vista de cocina
 * Muestra información del pedido y botones de acción según el estado
 */
const PedidoCard = ({ pedido, onIniciar, onFinalizar, actualizando, soloLectura }) => {
  /**
   * Calcular tiempo transcurrido desde la creación
   */
  const tiempoTranscurrido = () => {
    const ahora = new Date();
    const creacion = new Date(pedido.fechaCreacion);
    const diff = Math.floor((ahora - creacion) / 60000); // minutos
    
    if (diff < 60) return `0H ${diff}M`;
    const horas = Math.floor(diff / 60);
    const mins = diff % 60;
    return `${horas}H ${mins}M`;
  };

  /**
   * Obtener clase CSS según el estado
   */
  const getEstadoClase = () => {
    switch (pedido.estado) {
      case 'Pendiente':
        return 'estado-pendiente';
      case 'En Preparación':
        return 'estado-preparacion';
      case 'Listo':
        return 'estado-listo';
      default:
        return '';
    }
  };

  /**
   * Obtener clase de urgencia según el tiempo transcurrido
   */
  const getUrgenciaClase = () => {
    const ahora = new Date();
    const creacion = new Date(pedido.fechaCreacion);
    const minutos = Math.floor((ahora - creacion) / 60000);
    
    if (minutos > 30) return 'urgente';
    if (minutos > 20) return 'advertencia';
    return 'normal';
  };

  return (
    <div className={`pedido-card ${getEstadoClase()} ${getUrgenciaClase()}`}>
      <div className="pedido-mesa-linea">
        <span>{pedido.tipoPedido === 'Domicilio'
          ? 'DOMICILIO'
          : pedido.tipoPedido === 'Para llevar'
            ? 'PARA LLEVAR'
            : `MESA: ${pedido.numeroMesa ?? 'S/N'}`}</span>
        <span className="tiempo-transcurrido">HACE: {tiempoTranscurrido()}</span>
      </div>

      {/* Estado actual */}
      <div className={`pedido-estado ${getEstadoClase()}`}>
        <span className="estado-badge">{pedido.estado}</span>
      </div>

      <div className="pedido-header">
        <h3 className="pedido-numero">Pedido #{pedido.numeroPedido}</h3>
        <span className="pedido-cantidades">
          {(pedido.productos || []).map((item) => `${item.cantidad}x`).join(', ')}
        </span>
      </div>

      {/* Lista de productos */}
      <div className="pedido-productos">
        {pedido.productos && pedido.productos.length > 0 ? (
          <ul>
            {pedido.productos.map((item, index) => {
              const cantidad = item.cantidad || 0;
              const nombre = item.nombre || (item.producto?.nombre) || 'Producto sin nombre';
              const observaciones = item.observaciones || '';
              
              return (
                <li key={item._id || index} className="pedido-producto">
                  <div className="pedido-producto-info">
                    <span className="pedido-producto-cantidad">{cantidad}</span>
                    <span className="pedido-producto-nombre">{nombre}</span>
                  </div>
                  {observaciones && (
                    <p className="pedido-producto-observaciones">{observaciones}</p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="sin-productos">Sin productos registrados</p>
        )}
      </div>

      {/* Observaciones generales */}
      {pedido.observacionesGenerales && (
        <div className="pedido-observaciones">
          <strong>Observaciones:</strong> {pedido.observacionesGenerales}
        </div>
      )}

      {/* Información del mozo */}
      <div className="pedido-mozo">
        <FaUser aria-hidden="true" />
        <span>Mozo: {pedido.nombreMozo || pedido.mozo?.nombre || 'Sin asignar'}</span>
      </div>

      {!soloLectura && pedido.estado === 'Pendiente' && (
        <button
          type="button"
          className="pedido-accion pedido-accion-iniciar"
          onClick={() => onIniciar(pedido._id)}
          disabled={actualizando}
        >
          {actualizando ? 'Iniciando preparación...' : 'Iniciar Preparación'}
        </button>
      )}
      {!soloLectura && pedido.estado === 'En Preparación' && (
        <button
          type="button"
          className="pedido-accion pedido-accion-finalizar"
          onClick={() => onFinalizar(pedido._id)}
          disabled={actualizando}
        >
          <FaCheck aria-hidden="true" />
          {actualizando ? 'Finalizando...' : 'Finalizar Pedido'}
        </button>
      )}
    </div>
  );
};

PedidoCard.propTypes = {
  pedido: PropTypes.shape({
    _id: PropTypes.string.isRequired,
    numeroPedido: PropTypes.string.isRequired,
    numeroMesa: PropTypes.number,
    tipoPedido: PropTypes.string,
    nombreMozo: PropTypes.string,
    mozo: PropTypes.shape({ nombre: PropTypes.string }),
    estado: PropTypes.string.isRequired,
    fechaCreacion: PropTypes.string.isRequired,
    productos: PropTypes.arrayOf(PropTypes.shape({
      cantidad: PropTypes.number.isRequired,
      nombre: PropTypes.string.isRequired,
      observaciones: PropTypes.string
    })).isRequired,
    observacionesGenerales: PropTypes.string
  }).isRequired,
  onIniciar: PropTypes.func.isRequired,
  onFinalizar: PropTypes.func.isRequired,
  actualizando: PropTypes.bool,
  soloLectura: PropTypes.bool,
};

export default PedidoCard;
