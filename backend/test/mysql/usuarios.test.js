import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../../src/database/mysql/pool.js';
import { actualizarEstadoUsuario } from '../../src/controllers/usuarios.controllers.js';

const invoke = async ({
  actorId,
  actorRole,
  targetId,
  targetRole,
  targetActive = 1,
  activo = false,
  admins = []
}) => {
  const calls = [];
  const target = {
    id: targetId,
    nombre: 'Usuario',
    apellido: 'Prueba',
    email: 'usuario@ejemplo.test',
    rol: targetRole,
    activo: targetActive,
  };
  const connection = {
    query: async () => [[]],
    execute: async (sql, params = []) => {
      calls.push({ sql, params });
      if (sql.includes('WHERE u.id = ? AND u.activo = TRUE')) {
        return [[{ rol: actorRole }]];
      }
      if (sql.includes('WHERE u.id = ? FOR UPDATE')) return [[target]];
      if (sql.includes("WHERE r.nombre = 'SuperAdministrador'")) {
        return [admins.map(id => ({ id }))];
      }
      if (sql.startsWith('UPDATE usuarios SET activo = ?')) {
        target.activo = params[0] ? 1 : 0;
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('WHERE u.id = ?')) return [[target]];
      throw new Error(`Consulta inesperada: ${sql}`);
    },
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
  };
  const originalGetConnection = pool.getConnection;
  pool.getConnection = async () => connection;
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await actualizarEstadoUsuario(
      { user: { id: actorId }, id: actorId, params: { id: String(targetId) }, body: { activo } },
      response
    );
  } finally {
    pool.getConnection = originalGetConnection;
  }
  return { response, calls };
};

test('el estado de usuarios respeta el rol, la cuenta propia y el último SuperAdministrador', async () => {
  const managerChange = await invoke({
    actorId: 1,
    actorRole: 'Gerente',
    targetId: 2,
    targetRole: 'Mozo',
  });
  assert.equal(managerChange.response.statusCode, 200);
  assert.equal(managerChange.response.body.usuario.activo, false);
  assert.ok(managerChange.calls.some(call => call.sql.startsWith('UPDATE usuarios SET activo = ?')));

  const reactivateUser = await invoke({
    actorId: 1,
    actorRole: 'SuperAdministrador',
    targetId: 2,
    targetRole: 'Mozo',
    targetActive: 0,
    activo: true,
  });
  assert.equal(reactivateUser.response.statusCode, 200);
  assert.equal(reactivateUser.response.body.usuario.activo, true);

  const managerAdminChange = await invoke({
    actorId: 1,
    actorRole: 'Gerente',
    targetId: 2,
    targetRole: 'SuperAdministrador',
  });
  assert.equal(managerAdminChange.response.statusCode, 403);
  assert.ok(!managerAdminChange.calls.some(call => call.sql.startsWith('UPDATE usuarios SET activo = ?')));

  const selfChange = await invoke({
    actorId: 2,
    actorRole: 'SuperAdministrador',
    targetId: 2,
    targetRole: 'SuperAdministrador',
    admins: [2, 3],
  });
  assert.equal(selfChange.response.statusCode, 409);

  const lastAdminChange = await invoke({
    actorId: 1,
    actorRole: 'SuperAdministrador',
    targetId: 2,
    targetRole: 'SuperAdministrador',
    admins: [2],
  });
  assert.equal(lastAdminChange.response.statusCode, 409);
  assert.ok(!lastAdminChange.calls.some(call => call.sql.startsWith('UPDATE usuarios SET activo = ?')));
});
