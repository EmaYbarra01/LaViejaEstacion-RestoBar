import { Router } from 'express';
import {
    obtenerUsuarios,
    obtenerUnUsuario,
    obtenerUsuariosPorRol,
    crearUsuario,
    actualizarUsuario,
    restablecerPasswordUsuario,
    eliminarUsuario,
    login,
    getMe
    // TODO: Implementar estas funciones en usuarios.controllers.js
    // activarDesactivarUsuario,
    // cambiarPassword,
    // obtenerPerfil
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

// La administración de cuentas y sus datos queda reservada al SuperAdministrador.
router.get('/usuarios', verificarToken, verificarRol(['SuperAdministrador']), obtenerUsuarios);
router.get('/usuarios/rol/:rol', verificarToken, verificarRol(['SuperAdministrador']), obtenerUsuariosPorRol);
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

// Eliminar usuario (Solo Administrador)
router.delete('/usuarios/:id', verificarToken, verificarRol(['SuperAdministrador']), eliminarUsuario);

// TODO: Implementar estas rutas cuando se implementen las funciones
// HU12: Activar/desactivar usuario
// router.patch('/usuarios/:id/estado', verificarToken, verificarRol(['SuperAdministrador', 'Gerente']), activarDesactivarUsuario);

export default router;    
