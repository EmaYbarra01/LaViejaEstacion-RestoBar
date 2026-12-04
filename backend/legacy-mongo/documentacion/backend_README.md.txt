# Backend CRUD COM-12

Backend API REST construido con Node.js, Express y MongoDB para gestión de productos, usuarios y ventas.

> Documento histórico de la implementación MongoDB. La recuperación de contraseña por Gmail/correo descrita aquí fue retirada; en la aplicación actual la gestiona Superadmin desde el panel.

## 🚀 Tecnologías

- **Node.js** - Entorno de ejecución
- **Express** - Framework web
- **MongoDB** - Base de datos NoSQL
- **Mongoose** - ODM para MongoDB
- **bcryptjs** - Encriptación de contraseñas
- **jsonwebtoken** - Autenticación JWT
- **express-validator** - Validación de datos
- **nodemailer** - Envío de notificaciones por correo (no restablece contraseñas)
- **dotenv** - Variables de entorno

## 📋 Requisitos previos

- Node.js (v22 o superior)
- MongoDB (local o Atlas)
- Cuenta SMTP/Gmail (solo para notificaciones de reservas/pedidos)

## 🔧 Instalación

1. Clonar el repositorio:
```bash
git clone https://github.com/NahuFed/la-vieja-estacion-restobar.git
cd la-vieja-estacion-restobar
```

2. Instalar dependencias:
```bash
npm install
```

3. Configurar variables de entorno (ver sección siguiente)

4. Iniciar el servidor:
```bash
npm start
```

## ⚙️ Configuración de Variables de Entorno

Crea un archivo `.env` en la raíz del proyecto basándote en `.env.example`:

```bash
# Copia el archivo de ejemplo y edítalo con tus valores
cp .env.example .env
```

Luego edita el archivo `.env` con tus valores reales:

```env
# Base de datos MongoDB
MONGODB_URI=mongodb+srv://<usuario>:<password>@<cluster>.mongodb.net/la-vieja-estacion-restobar?retryWrites=true&w=majority

# Configuración de Email (Nodemailer con Gmail)
EMAIL_USER=tu.email@gmail.com
EMAIL_PASS=xxxx xxxx xxxx xxxx
EMAIL_FROM=tu.email@gmail.com

# URL del Frontend (para enlaces en emails)
FRONTEND_URL=http://localhost:5173

# Puerto del servidor (opcional)
PORT=3000

# Clave secreta para JWT (opcional)
JWT_SECRET=tu_clave_secreta_aqui
```

> 💡 **Tip**: Usa `.env.example` como plantilla. Nunca subas tu archivo `.env` al repositorio.

## 📧 Notificaciones por correo

Nodemailer puede seguir configurándose para notificaciones no relacionadas con contraseñas. No enviar solicitudes de recuperación: el flujo público por correo/token y sus endpoints fueron retirados. Los cambios de contraseña se gestionan desde el panel de Superadmin.

## 📁 Estructura del proyecto

```
la-vieja-estacion-restobar/
├── src/
│   ├── auth/                    # Autenticación y autorización
│   │   ├── token-sign.js
│   │   ├── token-verify.js
│   │   └── verificar-rol.js
│   ├── config/                  # Configuraciones
│   │   └── nodemailer.config.js
│   ├── controllers/             # Controladores
│   │   ├── products.controllers.js
│   │   ├── users.controllers.js
│   │   ├── sales.controllers.js
│   │   └── auth.controllers.js
│   ├── database/                # Conexión a BD
│   │   └── dbConnection.js
│   ├── helpers/                 # Funciones auxiliares
│   │   ├── validarProducto.js
│   │   ├── validarUsuario.js
│   │   └── resultadoValidacion.js
│   ├── models/                  # Modelos de Mongoose
│   │   ├── productsSchema.js
│   │   ├── usersSchema.js
│   │   ├── salesSchema.js
│   │   └── passwordResetSchema.js
│   └── routes/                  # Rutas de la API
│       ├── products.routes.js
│       ├── users.routes.js
│       ├── sales.routes.js
│       └── auth.routes.js
├── public/                      # Archivos estáticos
├── .env                         # Variables de entorno (no subir a git)
├── .gitignore
├── index.js                     # Punto de entrada
├── package.json
└── README.md
```

