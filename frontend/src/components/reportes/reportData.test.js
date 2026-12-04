import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatReportValue, reportRows } from './reportData.js';

test('los reportes extraen las filas y conservan valores cero', () => {
  assert.deepEqual(reportRows({ productos: [{ id: 1, nombre: 'Agua', stock: 0 }] }), [
    { nombre: 'Agua', stock: '0' }
  ]);
  assert.deepEqual(reportRows({ data: [] }), []);
  assert.equal(formatReportValue(null), 'Sin datos');
  assert.equal(formatReportValue({ numero: 1 }), '{"numero":1}');
  assert.throws(() => reportRows(null), /formato inválido/);
});

test('formatea montos de reportes sin alterar las métricas de cantidad', () => {
  assert.deepEqual(reportRows({
    productos: [{ precio: 10500.25, stock: 3, totalVentas: 21000 }]
  }), [
    { precio: '10.500,25', stock: '3', totalVentas: '21.000,00' }
  ]);
  assert.equal(formatReportValue(1500.5, 'balanceGeneral'), '1.500,50');
  assert.equal(formatReportValue(1500, 'cantidadPedidos'), '1500');
});
