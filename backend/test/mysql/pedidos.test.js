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
const createPedidoServiceMock=({estado='Pendiente',mesaId=1,currentItems=[],productRows=[]}={})=>{
 const calls=[];
 const connection={
  query:async()=>[],
  execute:async(sql,params=[])=>{
   calls.push({sql,params});
   if(sql.includes('FROM usuarios'))return [[{id:3,rol:'Mozo'}]];
   if(sql.includes('LEFT JOIN pedidos_publicos'))return [[{mesa_id:mesaId,tipo_pedido:null}]];
   if(sql.startsWith('SELECT id FROM mesas'))return [[{id:mesaId}]];
   if(sql==='SELECT * FROM pedidos WHERE id=? FOR UPDATE')return [[{id:42,mesa_id:mesaId,estado,mozo_id:3}]];
   if(sql.startsWith('SELECT id,orden,producto_id,nombre_historico,cantidad,precio_unitario'))return [currentItems];
   if(sql.startsWith('SELECT COALESCE(MAX(orden)'))return [[{maximo:3999999999}]];
   if(sql.startsWith('SELECT id,nombre,precio,stock,disponible FROM productos'))return [productRows];
   if(sql.startsWith('SELECT producto_id,SUM(cantidad) cantidad FROM detalle_pedido'))return [currentItems];
   return [{affectedRows:1}];
  },
  beginTransaction:async()=>{},
  commit:async()=>{},
  rollback:async()=>{},
  release:()=>{}
 };
 return {service:pedidoService({getConnection:async()=>connection}),calls};
};
test('solo permite editar pedidos pendientes y ajusta stock al cambiar platos',async()=>{
 const {service,calls}=createPedidoServiceMock({
  currentItems:[{id:15,orden:1,producto_id:7,nombre_historico:'Empanada',cantidad:'2.000',precio_unitario:'1000.00'}],
  productRows:[
   {id:7,nombre:'Empanada',precio:'1200.00',stock:'3.000',disponible:1},
   {id:8,nombre:'Jugo',precio:'500.00',stock:'4.000',disponible:1}
  ]
 });
 const result=await service.actualizar({
  id:42,
  usuario:3,
  productos:[
   {producto:7,cantidad:1,observaciones:''},
   {producto:8,cantidad:2,observaciones:'Sin hielo'}
  ]
 });
 assert.deepEqual(result,{id:42});
 assert.deepEqual(
  calls.filter(call=>call.sql.startsWith('UPDATE productos')).map(call=>call.params),
  [[1,7],[2,8]]
 );
 assert.deepEqual(
  calls.filter(call=>call.sql.startsWith('INSERT INTO movimientos_stock')).map(call=>call.params),
  [[7,42,1,3],[8,42,-2,3]]
 );
 const insertedItems=calls.filter(call=>call.sql.startsWith('INSERT INTO detalle_pedido'));
 assert.equal(insertedItems.length,2);
 assert.ok(calls.some(call=>call.sql.startsWith('UPDATE detalle_pedido SET orden=?')));
 assert.ok(!calls.some(call=>call.sql.startsWith('DELETE FROM detalle_pedido')));
 assert.deepEqual(insertedItems[0].params,[42,7,1,'Empanada',1,'1000.00',1,'1000.00','']);
 assert.deepEqual(insertedItems[1].params,[42,8,2,'Jugo',2,'500.00',2,'500.00','Sin hielo']);
 assert.ok(calls.some(call=>call.sql.startsWith('UPDATE pedidos SET')));
});
test('no permite agregar a un pedido un producto desactivado aunque tenga stock',async()=>{
 const {service,calls}=createPedidoServiceMock({
  currentItems:[],
  productRows:[{id:7,nombre:'Empanada',precio:'1200.00',stock:'4.000',disponible:0}]
 });
 await assert.rejects(
  service.actualizar({id:42,usuario:3,productos:[{producto:7,cantidad:1}]}),
  error=>error.status===400 && /producto no disponible/i.test(error.message)
 );
 assert.ok(!calls.some(call=>call.sql.startsWith('UPDATE productos') || call.sql.startsWith('DELETE FROM detalle_pedido')));
});
test('el servidor rechaza cargar un pedido con un producto desactivado',async()=>{
 const calls=[];
 const connection={
  query:async()=>[[]],
  execute:async(sql,params=[])=>{
   calls.push({sql,params});
   if(sql.includes('FROM usuarios u JOIN roles r'))return [[{id:3,nombre:'Mozo',apellido:'Prueba',rol:'Mozo'}]];
   if(sql.startsWith('SELECT * FROM mesas'))return [[{id:1,numero:1,estado:'Libre'}]];
   if(sql.includes('FROM productos p'))return [[{
    id:7,nombre:'Empanada',precio:'1200.00',stock:'4.000',disponible:0,categoria:'Comidas'
   }]];
   return [{affectedRows:1}];
  },
  beginTransaction:async()=>{},
  commit:async()=>{},
  rollback:async()=>{},
  release:()=>{}
 };
 const service=pedidoService({getConnection:async()=>connection});
 await assert.rejects(
  service.crear({mesa:1,usuario:3,productos:[{producto:7,cantidad:1}]}),
  error=>error.status===400 && /producto no disponible/i.test(error.message)
 );
 assert.ok(!calls.some(call=>call.sql.startsWith('INSERT INTO pedidos') || call.sql.startsWith('UPDATE productos')));
});
test('rechaza edición después de que Cocina inició la preparación',async()=>{
 const {service,calls}=createPedidoServiceMock({estado:'En Preparación'});
 await assert.rejects(
  service.actualizar({id:42,usuario:3,productos:[{producto:7,cantidad:1}]}),
  error=>error.status===409 && /solo se pueden modificar pedidos pendientes/i.test(error.message)
 );
 assert.ok(!calls.some(call=>call.sql.startsWith('DELETE FROM detalle_pedido')));
});
test('no modifica pedido ni stock si el nuevo volumen supera el stock disponible',async()=>{
 const {service,calls}=createPedidoServiceMock({
  currentItems:[{id:16,orden:1,producto_id:7,nombre_historico:'Empanada',cantidad:'1.000',precio_unitario:'1000.00'}],
  productRows:[{id:7,nombre:'Empanada',precio:'1200.00',stock:'0.000',disponible:1}]
 });
 await assert.rejects(
  service.actualizar({id:42,usuario:3,productos:[{producto:7,cantidad:2}]}),
  /Stock insuficiente/
 );
 assert.ok(!calls.some(call=>call.sql.startsWith('UPDATE productos') || call.sql.startsWith('DELETE FROM detalle_pedido')));
});
test('no permite cancelar un pedido después de entregarlo',async()=>{
 const {service,calls}=createPedidoServiceMock({estado:'Entregado'});
 await assert.rejects(
  service.cancelar({id:42,usuario:3,motivo:'El cliente ya recibió el pedido'}),
  error=>error.status===409 && /antes de entregarlos/i.test(error.message)
 );
 assert.ok(!calls.some(call=>call.sql.startsWith('UPDATE pedidos SET estado=') || call.sql.startsWith('UPDATE productos')));
});
test('permite cancelar un pedido listo antes de entregarlo y devuelve el stock',async()=>{
 const {service,calls}=createPedidoServiceMock({
  estado:'Listo',
  currentItems:[{producto_id:7,cantidad:'2.000'}]
 });
 const result=await service.cancelar({id:42,usuario:3,motivo:'El cliente ya no desea el pedido'});
 assert.deepEqual(result,{id:42,mesaId:1});
 assert.ok(calls.some(call=>call.sql.startsWith('UPDATE productos SET stock=stock+?')));
 assert.ok(calls.some(call=>call.sql.startsWith("UPDATE pedidos SET estado='Cancelado'")));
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
scenario('editar pedido pendiente actualiza platos, total, inventario e historial',async()=>{
 const [stockBefore]=await db.query('SELECT id,stock FROM productos WHERE id IN (1,2)');
 const stockById=new Map(stockBefore.map(product=>[product.id,Number(product.stock)]));
 const {id}=await service.crear({mesa:1,usuario:3,productos:[{producto:2,cantidad:2}]});
 await service.actualizar({
  id,
  usuario:3,
  productos:[
   {producto:2,cantidad:1,observaciones:'Sin sal'},
   {producto:1,cantidad:1,observaciones:''}
  ]
 });
 const [[pedido]]=await db.query('SELECT subtotal,total FROM pedidos WHERE id=?',[id]);
 const [details]=await db.query('SELECT producto_id,cantidad,precio_unitario,subtotal,observaciones FROM detalle_pedido WHERE pedido_id=? AND orden<4000000000 ORDER BY orden',[id]);
 const [stockAfter]=await db.query('SELECT id,stock FROM productos WHERE id IN (1,2)');
 const stocks=new Map(stockAfter.map(product=>[product.id,Number(product.stock)]));
 const [history]=await db.query('SELECT estado,observacion FROM historial_estados_pedido WHERE pedido_id=? ORDER BY id',[id]);
 assert.equal(details.length,2);
 assert.equal(details[0].producto_id,2);
 assert.equal(Number(details[0].cantidad),1);
 assert.equal(details[0].observaciones,'Sin sal');
 assert.equal(Number(pedido.subtotal),details.reduce((sum,item)=>sum+Number(item.subtotal),0));
 assert.equal(Number(pedido.total),Number(pedido.subtotal));
 assert.equal(stocks.get(2),stockById.get(2)-1);
 assert.equal(stocks.get(1),stockById.get(1)-1);
 assert.deepEqual(history.map(item=>item.observacion),['Pedido creado','Pedido actualizado']);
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
