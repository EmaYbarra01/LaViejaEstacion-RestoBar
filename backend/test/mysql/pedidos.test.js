import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from '../../scripts/mysql/connection.js';
import { pedidoService } from '../../src/services/mysql/pedidos.js';

const enabled=process.env.MYSQL_TESTS==='1';
let db,service;
before(async()=>{
 if(!enabled)return;
 db=await connect({database:true});
 // Los servicios usan una transacción real dentro del SAVEPOINT de cada caso.
 // La transacción exterior permite revertir todos los datos al finalizar.
 const scoped={
  query:(...args)=>db.query(...args),execute:(...args)=>db.execute(...args),
  beginTransaction:()=>db.query('SAVEPOINT servicio'),
  commit:()=>db.query('RELEASE SAVEPOINT servicio'),
  rollback:async()=>{await db.query('ROLLBACK TO SAVEPOINT servicio');await db.query('RELEASE SAVEPOINT servicio');},
  release:()=>{},
 };
 service=pedidoService({getConnection:async()=>scoped});
});
after(async()=>{if(db)await db.end();});
const scenario=(name,fn)=>test(name,{skip:!enabled},async()=>{
 await db.beginTransaction();
 try{await fn();}finally{await db.rollback();}
});
test('no se pueden modificar pedidos guardados de mesa ni de domicilio',async()=>{
 for(const mesaId of [1,null]){
  const connection={
   query:async()=>[],
   execute:async(sql)=>{
    if(sql.includes('FROM usuarios'))return [[{id:3,rol:'Mozo'}]];
    if(sql.includes('LEFT JOIN pedidos_publicos'))return [[{mesa_id:mesaId,tipo_pedido:null}]];
    if(sql.startsWith('SELECT id FROM mesas'))return [[{id:mesaId}]];
    if(sql==='SELECT * FROM pedidos WHERE id=? FOR UPDATE')return [[{id:42,mesa_id:mesaId,estado:'Pendiente',mozo_id:3}]];
    throw new Error(`Consulta inesperada: ${sql}`);
   },
   beginTransaction:async()=>{},
   commit:async()=>{},
   rollback:async()=>{},
   release:()=>{}
  };
  const lockedService=pedidoService({getConnection:async()=>connection});
  await assert.rejects(
   lockedService.actualizar({id:42,usuario:3,productos:[{producto:1,cantidad:2}]}),
   error=>error.status===409 && /no se pueden modificar/i.test(error.message)
  );
 }
});
test('la entrega se autoriza según la modalidad y el estado del pedido',async()=>{
 const createLockedService=(rol,mesaId,tipoPedido,estado='Listo',categorias=['Bebidas'])=>{
 const calls=[];
 const connection={
  query:async()=>[],
  execute:async(sql)=>{
   calls.push(sql);
   if(sql.includes('FROM usuarios'))return [[{id:rol==='Cajero'?4:3,rol}]];
   if(sql.includes('LEFT JOIN pedidos_publicos'))return [[{mesa_id:mesaId,tipo_pedido:tipoPedido}]];
   if(sql.startsWith('SELECT id FROM mesas'))return [[{id:mesaId}]];
   if(sql==='SELECT * FROM pedidos WHERE id=? FOR UPDATE')return [[{id:42,mesa_id:mesaId,estado,mozo_id:3}]];
   if(sql.includes('FROM detalle_pedido'))return [categorias.map(categoria=>({categoria}))];
   if(sql.startsWith('UPDATE pedidos SET estado=')||sql.startsWith('INSERT INTO historial_estados_pedido'))return [{affectedRows:1}];
   throw new Error(`Consulta inesperada: ${sql}`);
  },
  beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{}
 };
 return {service:pedidoService({getConnection:async()=>connection}),calls};
 };
 const mesaCashier=createLockedService('Cajero',1,null);
 await assert.rejects(mesaCashier.service.cambiarEstado({id:42,usuario:4,estado:'Entregado'}),error=>error.status===403);
 assert.ok(!mesaCashier.calls.some(sql=>sql.startsWith('UPDATE pedidos SET estado=')));
 const externalWaiter=createLockedService('Mozo',null,'Domicilio');
 await assert.rejects(externalWaiter.service.cambiarEstado({id:42,usuario:3,estado:'Entregado'}),error=>error.status===403);
 const externalCashier=createLockedService('Cajero',null,'Para llevar');
 await externalCashier.service.cambiarEstado({id:42,usuario:4,estado:'Entregado'});
 assert.ok(externalCashier.calls.some(sql=>sql.startsWith('UPDATE pedidos SET estado=')));
 const bebidasPendientes=createLockedService('Cajero',null,'Domicilio','Pendiente');
 await bebidasPendientes.service.cambiarEstado({id:42,usuario:4,estado:'Entregado'});
 assert.equal(bebidasPendientes.calls.filter(sql=>sql.startsWith('UPDATE pedidos SET estado=')).length,2);
 const comidaPendiente=createLockedService('Cajero',null,'Domicilio','Pendiente',['Comidas']);
 await assert.rejects(comidaPendiente.service.cambiarEstado({id:42,usuario:4,estado:'Entregado'}),/debe estar en Listo/);
 assert.ok(!comidaPendiente.calls.some(sql=>sql.startsWith('UPDATE pedidos SET estado=')));
});
scenario('flujo SQL completo: crear, cocina, entregar y cobrar con descuento y vuelto',async()=>{
 const [[before]]=await db.query('SELECT stock FROM productos WHERE id=2');
 const {id}=await service.crear({mesa:1,usuario:3,productos:[{producto:2,cantidad:2}]});
 const [[created]]=await db.query('SELECT * FROM pedidos WHERE id=?',[id]);
 assert.equal(created.subtotal,34000);
 await service.cambiarEstado({id,usuario:5,estado:'En Preparación'});
 await service.cambiarEstado({id,usuario:5,estado:'Listo'});
 await service.cambiarEstado({id,usuario:3,estado:'Entregado'});
 await service.cobrar({id,usuario:4,metodoPago:'Efectivo',montoPagado:'32000'});
 const [[paid]]=await db.query('SELECT * FROM pagos_pedido WHERE pedido_id=?',[id]);
 assert.equal(paid.monto_aplicado,30600);
 assert.equal(paid.cambio,1400);
 const [[after]]=await db.query('SELECT stock FROM productos WHERE id=2');
 assert.equal(after.stock,before.stock-2);
 const [[table]]=await db.query('SELECT estado FROM mesas WHERE id=1');
 assert.equal(table.estado,'Libre');
 const [history]=await db.query('SELECT estado FROM historial_estados_pedido WHERE pedido_id=? ORDER BY id',[id]);
 assert.deepEqual(history.map(r=>r.estado),['Pendiente','En Preparación','Listo','Entregado','Cobrado']);
 await assert.rejects(service.cobrar({id,usuario:4,metodoPago:'Efectivo',montoPagado:15000}));
});
scenario('pedido solo de bebidas queda listo fuera de Cocina y puede entregarse y cobrarse',async()=>{
 const {id}=await service.crear({mesa:1,usuario:3,productos:[{producto:1,cantidad:1}]});
 const [[pedido]]=await db.query('SELECT estado,estado_cocina,fecha_listo FROM pedidos WHERE id=?',[id]);
 assert.equal(pedido.estado,'Listo');
 assert.equal(pedido.estado_cocina,'Listo');
 assert.ok(pedido.fecha_listo);
 const [history]=await db.query('SELECT estado FROM historial_estados_pedido WHERE pedido_id=? ORDER BY id',[id]);
 assert.deepEqual(history.map(row=>row.estado),['Pendiente','Listo']);
 await service.cambiarEstado({id,usuario:3,estado:'Entregado'});
 await service.cobrar({id,usuario:4,metodoPago:'Transferencia',montoPagado:'8000'});
});
scenario('pedido mixto conserva el flujo de preparación de Cocina',async()=>{
 const {id}=await service.crear({mesa:1,usuario:3,productos:[{producto:1,cantidad:1},{producto:2,cantidad:1}]});
 const [[pedido]]=await db.query('SELECT estado FROM pedidos WHERE id=?',[id]);
 const [[detalle]]=await db.query('SELECT COUNT(*) cantidad FROM detalle_pedido WHERE pedido_id=?',[id]);
 assert.equal(pedido.estado,'Pendiente');
 assert.equal(detalle.cantidad,2);
});
scenario('renglones repetidos del mismo producto no evaden la validación de stock',async()=>{
 await assert.rejects(service.crear({mesa:1,usuario:3,productos:[{producto:16,cantidad:1},{producto:16,cantidad:1}]}),/Stock insuficiente/);
 const [[r]]=await db.query('SELECT stock FROM productos WHERE id=16');
 assert.equal(r.stock,1);
});
scenario('cobro insuficiente revierte el descuento y no guarda un pago',async()=>{
 const [[before]]=await db.query('SELECT total,descuento_monto FROM pedidos WHERE id=6');
 await assert.rejects(service.cobrar({id:6,usuario:4,metodoPago:'Efectivo',montoPagado:1}),/insuficiente/);
 const [[after]]=await db.query('SELECT total,descuento_monto FROM pedidos WHERE id=6');
 assert.deepEqual(after,before);
 const [[payment]]=await db.query('SELECT COUNT(*) cantidad FROM pagos_pedido WHERE pedido_id=6');
 assert.equal(payment.cantidad,0);
});
scenario('cancelar repone stock una sola vez',async()=>{
 const [[before]]=await db.query('SELECT stock FROM productos WHERE id=1');
 const {id}=await service.crear({mesa:1,usuario:3,productos:[{producto:1,cantidad:1}]});
 await service.cancelar({id,usuario:3,motivo:'Prueba de cancelación'});
 await assert.rejects(service.cancelar({id,usuario:3,motivo:'Repetido'}),/finalizado/);
 const [[after]]=await db.query('SELECT stock FROM productos WHERE id=1');
 assert.equal(after.stock,before.stock);
});
scenario('el rol y el mozo se comprueban desde usuarios, no desde el cuerpo de la petición',async()=>{
 await assert.rejects(service.crear({mesa:1,usuario:4,productos:[{producto:1,cantidad:1}]}),/permiso/);
 const {id}=await service.crear({mesa:1,usuario:3,productos:[{producto:2,cantidad:1}]});
 await assert.rejects(service.cancelar({id,usuario:6,motivo:'Otro mozo'}),/otro mozo/);
});
scenario('no se saltean estados ni se descuenta stock por una cantidad negativa',async()=>{
 await assert.rejects(service.crear({mesa:1,usuario:3,productos:[{producto:1,cantidad:-1}]}),/Cantidad inválida/);
 const {id}=await service.crear({mesa:1,usuario:3,productos:[{producto:2,cantidad:1}]});
 await assert.rejects(service.cambiarEstado({id,usuario:5,estado:'Listo'}),/En Preparación/);
});
