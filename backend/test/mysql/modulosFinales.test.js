import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import {readFile} from 'node:fs/promises';
import {statements} from '../../scripts/mysql/sqlFile.js';
import {empleadosService} from '../../src/services/mysql/empleados.js';
import {mensajesService} from '../../src/services/mysql/mensajes.js';
import {ventasLegacyService} from '../../src/services/mysql/ventasLegacy.js';
import {importarPendientes} from '../../src/services/mysql/importPendientes.js';
import {instalarHistorialEmpleados} from '../../scripts/mysql/historialEmpleados.js';
const enabled=process.env.MYSQL_TESTS==='1',op={skip:!enabled};
let admin,pool,empleados,mensajes,ventas,globalPool,httpServer,io;
const dbname=`final_prueba_${process.pid}_${Date.now()}`;
const options={host:process.env.MYSQL_HOST||'127.0.0.1',port:Number(process.env.MYSQL_PORT||3306),user:process.env.MYSQL_USER||'root',password:process.env.MYSQL_PASSWORD||'',decimalNumbers:true,timezone:'Z'};
const previous={MYSQL_DATABASE:process.env.MYSQL_DATABASE,PORT:process.env.PORT,JWT_SECRET_KEY:process.env.JWT_SECRET_KEY,MONGODB_URI:process.env.MONGODB_URI};
before(async()=>{if(!enabled)return;
 admin=await mysql.createConnection(options);await admin.query(`CREATE DATABASE ${dbname}`);await admin.query(`USE ${dbname}`);
 for(const file of ['001_schema.sql','002_integridad.sql','003_datos_iniciales.sql','005_compras_pagos.sql','006_pedidos_publicos.sql','007_modulos_restantes.sql']){
 const sql=(await readFile(new URL(`../../database/mysql/${file}`,import.meta.url),'utf8')).replaceAll('la_vieja_estacion',dbname);for(const statement of statements(sql))await admin.query(statement);
 }
 const incremental=(await readFile(new URL('../../database/mysql/007_modulos_restantes.sql',import.meta.url),'utf8')).replaceAll('la_vieja_estacion',dbname);for(const statement of statements(incremental))await admin.query(statement);
 const [[paymentForeignKey]]=await admin.query(`SELECT constraint_name constraintName FROM information_schema.key_column_usage WHERE table_schema=? AND table_name='pagos_empleado' AND referenced_table_name='empleados' LIMIT 1`,[dbname]);
 await admin.query(`ALTER TABLE pagos_empleado DROP FOREIGN KEY \`${paymentForeignKey.constraintName}\``);
 await admin.query('ALTER TABLE pagos_empleado DROP INDEX idx_pagos_empleado_periodo');
 await admin.query('ALTER TABLE pagos_empleado ADD UNIQUE INDEX empleado_id (empleado_id,mes,anio)');
 const pagosMigration=await readFile(new URL('../../database/mysql/009_pagos_empleado_movimientos.sql',import.meta.url),'utf8');
 for(const statement of statements(pagosMigration))await admin.query(statement);
 await admin.query('ALTER TABLE pagos_empleado ADD CONSTRAINT fk_pagos_empleado_empleado FOREIGN KEY (empleado_id) REFERENCES empleados(id)');
 await instalarHistorialEmpleados(admin);
 pool=mysql.createPool({...options,database:dbname});empleados=empleadosService(pool);mensajes=mensajesService(pool);ventas=ventasLegacyService(pool);
});
test('historial de estados conserva cambios y empleados desactivados sin inventar el pasado',op,async()=>{
 await pool.query("UPDATE historial_empleados_inicio SET fecha='2026-01-01 03:00:00' WHERE id=1");
 const [[inicial]]=await pool.query('SELECT COUNT(*) n FROM historial_estados_empleados');
 await instalarHistorialEmpleados(admin);
 assert.equal((await pool.query('SELECT COUNT(*) n FROM historial_estados_empleados'))[0][0].n,inicial.n);
 const empleado=await empleados.crear(1,{nombre:'Historial',apellido:'Prueba',email:'estados@prueba.example',dni:'99000091',password:'Prueba2026!',cargo:'Mozo',salarioMensual:1});
 const id=empleado._id;
 await pool.execute("UPDATE historial_estados_empleados SET fecha='2026-01-02 12:00:00' WHERE usuario_id=?",[id]);
 await pool.execute('UPDATE usuarios SET activo=FALSE WHERE id=?',[id]);
 await pool.execute("UPDATE historial_estados_empleados SET fecha='2026-01-04 02:59:59.999' WHERE usuario_id=? AND fecha>'2026-01-02 23:59:59'",[id]);
 const c=await pool.getConnection();try{
 await c.beginTransaction();await c.execute('UPDATE usuarios SET activo=TRUE WHERE id=?',[id]);await c.rollback();
 }finally{c.release();}
 assert.equal((await pool.execute('SELECT activo FROM usuarios WHERE id=?',[id]))[0][0].activo,0);
 await pool.execute('UPDATE usuarios SET activo=TRUE WHERE id=?',[id]);
 await pool.execute("UPDATE historial_estados_empleados SET fecha='2026-01-04 03:00:00' WHERE usuario_id=? AND fecha>'2026-01-04 02:59:59.999'",[id]);
 await empleados.eliminar(1,id);
 await pool.execute("UPDATE historial_estados_empleados SET fecha='2026-01-05 12:00:00' WHERE usuario_id=? AND fecha>'2026-01-04 03:00:00'",[id]);
 assert.equal((await empleados.estadosPorDia(1,'2025-12-31')).empleados.length,0);
 assert.equal((await empleados.estadosPorDia(1,'2026-01-02')).empleados.find(e=>e._id===id).activo,true);
 assert.equal((await empleados.estadosPorDia(1,'2026-01-03')).empleados.find(e=>e._id===id).activo,false);
 assert.equal((await empleados.estadosPorDia(1,'2026-01-04')).empleados.find(e=>e._id===id).activo,true);
 const empleadosAlDia=(await empleados.estadosPorDia(1,'2026-01-05')).empleados;
 assert.equal(empleadosAlDia.find(e=>e._id===id)?.activo,false);
 assert.equal((await pool.execute('SELECT COUNT(*) cantidad FROM usuarios WHERE id=?',[id]))[0][0].cantidad,1);
 assert.equal((await pool.execute('SELECT COUNT(*) cantidad FROM empleados WHERE usuario_id=?',[id]))[0][0].cantidad,1);
 await assert.rejects(empleados.estadosPorDia(2,'2026-01-04'),e=>e.status===403);
 await assert.rejects(empleados.estadosPorDia(1,'2026-02-30'),e=>e.status===400);
});
after(async()=>{if(!enabled)return;await io?.close();await new Promise(r=>{if(httpServer?.listening)httpServer.close(r);else r();});await globalPool?.end();await pool?.end();if(admin){await admin.query(`DROP DATABASE IF EXISTS ${dbname}`);await admin.end();}for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;});
test('final: empleados SQL, vincular usuarios, legajo estable y permisos reales',op,async()=>{
 const lista=await empleados.listar(2);assert.equal(lista.length,9);assert.equal(lista[2].usuario.password,undefined);
 await assert.rejects(empleados.crear(2,{email:'a@b.example'}),e=>e.status===403);
 const e=await empleados.crear(1,{email:'lucas.ferreyra@laviejaestacion.example',cargo:'SuperAdministrador',salarioMensual:100000});assert.equal(e._id,e.usuario._id);assert.equal(e.esUsuarioMadre,false);assert.equal((await empleados.listar(1)).find(x=>x._id===e._id).totalAsistencias,0);
 await assert.rejects(empleados.crear(1,{email:e.usuario.email,cargo:'Mozo',salarioMensual:1}),e=>e.status===409);
 await empleados.actualizar(1,e._id,{salarioMensual:120000});assert.equal((await empleados.obtener(1,e._id)).salarioMensual,120000);
 await assert.rejects(empleados.actualizar(1,1,{activo:false}),e=>e.status===409);
});
test('final: altas atómicas, hash de contraseña y DNI duplicado sin usuario huérfano',op,async()=>{
 const b={nombre:'Empleado',apellido:'Prueba',email:'empleado@prueba.example',dni:'99000001',password:'Prueba2026!',cargo:'Cajero',salarioMensual:250000};const e=await empleados.crear(1,b);
 const [[u]]=await pool.execute('SELECT password_hash FROM usuarios WHERE id=?',[e._id]);assert.equal(await bcrypt.compare(b.password,u.password_hash),true);
 await assert.rejects(empleados.crear(1,{...b,email:'otro@prueba.example'}),e=>e.status===409);
 const [[n]]=await pool.execute('SELECT COUNT(*) n FROM usuarios WHERE email=?',['otro@prueba.example']);assert.equal(n.n,0);
 await empleados.actualizar(1,e._id,{activo:false});assert.equal((await empleados.obtener(1,e._id)).usuario.activo,false);
 await empleados.actualizar(1,e._id,{activo:true});assert.equal((await empleados.obtener(1,e._id)).activo,true);
});
test('final: jornadas excluyentes y pagos parciales repetidos con fechas separadas',op,async()=>{
 await empleados.jornada(1,3,{fecha:'2026-10-21',horaEntrada:'08:00',horaSalida:'14:00'});
 await assert.rejects(empleados.jornada(1,3,{fecha:'2026-10-21'},false),e=>e.status===409);
 await empleados.jornada(1,3,{fecha:'2026-10-22',motivo:'Licencia'},false);
 await assert.rejects(empleados.jornada(1,3,{fecha:'2026-02-30'}),/Fecha/);
 assert.equal((await empleados.historial(2,3,'asistencias',{mes:10,anio:2026})).asistencias.length,2);
 assert.equal((await empleados.historial(2,3,'inasistencias',{mes:10,anio:2026})).inasistencias.length,2);
 const historialAntes=(await empleados.historial(2,3,'pagos')).pagos;
 const pagosAntes=historialAntes.filter(p=>p.mes===10&&p.anio===2026).length;
 const movimientos=await Promise.all([
  empleados.pagar(1,3,{mes:10,anio:2026,monto:70000,fechaPago:'2026-10-25'}),
  empleados.pagar(1,3,{mes:10,anio:2026,monto:50000,fechaPago:'2026-10-26'})
 ]);
 assert.equal(movimientos.length,2);
 assert.deepEqual(movimientos.map(p=>p.fechaPago),['2026-10-25','2026-10-26']);
 assert.ok(movimientos.every(p=>p.fechaRegistro));
 assert.equal((await empleados.historial(2,3,'pagos')).pagos.length,historialAntes.length+2);
 const informe=await empleados.informePagoTotal(1);
 const empleadoInforme=informe.empleados.find(e=>e._id==='3');
 assert.equal(empleadoInforme.pagos.filter(p=>p.mes===10&&p.anio===2026).length,pagosAntes+2);
 await assert.rejects(empleados.pagar(1,3,{mes:10,anio:2026,monto:1,fechaPago:'2026-02-30'}),/Fecha/);
 await assert.rejects(empleados.informePagoTotal(3),e=>e.status===403);
 const nuevo=await empleados.crear(1,{nombre:'Baja',apellido:'Lógica',email:'baja.logica@prueba.example',dni:'99000092',password:'Prueba2026!',cargo:'Mozo',salarioMensual:1});
 const baja=await empleados.eliminar(1,nuevo._id);
 assert.equal(baja.activo,false);
 assert.equal((await empleados.obtener(1,nuevo._id)).activo,false);
 assert.equal((await pool.execute('SELECT COUNT(*) cantidad FROM usuarios WHERE id=?',[nuevo._id]))[0][0].cantidad,1);
 assert.equal((await pool.execute('SELECT COUNT(*) cantidad FROM empleados WHERE usuario_id=?',[nuevo._id]))[0][0].cantidad,1);
});
test('final: mensajes conservan contratos y toman identidad y rol de SQL',op,async()=>{
 const m=await mensajes.crear(2,{texto:'Mensaje SQL',remitente:3,remitenteRol:'Mozo'});assert.equal(m.remitente._id,'2');assert.equal(m.destinatario.rol,'SuperAdministrador');
 assert.equal((await mensajes.listar(1)).length,1);await assert.rejects(mensajes.listar(3),e=>e.status===403);
 await assert.rejects(mensajes.crear(2,{texto:'x',destinatarioRol:'Gerente'}),/destinatario/);
});
test('final: ventas heredadas atómicas, stock agregado y acceso al historial propio',op,async()=>{
 const [[p]]=await pool.execute('SELECT precio,stock FROM productos WHERE id=1');const v=await ventas.crear(4,{items:[{productId:1,quantity:1},{productId:1,quantity:1}],total:1});assert.equal(v.total,Number(p.precio)*2);assert.equal(v.items.length,1);
 assert.equal((await ventas.listar(4)).length,1);await assert.rejects(ventas.listar(3,false,v.id),e=>e.status===404);assert.equal((await ventas.listar(2,true)).length,1);
 const [[stock]]=await pool.execute('SELECT stock FROM productos WHERE id=1');assert.equal(Number(stock.stock),Number(p.stock)-2);
 const [[antes]]=await pool.query('SELECT COUNT(*) n FROM ventas');await assert.rejects(ventas.crear(4,{items:[{productId:1,quantity:1},{productId:16,quantity:999999}]}));const [[despues]]=await pool.query('SELECT COUNT(*) n FROM ventas');assert.equal(antes.n,despues.n);
 await assert.rejects(ventas.crear(4,{items:[{productId:1,quantity:-2}]}));
});
test('final: importación histórica no repite stock, reintentos y simulación no escriben',op,async()=>{
 await pool.query("INSERT INTO usuarios(id,rol_id,nombre,apellido,email,password_hash,dni) SELECT 20,4,'Histórico','Prueba','historico@prueba.example',password_hash,'99000020' FROM usuarios WHERE id=4");
 const [users]=await pool.query('SELECT id,email,dni FROM usuarios WHERE id IN (1,2,4,20)');const [[p]]=await pool.query('SELECT nombre,stock FROM productos WHERE id=1');
 const datos={usuarios:users.map(u=>({_id:`mongo-u-${u.id}`,email:u.email,dni:u.dni})),productos:[{_id:'mongo-p-1',nombre:p.nombre}],empleados:[{_id:'mongo-e-4',usuario:'mongo-u-20',cargo:'Cajero',salarioMensual:100000,asistencias:[{fecha:'2026-09-01',presente:true}],pagos:[{mes:9,anio:2026,monto:100000}]}],mensajes:[{_id:'mongo-m-1',remitente:'mongo-u-1',destinatario:'mongo-u-2',remitenteRol:'SuperAdministrador',destinatarioRol:'Gerente',texto:'Histórico'}],sales:[{_id:'mongo-s-1',userId:'mongo-u-4',total:1000,items:[{productId:'mongo-p-1',quantity:2,priceAtSale:500}]}]};
 const c=await pool.getConnection();try{await c.beginTransaction();const simulacion=await importarPendientes(c,datos);assert.equal(simulacion.sales,1);await c.rollback();
 await c.beginTransaction();const aplicado=await importarPendientes(c,datos);await c.commit();assert.equal(aplicado.empleados,1);
 await c.beginTransaction();assert.equal((await importarPendientes(c,datos)).omitidos,3);await c.rollback();
 await c.beginTransaction();await assert.rejects(importarPendientes(c,{...datos,mensajes:[{...datos.mensajes[0],texto:'Alterado'}]}),/cambió/);await c.rollback();
 const [[s]]=await c.execute('SELECT stock FROM productos WHERE id=1');assert.equal(s.stock,p.stock);
 }finally{c.release();}
});
test('final: vincular historial a un legajo existente requiere opción explícita y conserva su salario',op,async()=>{
 const [[u]]=await pool.query('SELECT email,dni FROM usuarios WHERE id=4');
 const d={usuarios:[{_id:'u4',email:u.email,dni:u.dni}],empleados:[{_id:'legajo-vinculado',usuario:'u4',cargo:'Cajero',salarioMensual:1,asistencias:[{fecha:'2026-08-20',presente:true}]}]};
 const c=await pool.getConnection();try{await c.beginTransaction();await assert.rejects(importarPendientes(c,d),/ya tiene legajo/);await c.rollback();
 await c.beginTransaction();assert.equal((await importarPendientes(c,d,{vincularLegajos:true})).empleados,1);const [[e]]=await c.query('SELECT salario_mensual FROM empleados WHERE usuario_id=4');assert.equal(e.salario_mensual,700000);await c.rollback();
 }finally{c.release();}
});
test('final: servidor completo arranca sin Mongo, HTTP login, empleados y mensajes',op,async()=>{
 process.env.MYSQL_DATABASE=dbname;process.env.PORT='0';process.env.JWT_SECRET_KEY='secreto-exclusivo-pruebas-sin-datos-reales';process.env.MONGODB_URI='mongodb://servidor-inexistente:1/no-debe-usarse';
 const modulo=await import('../../index.js');httpServer=modulo.httpServer;io=modulo.app.get('io');globalPool=(await import('../../src/database/mysql/pool.js')).pool;
 if(!httpServer.listening)await new Promise(r=>httpServer.once('listening',r));const url=`http://127.0.0.1:${httpServer.address().port}`;
 assert.equal((await (await fetch(url)).json()).estado,'Activo');
 const [[gerente]]=await pool.execute('SELECT email FROM usuarios WHERE id=2');const login=await fetch(`${url}/api/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:gerente.email,password:'RestoBar2026!'})});assert.equal(login.status,200);const sesion=await login.json(),headers={Authorization:`Bearer ${sesion.token}`,'Content-Type':'application/json'};
 const emp=await fetch(`${url}/api/empleados`,{headers});assert.equal(emp.status,200);assert.ok((await emp.json()).length>=9);
 assert.equal((await fetch(`${url}/api/empleados/informe-pago-total`,{headers})).status,200);
 assert.equal((await fetch(`${url}/api/empleados/historial-estados?fecha=2026-01-04`,{headers})).status,403);
 const [[superadmin]]=await pool.execute('SELECT email FROM usuarios WHERE id=1');
 const loginAdmin=await fetch(`${url}/api/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:superadmin.email,password:'RestoBar2026!'})});
 const adminHeaders={Authorization:`Bearer ${(await loginAdmin.json()).token}`,'Content-Type':'application/json'};
 const informeResponse=await fetch(`${url}/api/empleados/informe-pago-total`,{headers:adminHeaders});
 assert.equal(informeResponse.status,200);assert.ok(Array.isArray((await informeResponse.json()).empleados));
 assert.equal((await fetch(`${url}/api/auth/verify`,{headers:adminHeaders})).status,200);
 const historico=await fetch(`${url}/api/empleados/historial-estados?fecha=2026-01-04`,{headers:adminHeaders});
 assert.equal(historico.status,200);assert.ok(Array.isArray((await historico.json()).empleados));
 const usuariosResponse=await fetch(`${url}/api/usuarios`,{headers:adminHeaders});
 assert.equal(usuariosResponse.status,200);
 const usuarios=await usuariosResponse.json();
 assert.ok(usuarios.every(usuario=>usuario.password_hash===undefined));
 assert.equal(typeof usuarios.find(usuario=>usuario.id==='4')?.activo,'boolean');
 const [[objetivo]]=await pool.execute('SELECT email FROM usuarios WHERE id=4');
 const endpointsRecuperacionDeshabilitados=[
  {method:'POST',path:'/api/auth/forgot-password',body:{email:objetivo.email}},
  {method:'GET',path:'/api/auth/verify-reset-token/token-de-prueba'},
  {method:'POST',path:'/api/auth/reset-password',body:{token:'token-de-prueba',newPassword:'Temporal2026!'}},
  {method:'POST',path:'/api/forgot-password',body:{email:objetivo.email}},
  {method:'GET',path:'/api/verify-reset-token/token-de-prueba'},
  {method:'POST',path:'/api/reset-password',body:{token:'token-de-prueba',newPassword:'Temporal2026!'}}
 ];
 for(const endpoint of endpointsRecuperacionDeshabilitados){
  const response=await fetch(`${url}${endpoint.path}`,{
   method:endpoint.method,
   headers:{'Content-Type':'application/json'},
   body:endpoint.body?JSON.stringify(endpoint.body):undefined
  });
  assert.equal(response.status,404,`${endpoint.method} ${endpoint.path} debe estar deshabilitado`);
 }
 await pool.execute(
  'INSERT INTO recuperaciones_password(usuario_id,token_hash,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 1 HOUR))',
  [4,'a'.repeat(64)]
 );
 const endpointReset=`${url}/api/usuarios/4/password`;
 const denegado=await fetch(endpointReset,{method:'PATCH',headers,body:JSON.stringify({newPassword:'Temporal2026!'})});
 assert.equal(denegado.status,403);
 const contraseñaInvalida=await fetch(endpointReset,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({newPassword:'123'})});
 assert.equal(contraseñaInvalida.status,400);
 const restablecido=await fetch(endpointReset,{method:'PATCH',headers:adminHeaders,body:JSON.stringify({newPassword:'Temporal2026!'})});
 assert.equal(restablecido.status,200);
 const respuestaReset=await restablecido.json();
 assert.equal(respuestaReset.mensaje,'Contraseña restablecida correctamente');
 assert.equal(respuestaReset.password_hash,undefined);
 const [[hashActualizado]]=await pool.execute('SELECT password_hash FROM usuarios WHERE id=4');
 assert.equal(await bcrypt.compare('Temporal2026!',hashActualizado.password_hash),true);
 const [[tokensPendientes]]=await pool.execute('SELECT COUNT(*) cantidad FROM recuperaciones_password WHERE usuario_id=4');
 assert.equal(tokensPendientes.cantidad,0);
 const post=await fetch(`${url}/api/mensajes`,{method:'POST',headers,body:JSON.stringify({texto:'Verificación HTTP sin Mongo'})});assert.equal(post.status,201);
 const denied=await fetch(`${url}/api/empleados`,{method:'POST',headers,body:'{}'});assert.equal(denied.status,403);
 const sales=await fetch(`${url}/api/sales/all`,{headers});assert.equal(sales.status,200);
 const [[inc]]=await pool.query('SELECT COUNT(*) n FROM v_incidencias_integridad');assert.equal(inc.n,0);
});
