import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {
  canjearTokenAccesoReservas,
  crearTokenAccesoReservas,
  verificarSesionReservasCliente
} from '../../src/middlewares/reservaCliente.middleware.js';

const originalSecret = process.env.JWT_SECRET_KEY;
process.env.JWT_SECRET_KEY = 'test-secret-for-reservation-access';
after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET_KEY;
  else process.env.JWT_SECRET_KEY = originalSecret;
});

const checkSession = token => {
  let status;
  let body;
  let continued = false;
  const request = { headers: { authorization: `Bearer ${token}` } };
  const response = {
    status(code) { status = code; return this; },
    json(value) { body = value; return this; }
  };
  verificarSesionReservasCliente(
    request,
    response,
    () => { continued = true; }
  );
  return { status, body, continued, email: request.reservaCliente?.email };
};

test('exchange link creates a short client session bound to the verified email', () => {
  const linkToken = crearTokenAccesoReservas('Cliente@ejemplo.com');
  const sessionToken = canjearTokenAccesoReservas(linkToken);
  const result = checkSession(sessionToken);

  assert.equal(result.continued, true);
  assert.equal(result.status, undefined);
  assert.equal(result.email, 'cliente@ejemplo.com');
});

test('employee JWTs and expired reservation links cannot establish a client session', () => {
  const employeeToken = jwt.sign({ usuarioId: 7, rol: 'Gerente' }, process.env.JWT_SECRET_KEY);
  const employeeResult = checkSession(employeeToken);
  assert.equal(employeeResult.continued, false);
  assert.equal(employeeResult.status, 403);

  const expiredLink = jwt.sign(
    { email: 'cliente@ejemplo.com', purpose: 'reservas-access-link' },
    process.env.JWT_SECRET_KEY,
    { expiresIn: -1 }
  );
  assert.throws(() => canjearTokenAccesoReservas(expiredLink), error => error.status === 401);
});
