const router = require('express').Router();// Router agrupa las rutas de este recurso
const controlador = require('../controllers/cashRegister.controller');// Funciones que atienden cada ruta.
const { auth: authenticate, requirePasswordChangeComplete } = require('../middlewares/auth');
const { roles: authorize } = require('../middlewares/roles');

router.use(authenticate, requirePasswordChangeComplete);// Todas las rutas requieren una sesión con contraseña actualizada.

const PUEDEN_USAR_CAJA = ['admin', 'gerente', 'cajero']; // Roles que pueden usar la caja.

router.post('/open', authorize(...PUEDEN_USAR_CAJA), controlador.abrirCaja); // abrir caja con fondo inicial
router.get('/current', authorize(...PUEDEN_USAR_CAJA), controlador.cajaActual); // mi caja abierta
router.post('/close', authorize(...PUEDEN_USAR_CAJA), controlador.cerrarCaja); // cerrar y cuadrar caja
router.get('/status', authorize(...PUEDEN_USAR_CAJA), controlador.estadoCaja); // tengo caja abierta?
router.get('/summary', authorize(...PUEDEN_USAR_CAJA), controlador.cajaActual); // resumen en vivo del turno actual

// Historial
router.get('/', authorize(...PUEDEN_USAR_CAJA), controlador.listarCajas); // listar cajas
router.get('/available', authorize(...PUEDEN_USAR_CAJA), controlador.listarDisponibles);
router.get('/active', authorize(...PUEDEN_USAR_CAJA), controlador.listarActivas);
router.get('/history', authorize(...PUEDEN_USAR_CAJA), controlador.listarCierres);
router.get('/movements', authorize(...PUEDEN_USAR_CAJA), controlador.listarMovimientos);
router.post('/movements', authorize(...PUEDEN_USAR_CAJA), controlador.registrarMovimiento);
router.get('/:id/activity', authorize(...PUEDEN_USAR_CAJA), controlador.listarActividad);
router.get('/:id', authorize(...PUEDEN_USAR_CAJA), controlador.obtenerCaja); // detalle de una caja

module.exports = router;
