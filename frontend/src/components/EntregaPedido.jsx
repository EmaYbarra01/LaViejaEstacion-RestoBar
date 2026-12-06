// Información de contacto y entrega visible para quienes gestionan el pedido.
const EntregaPedido = ({ pedido }) => {
  if (!pedido?.cliente) return null;
  const modalidad = pedido.tipoPedido === 'Domicilio'
    ? 'Entrega a domicilio'
    : pedido.tipoPedido === 'Para llevar'
      ? 'Retiro en el local'
      : `Pedido del menú · Mesa ${pedido.numeroMesa}`;
  return (
    <section className="entrega-pedido">
      <strong>{modalidad}</strong>
      <p><span>Cliente:</span> {pedido.cliente.nombre} · <span>Teléfono:</span> {pedido.cliente.telefono}</p>
      {pedido.tipoPedido === 'Domicilio' && <p><span>Dirección:</span> {pedido.cliente.direccion}</p>}
      {pedido.cliente.referencia && <p><span>Referencia:</span> {pedido.cliente.referencia}</p>}
      {pedido.metodoPagoSolicitado && <p><span>Medio de pago:</span> {pedido.metodoPagoSolicitado}</p>}
    </section>
  );
};
export default EntregaPedido;
