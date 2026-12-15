import { pool } from './mysql/pool.js';
export async function verificarBaseMySQL(){
 const c=await pool.getConnection();
 try {
  await c.query("SET time_zone='+00:00'");
  const [rows]=await c.execute(`SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('usuarios','productos','pedidos','pagos_pedido','reservas','compras','cierres_caja','pedidos_publicos','empleados','asistencias','inasistencias','pagos_empleado','mensajes','recuperaciones_password','ventas','detalle_venta','migracion_mongo_ids')`);
  if(rows.length!==17)throw new Error('Base incompleta: ejecutá npm run db:mysql:migrate:final antes de iniciar');
  const [paymentColumns]=await c.execute(`SELECT column_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='pagos_empleado' AND column_name='fecha_registro'`);
  const [paymentIndexes]=await c.execute(`SELECT non_unique,GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',') columnas FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='pagos_empleado' GROUP BY index_name,non_unique`);
  const hasUniqueMonthlyPayment=paymentIndexes.some(index=>Number(index.non_unique)===0&&index.columnas==='empleado_id,mes,anio');
  if(!paymentColumns.length||hasUniqueMonthlyPayment)throw new Error('Falta la migración de pagos parciales de empleados: ejecutá npm run db:mysql:migrate:pagos-empleado');
  console.log('MySQL conectado. El servidor funciona sin MongoDB.');
 }finally{c.release();}
}
