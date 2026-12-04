import test from 'node:test';
import assert from 'node:assert/strict';
import { fechaISO, fechaTexto, formatearEntradaFecha } from './fechaManual.js';

test('separa día, mes y año al escribir o pegar dígitos', () => {
  assert.equal(formatearEntradaFecha('12'), '12');
  assert.equal(formatearEntradaFecha('120'), '12/0');
  assert.equal(formatearEntradaFecha('12032026'), '12/03/2026');
  assert.equal(formatearEntradaFecha('12/03/2026'), '12/03/2026');
});

test('interpreta fechas manuales y valida días reales y años bisiestos', () => {
  assert.equal(fechaISO('01/02/2026'), '2026-02-01');
  assert.equal(fechaISO('1/02/2026'), null);
  assert.equal(fechaISO('01022026'), '2026-02-01');
  assert.equal(fechaISO('29/02/2024'), '2024-02-29');
  assert.equal(fechaISO('29/02/2025'), null);
  assert.equal(fechaISO('31/04/2026'), null);
  assert.equal(fechaISO('01/01/0000'), null);
  assert.equal(fechaISO('01/01/202'), null);
  assert.equal(fechaTexto('2026-02-01'), '01/02/2026');
});

