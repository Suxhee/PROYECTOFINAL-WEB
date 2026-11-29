const router = require('express').Router(); // Router agrupa las rutas de este recurso.
const controlador = require('../controllers/payroll.controller');  // Funciones que atienden cada ruta.
const { authenticate, authorize } = require('../middlewares/auth.middleware'); // authenticate: exige token valido. authorize: exige que el rol sea uno de los indicados.


router.use(authenticate, authorize('admin', 'gerente'));// solo para admin y gerente.

// --- Empleados ---
router.get('/employees', controlador.listarEmpleados); // listar
router.get('/employees/:id', controlador.obtenerEmpleado); // detalle
router.post('/employees', controlador.crearEmpleado); // crear
router.put('/employees/:id', controlador.actualizarEmpleado); // editar
router.delete('/employees/:id', controlador.desactivarEmpleado); // desactivar

// --- Planilla ---
router.post('/generate', controlador.generarPlanilla); // generar planilla de una quincena
router.get('/periods', controlador.listarPlanillas); // listar periodos (planillas)
router.post('/periods', controlador.generarPlanilla); // generar la planilla de un periodo
router.get('/periods/:id', controlador.obtenerPlanilla); // detalle de un periodo
router.get('/', controlador.listarPlanillas); // listar planillas
router.get('/:id/payslip/:employeeId', controlador.obtenerBoleta); // boleta de un empleado
router.get('/:id', controlador.obtenerPlanilla); // detalle de una planilla
router.patch('/:id/pay', controlador.pagarPlanilla); // marcar como pagada
router.delete('/:id', controlador.eliminarPlanilla); // eliminar (solo si no est pagada)

module.exports = router;
