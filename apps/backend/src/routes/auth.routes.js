const express = require('express').Router(); // Router agrupa las rutas de este recurso.
const controlador = require('../controllers/auth.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware'); // authenticate exige token válido y authorize verifica el rol.

//RUTAS

router.post('/login', iniciarSesion); // Iniciar sesión
router.post('/register', authenticate, authorize('admin'), controlador.registrar); // Registrar usuario (solo admin) 
router.get('/me', authenticate, controlador.perfil); // Obtener perfil del usuario autenticado

module.exports = router;







