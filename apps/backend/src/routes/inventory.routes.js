const router = require('express').Router(); //Router agrupa las rutas de inventario.
const controlador = require('../controllers/inventory.controller'); // Funciones que atienden cada ruta
const { authenticate, authorize } = require('../middlewares/auth.middleware'); //Verifica autenticación y permisos

router.use(authenticate); //Se requiere haber iniciado sesion

//ROLES
const PUEDEN_CONSULTAR = ['admin', 'gerente', 'cajero']; //Roles que pueden consultar las ventas
const PUEDE_ADMINISTRAR = ['admin', 'gerente']; //Roles que pueden administrar el inventario
const PUEDEN_AJUSTAR = ['admin', 'gerente']; //Roles que pueden registrar movimientos de inventario

//RUTAS

router.get('/', authorize(...PUEDEN_CONSULTAR), controlador.listarInventario); //Listar inventario con filtros y búsqueda
router.get('/:id', authorize(...PUEDEN_CONSULTAR), controlador.obtenerInventario); //Obtener un producto del inventario por su ID
router.post('/', authorize(...PUEDEN_ADMINISTRAR), controlador.crearInventario); //Registrar un nuevo producto en inventario
router.put('/:id', authorize(...PUEDEN_ADMINISTRAR), controlador.actualizarInventario); //Actualizar información de un producto
router.delete('/:id', authorize(...PUEDEN_ADMINISTRAR), controlador.eliminarInventario); //Eliminar un producto del inventario
router.post('/:id/adjust', authorize(...PUEDEN_AJUSTAR), controlador.ajustarInventario); //Registrar entrada, salida, merma o conteo
router.get('/alerts/low-stock', authorize(...PUEDEN_CONSULTAR), controlador.alertasStockBajo); //Consultar productos con existencias bajas
router.get('/movements', authorize(...PUEDEN_CONSULTAR), controlador.listarMovimientos); //Consultar historial de movimientos de inventario

module.exports = router;