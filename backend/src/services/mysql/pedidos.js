import { transaction, requireCondition as ensure, positiveId, actor, nextNumber } from '../../database/mysql/transaction.js';
import { esPedidoSoloBebidas } from './categorias.js';
import { detallePedidoActivoSql, mesaActivaSql, PEDIDO_DETALLE_INACTIVO_DESDE } from '../../database/mysql/softDeleteMarkers.js';

const kitchenRoles=['EncargadoCocina','Gerente','SuperAdministrador'];
const adminRoles=['SuperAdministrador','Gerente'];
const roundQty=value=>{
 const number=Number(value);
 ensure(Number.isFinite(number) && number>0 && number<=999999999 && Math.abs(number*1000-Math.round(number*1000))<1e-6,'Cantidad inválida (máximo 3 decimales)');
 return number;
};
const note=value=>{
 ensure(typeof value==='string' && value.length<=200,'Observación inválida');
 return value;
};
async function lockedOrder(c,id){
 const orderId=positiveId(id);
 const [[ref]]=await c.execute(`SELECT p.mesa_id,pub.tipo_pedido FROM pedidos p
  LEFT JOIN pedidos_publicos pub ON pub.pedido_id=p.id WHERE p.id=?`,[orderId]);
 ensure(ref,'Pedido no encontrado',404);
 if(ref.mesa_id!==null)await c.execute('SELECT id FROM mesas WHERE id=? FOR UPDATE',[ref.mesa_id]);
 const [[order]]=await c.execute('SELECT * FROM pedidos WHERE id=? FOR UPDATE',[orderId]);
 ensure(order,'Pedido no encontrado',404);
 return {...order,tipo_pedido:ref.tipo_pedido||(ref.mesa_id===null?'Domicilio':'Local')};
}
async function history(c,id,state,user,observation=''){
 await c.execute('INSERT INTO historial_estados_pedido(pedido_id,estado,usuario_id,observacion) VALUES(?,?,?,?)',[id,state,user,observation]);
}
async function freeTable(c,table){
 if(table===null)return;
 const [r]=await c.execute("SELECT id FROM pedidos WHERE mesa_id=? AND activo=TRUE AND estado NOT IN ('Cobrado','Cancelado') FOR UPDATE",[table]);
 if(!r.length) await c.execute("UPDATE mesas SET estado='Libre' WHERE id=?",[table]);
}

