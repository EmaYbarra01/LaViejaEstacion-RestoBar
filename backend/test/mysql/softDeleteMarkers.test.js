import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  codigoQrVisible,
  detallePedidoActivoSql,
  mesaActiva,
  mesaActivaSql,
  MESA_INACTIVA_PREFIX,
  movimientoCajaActivoSql,
  MOVIMIENTO_CAJA_INACTIVO_PREFIX,
  PEDIDO_DETALLE_INACTIVO_DESDE,
} from '../../src/database/mysql/softDeleteMarkers.js';

test('mesa inactiva conserva y puede presentar el QR original', () => {
  const codigo = 'https://restobar.example/mesa/12';
  assert.equal(mesaActiva({ codigo_qr: codigo }), true);
  assert.equal(mesaActiva({ codigo_qr: `${MESA_INACTIVA_PREFIX}${codigo}` }), false);
  assert.equal(codigoQrVisible(`${MESA_INACTIVA_PREFIX}${codigo}`), codigo);
  assert.match(mesaActivaSql('m.'), /m\.codigo_qr/);
});

test('los filtros de baja distinguen renglones y movimientos activos sin columnas nuevas', () => {
  assert.equal(detallePedidoActivoSql('d.'), `d.orden < ${PEDIDO_DETALLE_INACTIVO_DESDE}`);
  assert.match(movimientoCajaActivoSql('m.'), /NOT EXISTS/);
  assert.ok(movimientoCajaActivoSql('m.').includes(MOVIMIENTO_CAJA_INACTIVO_PREFIX));
});
