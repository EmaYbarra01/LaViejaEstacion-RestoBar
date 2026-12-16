export const MESA_INACTIVA_PREFIX = '__LVE_MESA_INACTIVA__:';
export const MOVIMIENTO_CAJA_INACTIVO_PREFIX = '__LVE_ANULADO_MOVIMIENTO_CAJA__:';
export const PEDIDO_DETALLE_INACTIVO_DESDE = 4000000000;

export const mesaActivaSql = (alias = '') =>
  `LEFT(${alias}codigo_qr, ${MESA_INACTIVA_PREFIX.length}) <> '${MESA_INACTIVA_PREFIX}'`;

export const movimientoCajaActivoSql = (alias = '') => {
  const columna = nombre => `${alias}${nombre}`;
  return `LEFT(${columna('comprobante')}, ${MOVIMIENTO_CAJA_INACTIVO_PREFIX.length}) <> '${MOVIMIENTO_CAJA_INACTIVO_PREFIX}'
    AND NOT EXISTS (SELECT 1 FROM movimientos_caja baja
      WHERE baja.cierre_id=${columna('cierre_id')}
        AND baja.comprobante=CONCAT('${MOVIMIENTO_CAJA_INACTIVO_PREFIX}', ${columna('id')}))`;
};

export const detallePedidoActivoSql = (alias = '') =>
  `${alias}orden < ${PEDIDO_DETALLE_INACTIVO_DESDE}`;

export const mesaActiva = mesa =>
  typeof mesa?.codigo_qr === 'string' && !mesa.codigo_qr.startsWith(MESA_INACTIVA_PREFIX);

export const codigoQrVisible = codigo =>
  typeof codigo === 'string' && codigo.startsWith(MESA_INACTIVA_PREFIX)
    ? codigo.slice(MESA_INACTIVA_PREFIX.length)
    : codigo;
