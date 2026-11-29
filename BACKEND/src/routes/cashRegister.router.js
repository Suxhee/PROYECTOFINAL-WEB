const router = require('express').Router();// Router agrupa las rutas de este recurso
const controlador = require('../controllers/cashRegister.controller');// Funciones que atienden cada ruta.
const { authenticate, authorize } = require('../middlewares/auth.middleware'); // authenticate: exige token valido. authorize: exige que el rol sea uno de los indicados.

router.use(authenticate);// Todas las rutas requieren haber iniciado sesion.

const PUEDEN_USAR_CAJA = ['admin', 'gerente', 'cajero']; // Roles que pueden usar la caja.

router.post('/open', authorize(...PUEDEN_USAR_CAJA), controlador.abrirCaja); // abrir caja con fondo inicial
router.get('/current', authorize(...PUEDEN_USAR_CAJA), controlador.cajaActual); // mi caja abierta
router.post('/close', authorize(...PUEDEN_USAR_CAJA), controlador.cerrarCaja); // cerrar y cuadrar caja
router.get('/status', authorize(...PUEDEN_USAR_CAJA), controlador.estadoCaja); // tengo caja abierta?
router.get('/summary', authorize(...PUEDEN_USAR_CAJA), controlador.cajaActual); // resumen en vivo del turno actual

// Historial
router.get('/', authorize(...PUEDEN_USAR_CAJA), controlador.listarCajas); // listar cajas
router.get('/:id', authorize(...PUEDEN_USAR_CAJA), controlador.obtenerCaja); // detalle de una caja

module.exports = router;