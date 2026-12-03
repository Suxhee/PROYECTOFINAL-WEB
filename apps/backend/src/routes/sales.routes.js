const router = require('express').Router(); 
const controlador = require('../controllers/sales.controller');
const { auth: authenticate, requirePasswordChangeComplete } = require('../middlewares/auth');
const { roles: authorize } = require('../middlewares/roles');

router.use(authenticate, requirePasswordChangeComplete); //Se requiere haber iniciado sesion y cambiado la contraseña temporal

//ROLES
const PUEDEN_VENDER = ['admin', 'gerente', 'cajero']; //Roles que pueden realizar operaciones de venta
const PUEDEN_CONSULTAR = ['admin', 'gerente', 'cajero']; //Roles que pueden consultar las ventas
const PUEDEN_ANULAR = ['admin','gerente']; //Roles que pueden anular ventas

//RUTAS
router.post('/', authorize(...PUEDEN_VENDER), controlador.crearVenta); // Registrar una venta.
router.get('/', authorize(...PUEDEN_CONSULTAR), controlador.listarVentas); //Listar ventas con filtros y paginación.
router.get('/summary/daily', authorize(...PUEDEN_CONSULTAR), controlador.resumenDiario); //Obtener resumen diario de ventas.
router.get('/:id', authorize(...PUEDEN_CONSULTAR), controlador.obtenerVenta); //Obtener el detalle de una venta específica.
router.patch('/:id/void', authorize(...PUEDEN_ANULAR), controlador.anularVenta); //Anular una venta (solo admin y gerente).

module.exports = router;

