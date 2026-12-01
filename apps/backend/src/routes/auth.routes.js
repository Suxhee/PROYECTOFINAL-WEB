const router = require('express').Router(); // Router agrupa las rutas de este recurso.
const controlador = require('../controllers/auth.controller');
const {
  auth: authenticate,
  requirePasswordChangeComplete,
} = require('../middlewares/auth');
const { roles: authorize } = require('../middlewares/roles');
//RUTAS

const { rateLimit } = require('express-rate-limit');
router.post('/login', rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:true,legacyHeaders:false,message:{success:false,message:'Demasiados intentos. Intenta más tarde.'}}), controlador.iniciarSesion); // Iniciar sesión
router.post('/change-password', authenticate, controlador.cambiarPassword);
router.post('/employees/:employeeId/password', authenticate, requirePasswordChangeComplete, authorize('admin'), controlador.restablecerPasswordEmpleado);
router.post('/switch-branch', authenticate, requirePasswordChangeComplete, controlador.cambiarSucursal);
router.post('/register', authenticate, requirePasswordChangeComplete, authorize('admin'), controlador.registrar); // Registrar usuario (solo admin)
router.get('/me', authenticate, requirePasswordChangeComplete, controlador.perfil); // Obtener perfil del usuario autenticado
router.post('/logout', authenticate, controlador.cerrarSesion);
module.exports = router;







