const router = require('express').Router(); // Router agrupa las rutas de este
const controlador = require('../controllers/purchases.controller'); // Funciones que atienden cada ruta.
const { authenticate, authorize } = require('../middlewares/auth.middleware'); // authenticate: exige token valido. authorize: exige que el rol sea uno de los indicados.

router.use(authenticate, authorize('admin', 'gerente')); // Todo este modulo es solo para admin y gerente.

// --- Proveedores ---
router.get('/suppliers', controlador.listarProveedores); // listar
router.post('/suppliers', controlador.crearProveedor); // crear
router.put('/suppliers/:id', controlador.actualizarProveedor); // editar

// --- Cuentas por pagar ---
router.get('/payables', controlador.cuentasPorPagar);

// --- Compras ---
router.get('/', controlador.listarCompras); // listar con filtros
router.get('/:id', controlador.obtenerCompra); // detalle
router.post('/', controlador.crearCompra); // registrar compra (sube el stock)
router.patch('/:id/pay', controlador.pagarCompra); // marcar como pagada

module.exports = router;
