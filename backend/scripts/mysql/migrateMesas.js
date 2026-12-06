import { connect } from './connection.js';
import { executeFile } from './sqlFile.js';

const db = await connect({ database: true });
try {
  await executeFile(db, new URL('../../database/mysql/011_distribucion_mesas.sql', import.meta.url));
  console.log('Distribución de mesas 1–16 aplicada.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
