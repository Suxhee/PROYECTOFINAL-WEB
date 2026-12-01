const payrollService = require('../services/payrollOperations.service');
const { success } = require('../utils/httpResponse');

const listarEmpleados = async (req, res) =>
  success(res, await payrollService.listEmployees(req.user.branchId));

const obtenerEmpleado = async (req, res) =>
  success(res, await payrollService.getEmployee(req.user.branchId, req.params.id));

const listarPlanillas = async (req, res) =>
  success(res, await payrollService.listPayrolls(req.user.branchId));

const obtenerPlanilla = async (req, res) =>
  success(res, await payrollService.getPayroll(req.user.branchId, req.params.id));

const obtenerBoleta = async (req, res) =>
  success(
    res,
    await payrollService.getPayslip(req.user.branchId, req.params.id, req.params.employeeId),
  );

const crearEmpleado = async (req, res) =>
  success(res, await payrollService.saveEmployee(req.body, req.user), 201);

const actualizarEmpleado = async (req, res) =>
  success(
    res,
    await payrollService.saveEmployee(req.body, req.user, req.params.id),
  );

const desactivarEmpleado = async (req, res) =>
  success(res, await payrollService.deactivateEmployee(req.params.id, req.user));

const generarPlanilla = async (req, res) =>
  success(res, await payrollService.generatePayroll(req.body, req.user), 201);

const pagarPlanilla = async (req, res) =>
  success(res, await payrollService.payPayroll(req.user.branchId, req.params.id));

const eliminarPlanilla = async (req, res) =>
  success(res, await payrollService.cancelPayroll(req.user.branchId, req.params.id));

module.exports = {
  listarEmpleados,
  obtenerEmpleado,
  listarPlanillas,
  obtenerPlanilla,
  obtenerBoleta,
  crearEmpleado,
  actualizarEmpleado,
  desactivarEmpleado,
  generarPlanilla,
  pagarPlanilla,
  eliminarPlanilla,
};
