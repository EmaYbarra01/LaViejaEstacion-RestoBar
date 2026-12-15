/**
 * Rutas de Reservas
 * Define todos los endpoints para la gestión de reservas
 */

import express from 'express';
const router = express.Router();

import {
  crearReserva,
  solicitarAccesoReservas,
  canjearAccesoReservas,
  obtenerReservas,
  obtenerReservaPorId,
  actualizarReserva,
  cancelarReserva,
  cancelarReservaPropia,
  confirmarReserva,
  completarReserva,
  obtenerReservasPorFecha,
  confirmarReservaToken,
  cancelarReservaToken,
  verificarDisponibilidad,
  obtenerReservasPropias
} from '../controllers/reservas.controllers.js';
import verificarToken from '../auth/token-verify.js';
import { requireRole } from '../middlewares/requireRole.middleware.js';
import {
  limitarSolicitudesAccesoReservas,
  verificarSesionReservasCliente
} from '../middlewares/reservaCliente.middleware.js';

const requireManagement = [verificarToken, requireRole(['SuperAdministrador', 'Gerente'])];
const requireReservationOperations = [verificarToken, requireRole(['Cajero', 'Gerente', 'SuperAdministrador'])];

/**
 * @route   POST /api/reservas
 * @desc    Crear una nueva reserva
 * @access  Public
 */
router.post('/', crearReserva);

router.post('/cliente/acceso', limitarSolicitudesAccesoReservas, solicitarAccesoReservas);
router.post('/cliente/sesion', canjearAccesoReservas);
router.get('/cliente', verificarSesionReservasCliente, obtenerReservasPropias);
router.delete('/cliente/:id', verificarSesionReservasCliente, cancelarReservaPropia);

/**
 * @route   GET /api/reservas/confirmar/:token
 * @desc    Confirmar reserva mediante token del email
 * @param   token - Token de confirmación
 * @access  Public
 */
router.get('/confirmar/:token', confirmarReservaToken);

/**
 * @route   GET /api/reservas/cancelar/:token
 * @desc    Cancelar reserva mediante token del email
 * @param   token - Token de confirmación
 * @access  Public
 */
router.get('/cancelar/:token', cancelarReservaToken);

/**
 * @route   GET /api/reservas/disponibilidad/:fecha/:hora
 * @desc    Verificar disponibilidad de mesas para fecha y hora
 * @param   fecha - Fecha en formato YYYY-MM-DD
 * @param   hora - Hora en formato HH:MM
 * @query   comensales - Número de comensales (opcional)
 * @access  Public
 */
router.get('/disponibilidad/:fecha/:hora', verificarDisponibilidad);

/**
 * @route   GET /api/reservas
 * @desc    Obtener todas las reservas (con filtros opcionales)
 * @query   estado - Filtrar por estado (Pendiente, Confirmada, Cancelada, Completada)
 * @query   fecha - Filtrar por fecha (YYYY-MM-DD)
 * @query   fechaParcial - Filtrar por prefijo de fecha DDMMYYYY
 * @query   page - Número de página (default: 1)
 * @query   limit - Límite de resultados por página (default: 50)
 * @access  Gerente o SuperAdministrador
 */
router.get('/', ...requireManagement, obtenerReservas);

/**
 * @route   GET /api/reservas/fecha/:fecha
 * @desc    Obtener reservas por fecha específica
 * @param   fecha - Fecha en formato YYYY-MM-DD
 * @access  Cajero, Gerente o SuperAdministrador
 */
router.get('/fecha/:fecha', ...requireReservationOperations, obtenerReservasPorFecha);

/**
 * @route   GET /api/reservas/:id
 * @desc    Obtener una reserva por ID
 * @access  Gerente o SuperAdministrador
 */
router.get('/:id', ...requireManagement, obtenerReservaPorId);

/**
 * @route   PUT /api/reservas/:id
 * @desc    Actualizar una reserva
 * @access  Gerente o SuperAdministrador
 */
router.put('/:id', ...requireManagement, actualizarReserva);

/**
 * @route   DELETE /api/reservas/:id
 * @desc    Cancelar una reserva
 * @access  Gerente o SuperAdministrador
 */
router.delete('/:id', ...requireManagement, cancelarReserva);

/**
 * @route   PATCH /api/reservas/:id/confirmar
 * @desc    Confirmar una reserva pendiente
 * @access  Gerente o SuperAdministrador
 */
router.patch('/:id/confirmar', ...requireManagement, confirmarReserva);

/**
 * @route   PATCH /api/reservas/:id/completar
 * @desc    Marcar una reserva como completada
 * @access  Gerente o SuperAdministrador
 */
router.patch('/:id/completar', ...requireManagement, completarReserva);

export default router;
