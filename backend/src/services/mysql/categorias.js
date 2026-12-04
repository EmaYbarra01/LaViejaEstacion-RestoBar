export const CATEGORIAS_BEBIDAS = Object.freeze(['Bebidas', 'Bebidas Alcohólicas']);
const categoriasBebidas = new Set(
  CATEGORIAS_BEBIDAS.map((categoria) => categoria.toLocaleLowerCase('es-AR'))
);

export function esCategoriaBebida(categoria) {
  return categoriasBebidas.has(String(categoria ?? '').trim().toLocaleLowerCase('es-AR'));
}

export function esPedidoSoloBebidas(productos) {
  return Array.isArray(productos)
    && productos.length > 0
    && productos.every((producto) => esCategoriaBebida(producto.categoria));
}

export function filtrarPedidoParaCocina(pedido) {
  const productos = (Array.isArray(pedido?.productos) ? pedido.productos : [])
    .filter((item) => !esCategoriaBebida(item.producto?.categoria));

  return productos.length > 0 ? { ...pedido, productos } : null;
}
