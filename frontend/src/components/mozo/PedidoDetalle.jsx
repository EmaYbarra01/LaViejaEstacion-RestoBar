import EntregaPedido from '../EntregaPedido';
import { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { formatCurrency } from '../../utils/currencyFormatter';
import './PedidoDetalle.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const PedidoDetalle = ({ pedido, productos = [], onClose, isReadOnly = false }) => {
  const [pedidoActual, setPedidoActual] = useState(pedido);
  const [loading, setLoading] = useState(false);
  const pedidoGuardado = Boolean(pedidoActual._id || pedidoActual.id);
  const puedeEditarPedido = !pedidoGuardado && !isReadOnly && pedidoActual.estado === 'Pendiente';

  useEffect(() => {
    setPedidoActual(pedido);
  }, [pedido]);

  const normalizarPedido = (responseData) => responseData?.pedido || responseData;

  const normalizarCategoria = (categoria = '') => {
    const texto = String(categoria).trim().toLowerCase();

    if (texto.includes('alcohol')) return 'Bebidas alcohólicas';
    if (texto.includes('beb')) return 'Bebidas';
    if (
      texto.includes('post') ||
      texto.includes('helad') ||
      texto.includes('dulc')
    ) return 'Postres';
    if (
      texto.includes('comida') ||
      texto.includes('plato') ||
      texto.includes('hamburg') ||
      texto.includes('pizza') ||
      texto.includes('empanad') ||
      texto.includes('sandwich') ||
      texto.includes('sándwich')
    ) return 'Comidas';
    return 'Otros';
  };

  const actualizarCantidad = async (productoId, nuevaCantidad) => {
    if (!puedeEditarPedido) return;
    if (nuevaCantidad < 1) return;
    
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      
      const productosActualizados = pedidoActual.productos.map(item => {
        const id = item.producto?._id || item.producto;
        return {
          producto: id,
          nombre: item.nombre,
          cantidad: id === productoId ? nuevaCantidad : item.cantidad,
          precioUnitario: item.precioUnitario,
          observaciones: item.observaciones || ''
        };
      });

      const response = await axios.put(
        `${API_URL}/pedidos/${pedidoActual._id}`,
        { productos: productosActualizados },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      setPedidoActual(normalizarPedido(response.data));
    } catch (error) {
      console.error('Error al actualizar cantidad:', error);
      Swal.fire({
        title: 'Error',
        text: error.response?.data?.mensaje || 'Error al actualizar la cantidad',
        icon: 'error',
        confirmButtonText: 'Aceptar'
      });
    } finally {
      setLoading(false);
    }
  };

  const eliminarProducto = async (productoId) => {
    if (!puedeEditarPedido) return;

    const itemSeleccionado = pedidoActual.productos.find(
      (item) => (item.producto?._id || item.producto) === productoId
    );
    
    const result = await Swal.fire({
      title: '¿Eliminar producto?',
      html: `
        <div style="text-align:left;line-height:1.6">
          <p>¿Estás seguro de eliminar este producto del pedido?</p>
          <p><strong>Total actual:</strong> ${formatCurrency(pedidoActual.total) || '0,00'}</p>
          <p><strong>Monto del item:</strong> ${formatCurrency(itemSeleccionado ? itemSeleccionado.precioUnitario * itemSeleccionado.cantidad : 0)}</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6'
    });
    
    if (!result.isConfirmed) return;

    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      
      const productosActualizados = pedidoActual.productos
        .filter((item) => (item.producto?._id || item.producto?.id || item.producto) !== productoId)
        .map((item) => ({
          producto: item.producto?._id || item.producto?.id || item.producto,
          nombre: item.nombre,
          cantidad: item.cantidad,
          precioUnitario: item.precioUnitario,
          observaciones: item.observaciones || ''
        }));

      if (productosActualizados.length === 0) {
        Swal.fire({
          title: 'No permitido',
          text: 'No se puede eliminar el último producto. Cancela el pedido completo.',
          icon: 'warning',
          confirmButtonText: 'Entendido'
        });
        return;
      }

      const response = await axios.put(
        `${API_URL}/pedidos/${pedidoActual._id}`,
        { productos: productosActualizados },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      setPedidoActual(normalizarPedido(response.data));
    } catch (error) {
      console.error('Error al eliminar producto:', error);
      Swal.fire({
        title: 'Error',
        text: error.response?.data?.mensaje || 'Error al eliminar el producto',
        icon: 'error',
        confirmButtonText: 'Aceptar'
      });
    } finally {
      setLoading(false);
    }
  };

  const editarObservacionProducto = async (productoId) => {
    if (!puedeEditarPedido) return;

    const itemSeleccionado = pedidoActual.productos.find(
      (item) => (item.producto?._id || item.producto) === productoId
    );

    if (!itemSeleccionado) return;

    const { value: observacionNueva } = await Swal.fire({
      title: 'Editar pedido',
      text: 'Agregá o cambiá la observación de este plato',
      input: 'textarea',
      inputLabel: itemSeleccionado.nombre,
      inputValue: itemSeleccionado.observaciones || '',
      inputPlaceholder: 'Ej: sin cebolla, punto medio, salsa aparte...',
      showCancelButton: true,
      confirmButtonText: 'Guardar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#3085d6',
      inputAttributes: {
        rows: 4
      }
    });

    if (observacionNueva === undefined) return;

    try {
      setLoading(true);
      const token = localStorage.getItem('token');

      const productosActualizados = pedidoActual.productos.map((item) => {
        if ((item.producto?._id || item.producto) === productoId) {
          return {
            producto: item.producto?._id || item.producto,
            nombre: item.nombre,
            cantidad: item.cantidad,
            precioUnitario: item.precioUnitario,
            observaciones: observacionNueva.trim()
          };
        }

        return {
          producto: item.producto?._id || item.producto,
          nombre: item.nombre,
          cantidad: item.cantidad,
          precioUnitario: item.precioUnitario,
          observaciones: item.observaciones || ''
        };
      });

      const response = await axios.put(
        `${API_URL}/pedidos/${pedidoActual._id}`,
        { productos: productosActualizados },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      setPedidoActual(normalizarPedido(response.data));
      await Swal.fire({
        title: 'Pedido actualizado',
        text: 'La observación se guardó correctamente',
        icon: 'success',
        confirmButtonText: 'Aceptar',
        timer: 1500
      });
    } catch (error) {
      console.error('Error al editar la observación:', error);
      Swal.fire({
        title: 'Error',
        text: error.response?.data?.mensaje || 'No se pudo guardar la observación',
        icon: 'error',
        confirmButtonText: 'Aceptar'
      });
    } finally {
      setLoading(false);
    }
  };

  const cambiarEstado = async (nuevoEstado) => {
    if (isReadOnly) {
      Swal.fire({
        title: 'Modo Supervisión',
        text: 'No puedes modificar pedidos en modo solo lectura',
        icon: 'info',
        confirmButtonText: 'Entendido'
      });
      return;
    }
    
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      
      const response = await axios.patch(
        `${API_URL}/pedidos/${pedidoActual._id}/estado`,
        { estado: nuevoEstado },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      setPedidoActual(normalizarPedido(response.data));
      Swal.fire({
        title: '¡Éxito!',
        text: `Pedido ${nuevoEstado} correctamente`,
        icon: 'success',
        confirmButtonText: 'Aceptar',
        timer: 2000
      });
    } catch (error) {
      console.error('Error al cambiar estado:', error);
      Swal.fire({
        title: 'Error',
        text: error.response?.data?.mensaje || 'Error al cambiar el estado del pedido',
        icon: 'error',
        confirmButtonText: 'Aceptar'
      });
    } finally {
      setLoading(false);
    }
  };

  const marcarComoEntregado = async () => {
    try {
      await cambiarEstado('Entregado');
      // Cerrar el modal después de marcar como entregado
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (error) {
      console.error('Error al marcar como entregado:', error);
    }
  };
  
  const imprimirCuenta = () => {
    const ventana = window.open('', '_blank', 'width=420,height=700');

    if (!ventana) {
      Swal.fire({
        title: 'No se pudo abrir la impresión',
        text: 'Permití las ventanas emergentes para imprimir la cuenta.',
        icon: 'warning',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const productosHtml = (pedidoActual.productos || []).map((item) => `
      <tr>
        <td>${escapeHtml(item.cantidad)}</td>
        <td>
          ${escapeHtml(item.nombre)}
          ${item.observaciones ? `<small>${escapeHtml(item.observaciones)}</small>` : ''}
        </td>
        <td>$${escapeHtml(formatCurrency(item.precioUnitario))}</td>
        <td>$${escapeHtml(formatCurrency(item.precioUnitario * item.cantidad))}</td>
      </tr>
    `).join('');
    const fecha = pedidoActual.fechaCreacion
      ? new Date(pedidoActual.fechaCreacion).toLocaleString('es-AR')
      : new Date().toLocaleString('es-AR');

    ventana.document.open();
    ventana.document.write(`
      <!doctype html>
      <html lang="es">
        <head>
          <meta charset="utf-8">
          <title>Cuenta - Pedido ${escapeHtml(pedidoActual.numeroPedido || pedidoActual._id)}</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            * { box-sizing: border-box; }
            body { width: 72mm; margin: 0 auto; color: #111; font: 12px Arial, sans-serif; }
            h1, p { margin: 0; }
            header, footer { text-align: center; }
            header { margin-bottom: 12px; }
            h1 { font-size: 18px; }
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
            footer { margin-top: 14px; font-size: 10px; }
          </style>
        </head>
        <body>
          <header>
            <h1>La Vieja Estación</h1>
            <p class="subtitulo">Resto-Bar · Cuenta</p>
          </header>
          <div class="separador"></div>
          <div class="datos">
            <p><strong>Pedido:</strong> ${escapeHtml(pedidoActual.numeroPedido || pedidoActual._id)}</p>
            <p><strong>${pedidoActual.tipoPedido === 'Local' ? 'Mesa' : 'Servicio'}:</strong> ${escapeHtml(pedidoActual.tipoPedido === 'Domicilio' ? 'Domicilio' : pedidoActual.tipoPedido === 'Para llevar' ? 'Para llevar' : pedidoActual.numeroMesa || 'S/N')}</p>
            <p><strong>Mozo:</strong> ${escapeHtml(pedidoActual.nombreMozo || pedidoActual.mozo?.nombre || 'Sin mozo')}</p>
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
          <p class="total"><span>Total</span><span>$${escapeHtml(formatCurrency(pedidoActual.total))}</span></p>
          <footer>
            <div class="separador"></div>
            <p>Pre-cuenta - No representa un pago</p>
            <p>¡Gracias por su visita!</p>
          </footer>
        </body>
      </html>
    `);
    ventana.document.close();
    ventana.focus();
    ventana.print();
  };
  
  const agregarItem = async () => {
    if (!puedeEditarPedido) return;

    const productosDisponibles = productos.filter((producto) => producto.disponible !== false);

    if (productosDisponibles.length === 0) {
      Swal.fire({
        title: 'Sin productos',
        text: 'No hay productos disponibles para agregar',
        icon: 'info',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    const ordenCategorias = ['Bebidas', 'Bebidas alcohólicas', 'Comidas', 'Postres', 'Otros'];
    const opciones = ordenCategorias
      .map((categoria) => {
        const productosCategoria = productosDisponibles.filter(
          (producto) => normalizarCategoria(producto.categoria) === categoria
        );
        if (productosCategoria.length === 0) return '';

        const opcionesCategoria = productosCategoria
          .map((producto) => (
            `<option value="${producto._id}">${producto.nombre} - ${formatCurrency(Number(producto.precio || 0))}</option>`
          ))
          .join('');

        return `<optgroup label="${categoria}">${opcionesCategoria}</optgroup>`;
      })
      .join('');

    const { value } = await Swal.fire({
      title: 'Agregar item',
      html: `
        <div style="display:grid;gap:12px;text-align:left">
          <label style="display:grid;gap:6px">
            <span>Producto</span>
            <select id="swal-producto" class="swal2-input" style="margin:0">${opciones}</select>
          </label>
          <label style="display:grid;gap:6px">
            <span>Cantidad</span>
            <input id="swal-cantidad" type="number" min="1" value="1" class="swal2-input" style="margin:0" />
          </label>
          <label style="display:grid;gap:6px">
            <span>Observaciones</span>
            <input id="swal-observaciones" type="text" class="swal2-input" style="margin:0" placeholder="Opcional" />
          </label>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Agregar',
      cancelButtonText: 'Cancelar',
      focusConfirm: false,
      preConfirm: () => {
        const productoId = document.getElementById('swal-producto')?.value;
        const cantidad = Number(document.getElementById('swal-cantidad')?.value || 1);
        const observaciones = document.getElementById('swal-observaciones')?.value || '';

        if (!productoId || Number.isNaN(cantidad) || cantidad < 1) {
          Swal.showValidationMessage('Selecciona un producto y una cantidad válida');
          return null;
        }

        return { productoId, cantidad, observaciones };
      }
    });

    if (!value) return;

    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const productoSeleccionado = productosDisponibles.find((producto) => producto._id === value.productoId);

      const productosActualizados = [
        ...(pedidoActual.productos || []).map((item) => ({
          producto: item.producto?._id || item.producto,
          nombre: item.nombre,
          cantidad: item.cantidad,
          precioUnitario: item.precioUnitario,
          observaciones: item.observaciones || ''
        })),
        {
          producto: productoSeleccionado._id,
          nombre: productoSeleccionado.nombre,
          cantidad: value.cantidad,
          precioUnitario: productoSeleccionado.precio,
          observaciones: value.observaciones
        }
      ];

      const response = await axios.put(
        `${API_URL}/pedidos/${pedidoActual._id}`,
        { productos: productosActualizados },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      setPedidoActual(normalizarPedido(response.data));
      await Swal.fire({
        title: 'Item agregado',
        text: 'El pedido se actualizó correctamente',
        icon: 'success',
        confirmButtonText: 'Aceptar',
        timer: 1600
      });
    } catch (error) {
      console.error('Error al agregar item:', error);
      Swal.fire({
        title: 'Error',
        text: error.response?.data?.mensaje || 'No se pudo agregar el item',
        icon: 'error',
        confirmButtonText: 'Aceptar'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content pedido-detalle" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="detalle-header">
          <button className="btn-back" onClick={onClose}>
            ←
          </button>
          <div className="detalle-header-titulo">
            <h2>{pedidoActual.tipoPedido === 'Domicilio'
              ? 'Domicilio'
              : pedidoActual.tipoPedido === 'Para llevar'
                ? 'Para llevar'
                : `Mesa ${pedidoActual.numeroMesa || 'S/N'}`}</h2>
            <div className="detalle-header-meta">
              <span className={`detalle-badge estado-${String(pedidoActual.estado || '').toLowerCase().replace(/\s+/g, '-')}`}>
                {pedidoActual.estado || 'Pendiente'}
              </span>
              <span className="detalle-meta-item">👤 {pedidoActual.nombreMozo || pedidoActual.mozo?.nombre || 'Sin mozo'}</span>
              <span className="detalle-meta-item">
                📅 {pedidoActual.fechaCreacion
                  ? new Date(pedidoActual.fechaCreacion).toLocaleString('es-AR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  : 'Sin fecha'}
              </span>
            </div>
          </div>
          <button className="btn-close" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Resumen financiero */}
        <EntregaPedido pedido={pedidoActual} />
        {pedidoGuardado && (
          <p className="pedido-inmutable-aviso">
            Los pedidos cargados ya no se pueden modificar.
          </p>
        )}
      <div className="resumen-financiero">
          <div className="resumen-item total">
            <span className="label">Total</span>
             <span className="valor">${formatCurrency(pedidoActual.total) || '0,00'}</span>
            <button className="btn-info">?</button>
          </div>
          
          {pedidoActual.descuento && pedidoActual.descuento.monto > 0 && (
            <>
              <div className="resumen-item">
                <span className="label">Cargo por servicio</span>
                <span className="valor">${formatCurrency(pedidoActual.descuento.monto)}</span>
              </div>
              <div className="resumen-item">
                <span className="label">{pedidoActual.descuento.motivo || 'Descuento'}</span>
                <span className="valor">${formatCurrency(pedidoActual.descuento.monto)}</span>
              </div>
            </>
          )}
        </div>

        {/* Lista de productos */}
        <div className="productos-lista">
          {pedidoActual.productos && pedidoActual.productos.map((item, index) => (
            <div className="producto-item producto-item-detalle" key={item.producto?._id || index}>
              <div className="producto-header">
                <h3 className="producto-nombre">
                  {!puedeEditarPedido && `${item.cantidad}x `}
                  {item.nombre}
                </h3>
                <span className="producto-precio">
                  ${formatCurrency(item.precioUnitario * item.cantidad)}
                </span>
              </div>

              {/* Variaciones si existen */}
              {item.observaciones && (
                <div className="producto-variaciones">
                  <p><strong>Observaciones:</strong></p>
                  <p>{item.observaciones}</p>
                </div>
              )}

              {/* Controles de cantidad */}
              {puedeEditarPedido && (
                <div className="producto-controles">
                  <div className="cantidad-controles">
                    <button
                      className="btn-cantidad"
                      onClick={() => actualizarCantidad(item.producto?._id || item.producto, item.cantidad - 1)}
                      disabled={loading || item.cantidad <= 1}
                    >
                      -1
                    </button>
                    <span className="cantidad">{item.cantidad}</span>
                    <button
                      className="btn-cantidad"
                      onClick={() => actualizarCantidad(item.producto?._id || item.producto, item.cantidad + 1)}
                      disabled={loading}
                    >
                      +1
                    </button>
                  </div>

                  <div className="acciones-producto">
                    <button
                      className="btn-accion btn-editar-observacion"
                      title="Editar pedido"
                      onClick={() => editarObservacionProducto(item.producto?._id || item.producto)}
                      disabled={loading}
                    >
                      Editar
                    </button>
                    <button
                      className="btn-accion btn-eliminar"
                      title="Eliminar"
                      onClick={() => eliminarProducto(item.producto?._id || item.producto)}
                      disabled={loading}
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Footer con acciones */}
        {pedidoActual.estado !== 'Cobrado' && (
          <div className="detalle-footer">
            {pedidoActual.estado !== 'Entregado' && (
              <>
                {pedidoActual.estado === 'Listo' && pedidoActual.tipoPedido === 'Local' && (
                  <button className="footer-btn" onClick={marcarComoEntregado} disabled={isReadOnly || loading}>
                    <span className="btn-icon">✓</span>
                    <span>Entregar pedido</span>
                  </button>
                )}

                {puedeEditarPedido && (
                  <button className="footer-btn" onClick={agregarItem} disabled={loading}>
                    <span className="btn-icon">+</span>
                    <span>Agregar Item</span>
                  </button>
                )}
              </>
            )}

            <button className="footer-btn" onClick={imprimirCuenta}>
              <span className="btn-icon">🧾</span>
              <span>Cuenta</span>
            </button>
          </div>
        )}

        {/* Loading overlay */}
        {loading && (
          <div className="loading-overlay">
            <div className="spinner"></div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PedidoDetalle;
