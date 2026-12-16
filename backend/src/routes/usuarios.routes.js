import { Router } from 'express';
import {
    obtenerUsuarios,
    obtenerUnUsuario,
    obtenerUsuariosPorRol,
    crearUsuario,
    actualizarUsuario,
    restablecerPasswordUsuario,
    actualizarEstadoUsuario,
    eliminarUsuario,
    login,
    getMe
} from '../controllers/usuarios.controllers.js';
import validarUsuario from '../helpers/validarUsuario.js';
import verificarToken from '../auth/token-verify.js';
import verificarRol from '../auth/verificar-rol.js';

const router = Router();

/**
 * Rutas de Usuarios para La Vieja Estación - RestoBar
 * Implementa: HU12, RN5, RF6
 */

// Rutas de acceso directo para compatibilidad con frontend
// Estas rutas duplican las de /api/auth/* para evitar errores de cliente
router.post('/login', login);
router.get('/me', verificarToken, getMe);

// Gerencia y SuperAdministrador pueden gestionar el estado de las cuentas.
router.get('/usuarios', verificarToken, verificarRol(['SuperAdministrador', 'Gerente']), obtenerUsuarios);
router.get('/usuarios/rol/:rol', verificarToken, verificarRol(['SuperAdministrador', 'Gerente']), obtenerUsuariosPorRol);
// router.get('/usuarios/perfil', verificarToken, obtenerPerfil); // TODO: Implementar obtenerPerfil en el controlador
router.get('/usuarios/:id', verificarToken, verificarRol(['SuperAdministrador']), obtenerUnUsuario);

// HU12: Crear, editar usuarios y asignar roles (Solo SuperAdministrador)
router.post('/usuarios', verificarToken, verificarRol(['SuperAdministrador']), validarUsuario, crearUsuario);
router.put('/usuarios/:id', verificarToken, verificarRol(['SuperAdministrador']), validarUsuario, actualizarUsuario);
router.patch(
    '/usuarios/:id/password',
    verificarToken,
    verificarRol(['SuperAdministrador']),
    restablecerPasswordUsuario
);
router.patch(
    '/usuarios/:id/estado',
    verificarToken,
    verificarRol(['SuperAdministrador', 'Gerente']),
    actualizarEstadoUsuario
);

// Eliminar usuario (Solo Administrador)
router.delete('/usuarios/:id', verificarToken, verificarRol(['SuperAdministrador']), eliminarUsuario);

export default router;    
