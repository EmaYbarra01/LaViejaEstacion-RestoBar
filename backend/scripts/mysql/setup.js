import { connect } from './connection.js';
import { executeFile } from './sqlFile.js';
import { instalarHistorialEmpleados } from './historialEmpleados.js';

const connection = await connect();
try {
  const [[server]] = await connection.query('SELECT VERSION() version');
  if (!/^8\./.test(server.version)) throw new Error(`Se requiere MySQL 8; servidor: ${server.version}`);
  const [[existing]] = await connection.query("SELECT COUNT(*) cantidad FROM information_schema.tables WHERE table_schema='la_vieja_estacion'");
  if (existing.cantidad) throw new Error('la_vieja_estacion ya contiene tablas. No se sobrescribe: ejecutá db:mysql:check para revisarla.');
  for (const file of ['001_schema.sql', '002_integridad.sql', '003_datos_iniciales.sql', '005_compras_pagos.sql', '006_pedidos_publicos.sql', '007_modulos_restantes.sql', '009_pagos_empleado_movimientos.sql', '010_pedidos_para_llevar.sql', '011_distribucion_mesas.sql']) {
    await executeFile(connection, new URL(`../../database/mysql/${file}`, import.meta.url));
    console.log(`OK ${file}`);
  }
  await instalarHistorialEmpleados(connection);
  const [incidents] = await connection.query('SELECT * FROM v_incidencias_integridad');
  if (incidents.length) throw new Error(`Incidencias: ${JSON.stringify(incidents)}`);
  console.log(`Base creada y verificada en MySQL ${server.version}. MongoDB permanece sin cambios.`);
} catch (error) {
  await connection.rollback();
  console.error(error.message);
  console.error('No se borraron bases. Si falló el esquema, revisá las tablas creadas antes de volver a ejecutar.');
  process.exitCode = 1;
} finally { await connection.end(); }
