# Base relacional MySQL

El servidor usa esta base en todas sus rutas. MySQL 8.0.16 o posterior; probado en 8.0.46. Nombre: la_vieja_estacion.

- 001_schema.sql: tablas normalizadas y claves foráneas.
- 002_integridad.sql: validaciones, triggers y vistas del circuito de caja.
- 003_datos_iniciales.sql: datos de demostración, solo al crear una base vacía.
- 004_verificacion.sql: consultas de comprobación.
- 005_compras_pagos.sql: actualización incremental de compras.
- 006_pedidos_publicos.sql: datos de contacto, domicilio y solicitudes públicas.
- 007_modulos_restantes.sql: roles históricos de mensajes, nombres históricos de ventas y control de importaciones.
- 009_pagos_empleado_movimientos.sql: habilita varios movimientos por período y añade la fecha de registro sin alterar los pagos existentes.
- 010_pedidos_para_llevar.sql: añade la modalidad pública «Para llevar» sin modificar los pedidos existentes.
- 011_distribucion_mesas.sql: configura las 16 mesas del salón y patio exterior sin borrar estados, QR ni pedidos.

Distribución: mesas 1–8 para 2 personas, 9–12 para 4 y 13–16 en Patio Exterior con capacidad máxima de 8. El sistema también permite asignar las mesas del patio a grupos menores si están disponibles; las reservas normales admiten hasta 8 personas y los grupos mayores se coordinan como evento especial.

Para aplicar solo la distribución de mesas en una instalación existente, ejecutar `npm run db:mysql:migrate:mesas` desde backend; `npm run db:mysql:migrate:final` también la incluye. La migración actualiza las capacidades y zonas de las mesas 1–16 sin borrar estados, QR ni pedidos, y deja sin mesa asignada solo las reservas futuras activas que exceden la capacidad nueva. Para actualizar únicamente movimientos de pagos de empleados, ejecutar `npm run db:mysql:migrate:pagos-empleado`. No ejecutar la instalación completa sobre una base con datos. Los pagos ya registrados mantienen sus valores y fechas de pago; su fecha de registro se muestra como no disponible porque no se almacenaba.

INSTALAR_BASE_DATOS.sql contiene el esquema, integridad, ejemplos y actualizaciones para una base NUEVA. No importa datos de Mongo. Los registros existentes de empleados, asistencias, inasistencias, pagos_empleado, mensajes, recuperaciones_password, ventas y detalle_venta son usados por los controladores MySQL. `recuperaciones_password` se conserva para eliminar tokens pendientes al cambiar la clave desde Superadmin; no se emiten ni verifican enlaces de recuperación por correo.
