import test from 'node:test';
import assert from 'node:assert/strict';
import { fechaISO, fechaTexto, formatearEntradaFecha, mesPermitido } from './fechaManual.js';

test('permite editar meses válidos pero rechaza 00 y valores mayores a 12', () => {
  for (const mes of ['', '0', '1', '2', '01', '09', '10', '12']) {
    assert.equal(mesPermitido(mes), true, mes);
  }
  for (const mes of ['00', '13', '99', '123', 'ab']) {
    assert.equal(mesPermitido(mes), false, mes);
  }
});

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

