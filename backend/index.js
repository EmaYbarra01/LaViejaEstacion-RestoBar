import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import morgan from 'morgan';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import cookieParser from 'cookie-parser';
import 'dotenv/config';
import { verificarBaseMySQL } from './src/database/dbConnection.js';
import { pool } from './src/database/mysql/pool.js';
import { initializeSocket } from './src/config/socket.config.js';

// Obtener __dirname en módulos ES
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Importar todas las rutas del sistema
import authRoutes from './src/routes/auth.routes.js';
import usuariosRoutes from './src/routes/usuarios.routes.js';
import productosRoutes from './src/routes/productos.routes.js';
import pedidosRoutes from './src/routes/pedidos.routes.js';
import mesasRoutes from './src/routes/mesas.routes.js';
import reservasRoutes from './src/routes/reservas.routes.js';
import cocinaRoutes from './src/routes/cocina.routes.js';
import comprasRoutes from './src/routes/compras.routes.js';
import cierreCajaRoutes from './src/routes/cierreCaja.routes.js';
import reportesRoutes from './src/routes/reportes.routes.js';
import salesRoutes from './src/routes/sales.routes.js';
import empleadosRoutes from './src/routes/empleados.routes.js';
import dashboardRoutes from './src/routes/dashboard.routes.js';
import mensajesRoutes from './src/routes/mensajes.routes.js';

const app = express();

//middlewares
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:5174,http://localhost:3000')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(morgan('dev'));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(join(__dirname, 'public')));

// Registrar todas las rutas bajo el prefijo /api
app.use('/api/auth', authRoutes);
app.use('/api', authRoutes);
app.use('/api', usuariosRoutes);
app.use('/api', productosRoutes);
app.use('/api', pedidosRoutes);
app.use('/api', mesasRoutes);
app.use('/api/reservas', reservasRoutes);
app.use('/api/cocina', cocinaRoutes);
app.use('/api', comprasRoutes);
app.use('/api', cierreCajaRoutes);
app.use('/api', reportesRoutes);
app.use('/api', salesRoutes);
app.use('/api/empleados', empleadosRoutes);
app.use('/api', dashboardRoutes);
app.use('/api', mensajesRoutes);

// Ruta de bienvenida
app.get('/', (req, res) => {
  res.json({
    version: '1.0.0',
    estado: 'Activo',
    rutas_disponibles: {
      auth: '/api/auth',
      usuarios: '/api/usuarios',
      productos: '/api/productos',
      pedidos: '/api/pedidos',
      mesas: '/api/mesas',
      reservas: '/api/reservas',
      compras: '/api/compras',
      cierreCaja: '/api/cierre-caja',
      reportes: '/api/reportes',
      sales: '/api/sales',
      empleados: '/api/empleados'
    }
  });
});

// Manejo de rutas no encontradas (404)
app.use((req, res) => {
  res.status(404).json({
    mensaje: 'Ruta no encontrada',
    ruta_solicitada: req.originalUrl
  });
});

// Iniciar servidor HTTP con Socket.io
const PORT = process.env.PORT || 4000;
const httpServer = createServer(app);

// Inicializar Socket.io (si está disponible la configuración)
const io = initializeSocket(httpServer);
app.set('io', io);

try { await verificarBaseMySQL(); }
catch(error){console.error('No se pudo iniciar:',error.message);await pool.end();process.exit(1);}

httpServer.listen(PORT, () => {
  console.log(`✅ Servidor activo en el puerto ${PORT}`);
  console.log(`🌐 URL: http://localhost:${PORT}`);
  console.log(`📚 API Docs: http://localhost:${PORT}/api`);
  console.log('📡 Socket.io: inicializado y disponible en app.get("io")');
});
export { app, httpServer };
