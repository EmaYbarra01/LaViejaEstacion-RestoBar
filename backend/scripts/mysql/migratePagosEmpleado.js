import { connect } from './connection.js';
import { executeFile } from './sqlFile.js';

const db = await connect({ database: true });
try {
  await executeFile(db, new URL('../../database/mysql/009_pagos_empleado_movimientos.sql', import.meta.url));
  console.log('Pagos de empleados: movimientos parciales habilitados; pagos existentes conservados.');
} catch (error) {
  console.error('No se pudo aplicar la migración de pagos de empleados:', error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
