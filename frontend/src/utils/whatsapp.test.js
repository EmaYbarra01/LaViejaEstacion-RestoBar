import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  crearEnlaceConfirmacionWhatsApp,
  normalizarTelefonoWhatsApp
} from './whatsapp.js';

test('normaliza celulares argentinos locales e internacionales, quitando 0 y 15', () => {
  assert.equal(normalizarTelefonoWhatsApp('3811234567'), '5493811234567');
  assert.equal(normalizarTelefonoWhatsApp('0381 15 1234567'), '5493811234567');
  assert.equal(normalizarTelefonoWhatsApp('+54 9 381 123-4567'), '5493811234567');
  assert.equal(normalizarTelefonoWhatsApp('+54 381 15 1234567'), '5493811234567');
});

test('rechaza números vacíos, incompletos o ambiguos', () => {
  assert.throws(() => normalizarTelefonoWhatsApp(''), /vacío/);
  assert.throws(() => normalizarTelefonoWhatsApp('123456789'), /código de área/);
  assert.throws(() => normalizarTelefonoWhatsApp('38115151234567'), /código de área/);
});

test('crea el enlace de click-to-chat con el mensaje personalizado codificado', () => {
  const enlace = crearEnlaceConfirmacionWhatsApp({
    cliente: 'Ana López',
    telefono: '3811234567',
    fecha: '2026-12-02',
    hora: '20:30',
    comensales: 4,
    mesa: { numero: 7 }
  }, () => '02/12/2026');
  const url = new URL(enlace);
  const mensaje = url.searchParams.get('text');

  assert.equal(url.origin + url.pathname, 'https://api.whatsapp.com/send');
  assert.equal(url.searchParams.get('phone'), '5493811234567');
  assert.match(mensaje, /🍽️ La Vieja Estación RestoBar/);
  assert.match(mensaje, /Hola, Ana López\./);
  assert.match(mensaje, /✅ Tu reserva ha sido confirmada\./);
  assert.match(mensaje, /📅 Fecha: 02\/12\/2026/);
  assert.match(mensaje, /🕐 Hora: 20:30/);
  assert.match(mensaje, /👥 Comensales: 4 personas/);
  assert.match(mensaje, /🪑 Mesa: Mesa 7/);
  assert.ok(enlace.includes(encodeURIComponent(mensaje)));
  assert.ok(!enlace.includes('%EF%BF%BD'));
});
