const router = require('express').Router(); // Router agrupa las rutas de este recurso.
const controlador = require('../controllers/auth.controller');
const { auth: authenticate } = require('../middlewares/auth');
const { roles: authorize } = require('../middlewares/roles');
//RUTAS

router.post('/login', controlador.iniciarSesion); // Iniciar sesión
router.post('/register', authenticate, authorize('admin'), controlador.registrar); // Registrar usuario (solo admin) 
router.get('/me', authenticate, controlador.perfil); // Obtener perfil del usuario autenticado

module.exports = router;







