const router = require('express').Router(); // Router agrupa las rutas de este recurso.
const controlador = require('../controllers/payroll.controller');  // Funciones que atienden cada ruta.
const { auth: authenticate, requirePasswordChangeComplete } = require('../middlewares/auth');
const { roles: authorize } = require('../middlewares/roles');


router.use(authenticate, requirePasswordChangeComplete, authorize('admin', 'rrhh'));// solo para admin y gerente.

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
router.patch('/periods/:id/pay', controlador.pagarPlanilla); // marcar como pagada desde el historial
router.get('/', controlador.listarPlanillas); // listar planillas
router.get('/:id/payslip/:employeeId', controlador.obtenerBoleta); // boleta de un empleado
router.get('/:id', controlador.obtenerPlanilla); // detalle de una planilla
router.patch('/:id/pay', controlador.pagarPlanilla); // marcar como pagada
router.delete('/:id', controlador.eliminarPlanilla); // eliminar (solo si no est pagada)

module.exports = router;
