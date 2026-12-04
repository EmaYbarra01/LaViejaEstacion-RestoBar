# Backend — La Vieja Estación

Express, Socket.IO y MySQL 8.0.16 o posterior. Todo el servidor usa MySQL; no requiere MongoDB, Atlas ni MONGODB_URI. Las referencias antiguas están en legacy-mongo como archivos de texto que no se ejecutan.

## Instalación existente

Conservar el .env actual y hacer un respaldo de MySQL. En backend:

```powershell
npm ci
npm run db:mysql:migrate:final
npm run db:mysql:migrate:historial-empleados
npm run db:mysql:audit
npm run db:mysql:check
npm run dev
```

No ejecutar db:mysql:setup ni INSTALAR_BASE_DATOS.sql en una base con datos. La migración final aplica las actualizaciones 005, 006, 007 y 009; no recarga datos iniciales. La migración 009 permite varios movimientos de pago por período y agrega fecha de registro. Si ya ejecutaste la migración final antes de recibir estos cambios, ejecutá `npm run db:mysql:migrate:pagos-empleado`. Los pagos anteriores se conservan; su fecha de registro queda vacía porque no estaba almacenada.

La migración del historial de empleados debe ejecutarse con la aplicación detenida y sin otras escrituras en las tablas de usuarios o empleados. Crea un estado inicial y registra los cambios posteriores; no reconstruye estados previos. La instalación puede repetirse sin reiniciar el historial.

## Base nueva de desarrollo

```powershell
npm ci
npm run db:mysql:setup
npm run db:mysql:check
```

Setup requiere una base vacía y carga datos de demostración. No es un importador de MongoDB.

## Variables

MYSQL_HOST (127.0.0.1), MYSQL_PORT (3306), MYSQL_USER (root), MYSQL_PASSWORD, MYSQL_DATABASE (la_vieja_estacion), JWT_SECRET_KEY y PORT (4000). Los scripts de instalación y migración utilizan la base la_vieja_estacion. SMTP (`EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`, `FRONTEND_URL`) se conserva para notificaciones de reservas y pedidos; no se usa para restablecer contraseñas. No subir .env ni exportaciones de datos a GitHub.

La recuperación pública por correo y token está deshabilitada. SuperAdministrador restablece contraseñas desde el panel mediante `PATCH /api/usuarios/:id/password` con `newPassword`; la operación valida y hashea la clave, no devuelve el hash e invalida tokens pendientes de esa cuenta. Los antiguos endpoints públicos responden 404.

## Funciones migradas

Usuarios/login, productos, mesas, pedidos internos/públicos, cocina, reservas, compras, caja, cierres, reportes, dashboard, empleados, asistencias, inasistencias, pagos del personal, mensajes entre gerente y superadministrador, restablecimiento administrativo de contraseñas y sales.

El identificador público de un empleado corresponde al ID del usuario. Su ID de legajo SQL se utiliza internamente al relacionar jornadas y pagos. No se expone password_hash en las respuestas. Los usuarios con historial relacionado se desactivan: las claves foráneas bloquean una eliminación que destruiría referencias.

El filtro histórico de estados es exclusivo de SuperAdministrador. Usa el estado al cierre del día en horario UTC-03:00; para el día actual usa lo registrado hasta ese momento. Las fechas anteriores al inicio no tienen información y el primer día está cubierto solo desde la hora indicada. El historial conserva nombre, apellido, correo, cargo y estado incluso si el usuario se elimina, y la vista histórica es de solo lectura. Los empleados eliminados se muestran en las fechas en que existían, no después de su eliminación. La retención de esos datos requiere políticas de acceso y conservación adecuadas.

Sales conserva la API heredada y sus tablas ventas/detalle_venta. No se suma a reportes de caja: no hay una acreditación de pago equivalente a pagos_pedido. El POS y el menú público siguen el circuito pedidos → entrega → cobro. No mezclar ambos circuitos ni registrar dos veces una venta.

## Historiales pendientes

Ver scripts/mysql/IMPORTAR_HISTORIALES.md. La tabla `recuperaciones_password` se conserva para invalidar tokens históricos al restablecer una contraseña desde Superadmin; no se emiten ni aceptan tokens públicos. El código SQL no importa automáticamente las colecciones del servidor MongoDB.

## Verificación

```powershell
npm run db:mysql:audit
npm run db:mysql:check
npm run test:mysql
```

Sin MYSQL_TESTS=1, las pruebas de integración SQL se omiten. Para desarrolladores: MYSQL_TESTS=1 habilita esas pruebas; los tests anteriores usan una base de desarrollo con los datos iniciales y no deben ejecutarse sobre datos reales. modulosFinales.test.js crea y elimina una base aislada final_prueba_* y necesita permisos CREATE/DROP DATABASE.
