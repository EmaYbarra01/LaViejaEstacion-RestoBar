import { useCallback, useEffect, useState } from 'react';
import apiClient from '../api/apiClient';
import { formatCurrency } from '../utils/currencyFormatter';
import './ResumenDia.css';

const moneda = valor => `$ ${formatCurrency(Number(valor) || 0)}`;
const fechaLegible = fecha => {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
};

function ResumenDia() {
  const [resumen, setResumen] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const cargarResumen = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get('/reportes/resumen-diario', { withCredentials: true });
      setResumen(data);
    } catch (requestError) {
      console.error('Error al cargar el resumen del día:', requestError);
      setError('No se pudo cargar el resumen del día.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarResumen();
  }, [cargarResumen]);

  if (loading && !resumen) return <div className="daily-summary-state">Cargando resumen del día...</div>;
  if (error && !resumen) {
    return (
      <div className="daily-summary-state daily-summary-error" role="alert">
        <p>{error}</p>
        <button type="button" onClick={cargarResumen}>Reintentar</button>
      </div>
    );
  }
  if (!resumen) return <div className="daily-summary-state">No hay datos disponibles.</div>;

  const estadisticas = [
    { titulo: 'Vendido hoy', valor: moneda(resumen.ventasDelDia.total), detalle: `${resumen.ventasDelDia.cantidad} pedidos` },
    { titulo: 'Ticket promedio', valor: moneda(resumen.ventasDelDia.promedio), detalle: 'Por pedido cobrado' },
    { titulo: 'Mesas ocupadas', valor: `${resumen.mesas.ocupadas} / ${resumen.mesas.totales}`, detalle: `${moneda(resumen.mesas.importeAbierto)} abierto` },
    { titulo: 'Delivery en curso', valor: resumen.deliveryEnCurso, detalle: 'Pedidos a domicilio pendientes' },
    {
      titulo: 'Caja abierta',
      valor: resumen.cajaActiva ? moneda(resumen.cajaActiva.efectivoEnCaja) : 'Sin caja abierta',
      detalle: resumen.cajaActiva ? `${resumen.cajaActiva.turno} · ${resumen.cajaActiva.responsable}` : 'No hay un turno abierto'
    },
    { titulo: 'Reservas pendientes', valor: resumen.metricas.reservasHoy, detalle: 'Pendientes o confirmadas hoy' },
    { titulo: 'Vendido este mes', valor: moneda(resumen.ventasDelMes.total), detalle: `${resumen.ventasDelMes.cantidad} pedidos cobrados` },
    { titulo: 'Insumos bajo mínimo', valor: resumen.productosStockBajo, detalle: 'Productos con stock bajo' }
  ];

  return (
    <div className="daily-summary">
      <div className="daily-summary-heading">
        <div>
          <p>{fechaLegible(resumen.fecha)}</p>
        </div>
        <button type="button" onClick={cargarResumen} disabled={loading}>
          {loading ? 'Actualizando...' : 'Actualizar'}
        </button>
      </div>
      {error && <p className="daily-summary-refresh-error" role="alert">{error}</p>}

      <section className="daily-summary-cards" aria-label="Indicadores del día">
        {estadisticas.map(({ titulo, valor, detalle }) => (
          <article className="daily-summary-card" key={titulo}>
            <h3>{titulo}</h3>
            <strong>{valor}</strong>
            <p>{detalle}</p>
          </article>
        ))}
      </section>

      <section className="daily-summary-cash">
        <div>
          <h3>Caja de hoy</h3>
          <strong>{moneda(resumen.ventasDelDia.total)}</strong>
        </div>
        {(resumen.ventasPorMetodoPago || []).map(pago => (
          <div className="daily-summary-cash-method" key={pago.metodoPago}>
            <span>{pago.metodoPago}:</span>
            <strong>{moneda(pago.total)}</strong>
          </div>
        ))}
      </section>

      <div className="daily-summary-tables">
        <section className="daily-summary-section">
          <h3>Hoy por tipo de pedido</h3>
          <div className="daily-summary-table-wrap">
            <table>
              <thead><tr><th>Tipo</th><th>Pedidos</th><th>Total</th></tr></thead>
              <tbody>
                {resumen.ventasPorTipoPedido.length ? resumen.ventasPorTipoPedido.map(item => (
                  <tr key={item.tipo}>
                    <td>{item.tipo}</td><td>{item.cantidad}</td><td>{moneda(item.total)}</td>
                  </tr>
                )) : <tr><td colSpan="3">Todavía no hay pedidos cobrados.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="daily-summary-section daily-summary-products">
          <h3>Lo más pedido (últimos 30 días)</h3>
          <div className="daily-summary-table-wrap">
            <table>
              <thead><tr><th>Producto</th><th>Unidades</th><th>Total</th></tr></thead>
              <tbody>
                {resumen.productosMasVendidos.length ? resumen.productosMasVendidos.map(item => (
                  <tr key={item.id ?? item.nombre}>
                    <td>{item.nombre}</td><td>{item.cantidad}</td><td>{moneda(item.total)}</td>
                  </tr>
                )) : <tr><td colSpan="3">Todavía no hay ventas registradas.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="daily-summary-section">
          <h3>Ventas por mozo hoy</h3>
          <div className="daily-summary-table-wrap">
            <table>
              <thead><tr><th>Mozo</th><th>Pedidos</th><th>Total</th></tr></thead>
              <tbody>
                {resumen.ventasPorMozo.length ? resumen.ventasPorMozo.map(item => (
                  <tr key={item.id ?? item.nombre}>
                    <td>{item.nombre}</td><td>{item.cantidad}</td><td>{moneda(item.total)}</td>
                  </tr>
                )) : <tr><td colSpan="3">Todavía no hay ventas asignadas.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

export default ResumenDia;