## 🔐 API Endpoints

### Autenticación

```
POST   /api/auth/login              # Login de usuario
POST   /api/auth/register           # Registro de usuario
# Los endpoints públicos de recuperación por email/token ya no existen
```

### Usuarios

```
GET    /api/users                   # Obtener todos los usuarios (admin)
GET    /api/users/:id               # Obtener usuario por ID
POST   /api/users                   # Crear usuario (admin)
PUT    /api/users/:id               # Actualizar usuario
DELETE /api/users/:id               # Eliminar usuario (admin)
```

### Productos

```
GET    /api/products                # Obtener todos los productos
GET    /api/products/:id            # Obtener producto por ID
POST   /api/products                # Crear producto (admin)
PUT    /api/products/:id            # Actualizar producto (admin)
DELETE /api/products/:id            # Eliminar producto (admin)
```

### Ventas

```
GET    /api/sales                   # Obtener todas las ventas (admin)
GET    /api/sales/:id               # Obtener venta por ID
POST   /api/sales                   # Crear venta
```

## 🔒 Roles y Permisos

- **user**: Usuario regular (puede ver productos, hacer compras)
- **admin**: Administrador (puede gestionar productos y usuarios)
- **superadmin**: Super administrador (acceso total)

## 🛠️ Scripts disponibles

```bash
npm start          # Iniciar servidor en producción
npm run dev        # Iniciar servidor en desarrollo (con nodemon)
```

## 📝 Notas de desarrollo

- Todas las contraseñas se encriptan con bcrypt antes de guardarse
- Los tokens JWT tienen una expiración de 24 horas
- El restablecimiento de contraseña se gestiona desde el panel de Superadmin
- El stock de productos se actualiza automáticamente al crear una venta
- El servidor exige `MONGODB_URI`; si falta, no usa localhost por defecto

## 🤝 Contribuir

1. Fork el proyecto
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

## � Verificar Conexiones

### Verificar conexión a MongoDB

Ejecuta el siguiente comando para comprobar que MongoDB está conectado:

```bash
node scripts/checkDb.js
```

Deberías ver algo como:
```
✅ Conectado a MongoDB. Base de datos: la-vieja-estacion-restobar
Estado (readyState): 1 (1 = conectado)
```

### Solución de problemas comunes

#### Error: "Missing credentials for PLAIN"

Si ves este error de Nodemailer, significa que las variables de entorno `EMAIL_USER`, `EMAIL_PASS` o `EMAIL_FROM` no están configuradas:

1. Verifica que tienes un archivo `.env` en la carpeta `backend`
2. Asegúrate de que las variables estén definidas correctamente
3. Reinicia el servidor después de crear/editar el `.env`

El sistema ahora incluye validación automática y usará un transportador de desarrollo (sin enviar correos reales) si faltan las credenciales, evitando que la aplicación falle.

#### MongoDB no conecta

Si MongoDB no se conecta:

1. Verifica que MongoDB esté corriendo: `mongod --version`
2. Comprueba la URI en `.env`: `MONGODB_URI`
3. Para MongoDB local usa: `mongodb://localhost:27017/la-vieja-estacion-restobar`
4. Para MongoDB Atlas usa la URI completa con credenciales

## �📄 Licencia

Este proyecto es parte del curso de la UTN - Tecnicatura Universitaria en Programación.

## 👥 Autores

- Comisión 12 - UTN TUP

## 📞 Contacto

Para preguntas o soporte, contacta al equipo de desarrollo.
