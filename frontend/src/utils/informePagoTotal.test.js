import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPayrollPeriods, getPeriodStatus, getReportFilename } from './informePagoTotal.js';
import { getSalarioEmpleado } from './salarioEmpleado.js';

test('arma períodos y suma movimientos parciales sin inventar fecha de registro histórica', () => {
  const employee = {
    _id: '7',
    usuario: { nombre: 'Ana', apellido: 'Pérez' },
    cargo: 'Mozo',
    salarioMensual: 1000000,
    fechaContratacion: '2026-01-15',
    activo: true,
    pagos: [
      { mes: 1, anio: 2026, monto: 200000, fechaPago: '2026-02-05', fechaRegistro: null },
      { mes: 1, anio: 2026, monto: 150000, fechaPago: '2026-02-15', fechaRegistro: '2026-02-15 12:00:00' }
    ]
  };

  const periods = buildPayrollPeriods([employee], '2026-02');

  assert.equal(periods.length, 2);
  assert.equal(periods[0].period, '2026-02');
  assert.equal(periods[0].status, 'Pendiente');
  assert.equal(periods[1].period, '2026-01');
  assert.equal(periods[1].paid, 350000);
  assert.equal(periods[1].balance, 650000);
  assert.equal(periods[1].status, 'Parcial');
  assert.equal(periods[1].movements[0].fechaRegistro, null);
});

test('usa el salario sugerido existente cuando el empleado no tiene salario mensual', () => {
  assert.equal(getSalarioEmpleado({ cargo: 'Mozo', salarioMensual: 0 }), 1050000);
  assert.equal(getSalarioEmpleado({ cargo: 'Desconocido', salarioMensual: 0 }), 0);
});

test('clasifica pagado, parcial, pendiente y salario sin base', () => {
  assert.equal(getPeriodStatus(100, 100), 'Pagado');
  assert.equal(getPeriodStatus(100, 30), 'Parcial');
  assert.equal(getPeriodStatus(100, 0), 'Pendiente');
  assert.equal(getPeriodStatus(null, 0), 'Sin base');
});

test('genera nombres de archivo del informe individual y general', () => {
  assert.equal(getReportFilename('individual', 'María López'), 'Informe de pago y María López');
  assert.equal(getReportFilename('general', 'María López'), 'Informe total');
  assert.equal(getReportFilename('individual', 'Ana / Pérez'), 'Informe de pago y Ana Pérez');
});
