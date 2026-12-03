const router = require('express').Router(); //Router agrupa las rutas de inventario.
const controlador = require('../controllers/inventory.controller'); // Funciones que atienden cada ruta
const { auth: authenticate, requirePasswordChangeComplete } = require('../middlewares/auth');
const { roles: authorize } = require('../middlewares/roles');
router.use(authenticate, requirePasswordChangeComplete); //Se requiere haber iniciado sesion y cambiado la contraseña temporal

//ROLES
const PUEDEN_CONSULTAR = ['admin', 'gerente', 'cajero', 'bodega', 'compras', 'rrhh']; //Roles que pueden consultar el stock
const PUEDEN_ADMINISTRAR = ['admin', 'gerente']; //Roles que pueden administrar el inventario
const PUEDEN_AJUSTAR = ['admin', 'gerente', 'bodega']; //Roles que pueden registrar movimientos de inventario

//RUTAS

router.get('/', authorize(...PUEDEN_CONSULTAR), controlador.listarInsumos);//Listar inventario con filtros y busqueda
router.get('/alerts/low-stock', authorize(...PUEDEN_CONSULTAR), controlador.alertasStockBajo);//Obtener un producto del inventario por su ID
router.get('/movements', authorize(...PUEDEN_CONSULTAR), controlador.listarMovimientos);//Registrar un nuevo producto en inventario
router.get('/:id', authorize(...PUEDEN_CONSULTAR), controlador.obtenerInsumo);//Actualizar informacion de un producto
router.post('/', authorize(...PUEDEN_ADMINISTRAR), controlador.crearInsumo);//Eliminar un producto del inventario
router.put('/:id', authorize(...PUEDEN_ADMINISTRAR), controlador.actualizarInsumo);//Registrar entrada, salida, merma o conteo
router.delete('/:id', authorize(...PUEDEN_ADMINISTRAR), controlador.eliminarInsumo);//Consultar productos con existencias bajas
router.post('/:id/adjust', authorize(...PUEDEN_AJUSTAR), controlador.ajustarStock); //Consultar historial de movimientos de inventario

module.exports = router;