export function pedidoService(pool){
 return {
  async crear({mesa,usuario,productos,observacionesGenerales=''}){
   ensure(Array.isArray(productos) && productos.length>0 && productos.length<=100,'El pedido necesita entre 1 y 100 renglones');
   ensure(typeof observacionesGenerales==='string' && observacionesGenerales.length<=500,'Observaciones generales inválidas');
   const items=productos.map(p=>({id:positiveId(p.producto),cantidad:roundQty(p.cantidad),observaciones:note(p.observaciones||'')}));
   return transaction(pool,async c=>{
    const user=await actor(c,usuario,['Mozo']);
    const [[table]]=await c.execute(`SELECT * FROM mesas WHERE id=? AND ${mesaActivaSql()} FOR UPDATE`,[positiveId(mesa)]);
    ensure(table,'Mesa no encontrada',404);
    ensure(table.estado!=='Reservada','La mesa está reservada');
    // Bloqueo en el mismo orden para pedidos de distintas mesas.
    const totals=new Map();
    for(const item of items)totals.set(item.id,Math.round(((totals.get(item.id)||0)*1000)+Math.round(item.cantidad*1000))/1000);
    const products=new Map();
    for(const id of [...totals.keys()].sort((a,b)=>a-b)){
     const [[p]]=await c.execute(`SELECT p.*,c.nombre categoria FROM productos p
       JOIN categorias c ON c.id=p.categoria_id WHERE p.id=? FOR UPDATE`,[id]);
     ensure(p && Number(p.disponible) === 1,'Producto no disponible');
     ensure(Number(p.stock)>=totals.get(id),`Stock insuficiente para ${p.nombre}`);
     products.set(id,p);
    }
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const date=['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('');
    const number=await nextNumber(c,`pedido-${date}`);
    const [r]=await c.execute(`INSERT INTO pedidos(numero_pedido,mesa_id,mozo_id,numero_mesa_historico,nombre_mozo_historico,subtotal,total,observaciones_generales)
      VALUES(?,?,?,?,?,0,0,?)`,[`PED-${date}-${String(number).padStart(4,'0')}`,table.id,user.id,table.numero,`${user.nombre} ${user.apellido}`,observacionesGenerales]);
    for(const [index,item] of items.entries()){
     const p=products.get(item.id);
     await c.execute(`INSERT INTO detalle_pedido(pedido_id,producto_id,orden,nombre_historico,cantidad,precio_unitario,subtotal,observaciones)
      VALUES(?,?,?,?,?,?,ROUND(?*?,2),?)`,[r.insertId,item.id,index+1,p.nombre,item.cantidad,p.precio,item.cantidad,p.precio,item.observaciones]);
    }
    for(const [id,quantity] of totals){
     await c.execute('UPDATE productos SET stock=stock-? WHERE id=?',[quantity,id]);
     await c.execute(`INSERT INTO movimientos_stock(producto_id,pedido_id,cantidad,motivo,registrado_por_id)
      VALUES(?,?,?,'Pedido creado',?)`,[id,r.insertId,-quantity,user.id]);
    }
    await c.execute(`UPDATE pedidos SET subtotal=(SELECT SUM(subtotal) FROM detalle_pedido WHERE pedido_id=? AND ${detallePedidoActivoSql()}),
     total=(SELECT SUM(subtotal) FROM detalle_pedido WHERE pedido_id=? AND ${detallePedidoActivoSql()}) WHERE id=?`,[r.insertId,r.insertId,r.insertId]);
    await history(c,r.insertId,'Pendiente',user.id,'Pedido creado');
    if(esPedidoSoloBebidas([...products.values()])){
     await c.execute("UPDATE pedidos SET estado='Listo',estado_cocina='Listo',fecha_listo=NOW(3) WHERE id=?",[r.insertId]);
     await history(c,r.insertId,'Listo',user.id,'Comanda solo de bebidas; derivada fuera de Cocina');
    }
    await c.execute("UPDATE mesas SET estado='Ocupada' WHERE id=?",[table.id]);
    return {id:r.insertId,mesaId:table.id};
   });
  },
  async actualizar({id,usuario,productos}){
   ensure(Array.isArray(productos) && productos.length>0 && productos.length<=100,'El pedido necesita entre 1 y 100 renglones');
   const items=productos.map(p=>{
    ensure(p && typeof p==='object' && !Array.isArray(p),'Producto inválido');
    return {
     id:positiveId(p.producto?._id||p.producto?.id||p.producto),
     cantidad:roundQty(p.cantidad),
     observaciones:note(p.observaciones||''),
    };
   });
   return transaction(pool,async c=>{
    const user=await actor(c,usuario,['Mozo',...adminRoles]);
    const order=await lockedOrder(c,id);
    if(user.rol==='Mozo')ensure(order.mozo_id===null || order.mozo_id===user.id,'El pedido pertenece a otro mozo',403);
    ensure(order.estado==='Pendiente','Solo se pueden modificar pedidos pendientes',409);
    const [currentItems]=await c.execute(
     `SELECT id,orden,producto_id,nombre_historico,cantidad,precio_unitario FROM detalle_pedido
      WHERE pedido_id=? AND ${detallePedidoActivoSql()} ORDER BY orden FOR UPDATE`,
     [order.id]
    );
    const productIds=[...new Set([
     ...currentItems.map(item=>Number(item.producto_id)),
     ...items.map(item=>item.id),
    ])].sort((a,b)=>a-b);
    const [productRows]=await c.execute(
     `SELECT id,nombre,precio,stock,disponible FROM productos WHERE id IN (${productIds.map(()=>'?').join(',')}) ORDER BY id FOR UPDATE`,
     productIds
    );
    const productById=new Map(productRows.map(product=>[Number(product.id),product]));
    const currentByProduct=new Map();
    for(const item of currentItems){
     const productId=Number(item.producto_id);
     if(!currentByProduct.has(productId))currentByProduct.set(productId,[]);
     currentByProduct.get(productId).push(item);
    }
    const updatedItems=items.map(item=>{
     const product=productById.get(item.id);
     ensure(product,'Producto no encontrado',404);
     const current=currentByProduct.get(item.id)?.shift();
     return {
      ...item,
      nombre:current?.nombre_historico||product.nombre,
      precio:current?.precio_unitario??product.precio,
     };
    });
    const totalsByProduct=new Map();
    for(const item of currentItems){
     const productId=Number(item.producto_id);
     totalsByProduct.set(productId,(totalsByProduct.get(productId)||0)+Number(item.cantidad));
    }
    const updatedTotalsByProduct=new Map();
    for(const item of items){
     updatedTotalsByProduct.set(item.id,(updatedTotalsByProduct.get(item.id)||0)+item.cantidad);
    }
    for(const productId of productIds){
     const product=productById.get(productId);
     ensure(product,'Producto no encontrado',404);
     const difference=Number(((updatedTotalsByProduct.get(productId)||0)-(totalsByProduct.get(productId)||0)).toFixed(3));
     if(difference>0){
      ensure(Number(product.disponible) === 1,'Producto no disponible');
      ensure(Number(product.stock)>=difference,`Stock insuficiente para ${product.nombre}`);
      await c.execute(
       'UPDATE productos SET stock=stock-? WHERE id=?',
       [difference,productId]
      );
     }else if(difference<0){
      const restored=-difference;
      await c.execute(
       'UPDATE productos SET stock=stock+? WHERE id=?',
       [restored,productId]
      );
     }
     if(difference!==0){
      await c.execute(`INSERT INTO movimientos_stock(producto_id,pedido_id,cantidad,motivo,registrado_por_id)
       VALUES(?,?,?,'Ajuste de pedido',?)`,[productId,order.id,-difference,user.id]);
     }
    }
    const [[maxOrden]] = await c.execute(
     `SELECT COALESCE(MAX(orden), ?) maximo FROM detalle_pedido
      WHERE pedido_id=? AND orden>=?`,
     [PEDIDO_DETALLE_INACTIVO_DESDE - 1,order.id,PEDIDO_DETALLE_INACTIVO_DESDE]
    );
    let ordenInactivo = Number(maxOrden.maximo) + 1;
    for (const item of currentItems) {
     ensure(ordenInactivo <= 4294967295,'No se pueden archivar más renglones de este pedido',409);
     await c.execute('UPDATE detalle_pedido SET orden=? WHERE id=?',[ordenInactivo++,item.id]);
    }
    for(const [index,item] of updatedItems.entries()){
     await c.execute(`INSERT INTO detalle_pedido(pedido_id,producto_id,orden,nombre_historico,cantidad,precio_unitario,subtotal,observaciones)
      VALUES(?,?,?,?,?,?,ROUND(?*?,2),?)`,[
      order.id,item.id,index+1,item.nombre,item.cantidad,item.precio,item.cantidad,item.precio,item.observaciones
     ]);
    }
    await c.execute(`UPDATE pedidos SET
     subtotal=(SELECT COALESCE(SUM(subtotal),0) FROM detalle_pedido WHERE pedido_id=? AND ${detallePedidoActivoSql()}),
     descuento_monto=ROUND((SELECT COALESCE(SUM(subtotal),0) FROM detalle_pedido WHERE pedido_id=? AND ${detallePedidoActivoSql()})*descuento_porcentaje/100,2),
     total=(SELECT COALESCE(SUM(subtotal),0) FROM detalle_pedido WHERE pedido_id=? AND ${detallePedidoActivoSql()})
      - ROUND((SELECT COALESCE(SUM(subtotal),0) FROM detalle_pedido WHERE pedido_id=? AND ${detallePedidoActivoSql()})*descuento_porcentaje/100,2)
     WHERE id=?`,[order.id,order.id,order.id,order.id,order.id]);
    await history(c,order.id,order.estado,user.id,'Pedido actualizado');
    return {id:order.id};
   });
  },
  async cambiarEstado({id,usuario,estado,observacion=''}){
   note(observacion);
   ensure(['En Preparación','Listo','Entregado'].includes(estado),'Transición no válida');
   return transaction(pool,async c=>{
    const user=await actor(c,usuario,[...kitchenRoles,'Mozo','Cajero']);
    const order=await lockedOrder(c,id);
    const rolesPermitidos=estado!=='Entregado'
     ? kitchenRoles
     : order.tipo_pedido==='Local'?['Mozo',...adminRoles]:['Cajero',...adminRoles];
    ensure(rolesPermitidos.includes(user.rol),
     estado==='Entregado'?'El pedido de mesa debe ser entregado por un mozo; los pedidos externos se entregan desde Caja': 'El rol no puede cambiar el estado de preparación',403);
    const previous={'En Preparación':'Pendiente',Listo:'En Preparación',Entregado:'Listo'}[estado];
    let despachoDirectoBebidas=false;
    if(estado==='Entregado' && order.estado==='Pendiente' && order.tipo_pedido!=='Local'){
     const [productos]=await c.execute(`SELECT cat.nombre categoria FROM detalle_pedido d
      JOIN productos p ON p.id=d.producto_id JOIN categorias cat ON cat.id=p.categoria_id
      WHERE d.pedido_id=? AND ${detallePedidoActivoSql('d.')}`,[order.id]);
     despachoDirectoBebidas=esPedidoSoloBebidas(productos);
    }
    ensure(order.estado===previous || despachoDirectoBebidas,`El pedido debe estar en ${previous}`);
    if(estado==='Entregado'){
     if(despachoDirectoBebidas){
      await c.execute("UPDATE pedidos SET estado='Listo',estado_cocina='Listo',fecha_listo=COALESCE(fecha_listo,NOW(3)) WHERE id=?",[order.id]);
      await history(c,order.id,'Listo',user.id,'Pedido solo de bebidas habilitado para despacho desde Caja');
     }
     await c.execute("UPDATE pedidos SET estado='Entregado',fecha_servido=NOW(3) WHERE id=?",[order.id]);
    }
    else await c.execute(`UPDATE pedidos SET estado=?,estado_cocina=?,fecha_listo=IF(?='Listo',NOW(3),fecha_listo) WHERE id=?`,[estado,estado,estado,order.id]);
    await history(c,order.id,estado,user.id,observacion);
    return {id:order.id,estado};
   });
  },
  async cobrar({id,usuario,metodoPago,montoPagado}){
   ensure(['Efectivo','Transferencia'].includes(metodoPago),'Método de pago inválido');
   ensure(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(String(montoPagado)),'Importe inválido (máximo 2 decimales)');
   return transaction(pool,async c=>{
    const user=await actor(c,usuario,['Cajero',...adminRoles]);
    const order=await lockedOrder(c,id);
    ensure(order.estado==='Entregado','Solo se cobran pedidos entregados');
    // Dinero calculado por MySQL con DECIMAL, sin redondeos binarios en JS.
    await c.execute(`UPDATE pedidos SET descuento_porcentaje=?,descuento_monto=ROUND(subtotal*?/100,2),
     descuento_motivo=?,total=subtotal-ROUND(subtotal*?/100,2) WHERE id=?`,[metodoPago==='Efectivo'?10:0,metodoPago==='Efectivo'?10:0,metodoPago==='Efectivo'?'Descuento por pago en efectivo':'',metodoPago==='Efectivo'?10:0,order.id]);
    const [[r]]=await c.execute('SELECT total,CAST(? AS DECIMAL(12,2))>=total suficiente,CAST(? AS DECIMAL(12,2))=total exacto FROM pedidos WHERE id=?',[String(montoPagado),String(montoPagado),order.id]);
    ensure(r.suficiente,'El monto recibido es insuficiente');
    ensure(metodoPago==='Efectivo'||r.exacto,'La transferencia debe coincidir con el total');
    await c.execute(`INSERT INTO pagos_pedido(pedido_id,cajero_id,metodo_pago,monto_aplicado,monto_recibido,cambio)
     SELECT id,?,?,total,CAST(? AS DECIMAL(12,2)),CAST(? AS DECIMAL(12,2))-total FROM pedidos WHERE id=?`,[user.id,metodoPago,String(montoPagado),String(montoPagado),order.id]);
    await c.execute(`UPDATE pedidos p JOIN pagos_pedido pg ON pg.pedido_id=p.id SET p.estado='Cobrado',p.estado_caja='Cobrado',
     p.metodo_pago=pg.metodo_pago,p.fecha_cobrado=pg.fecha_pago WHERE p.id=?`,[order.id]);
    await history(c,order.id,'Cobrado',user.id,'Pago confirmado');
    await freeTable(c,order.mesa_id);
    return {id:order.id,mesaId:order.mesa_id};
   });
  },
  async cancelar({id,usuario,motivo}){
   ensure(typeof motivo==='string' && motivo.trim().length>0 && motivo.length<=200,'Se requiere un motivo de cancelación');
   return transaction(pool,async c=>{
    const user=await actor(c,usuario,['Mozo',...adminRoles]);
    const order=await lockedOrder(c,id);
    ensure(!['Cobrado','Cancelado'].includes(order.estado),'El pedido ya está finalizado');
    ensure(['Pendiente','En Preparación','Listo'].includes(order.estado),'Solo se pueden cancelar pedidos antes de entregarlos',409);
    if(user.rol==='Mozo')ensure(order.mozo_id===null || order.mozo_id===user.id,'El pedido pertenece a otro mozo',403);
    const [items]=await c.execute(`SELECT producto_id,SUM(cantidad) cantidad FROM detalle_pedido
     WHERE pedido_id=? AND ${detallePedidoActivoSql()} GROUP BY producto_id ORDER BY producto_id`,[order.id]);
    for(const item of items){
     await c.execute(
      'UPDATE productos SET stock=stock+? WHERE id=?',
      [item.cantidad,item.producto_id]
     );
     await c.execute(`INSERT INTO movimientos_stock(producto_id,pedido_id,cantidad,motivo,registrado_por_id)
       VALUES(?,?,?,'Restitución por cancelación',?)`,[item.producto_id,order.id,item.cantidad,user.id]);
    }
    await c.execute("UPDATE pedidos SET estado='Cancelado',cancelado_motivo=?,cancelado_por_id=?,cancelado_fecha=NOW(3) WHERE id=?",[motivo.trim(),user.id,order.id]);
    await history(c,order.id,'Cancelado',user.id,motivo.trim());
    await freeTable(c,order.mesa_id);
    return {id:order.id,mesaId:order.mesa_id};
   });
  },
 };
}
