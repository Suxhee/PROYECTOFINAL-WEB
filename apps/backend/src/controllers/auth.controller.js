const authService = require('../services/auth.service');
const { success } = require('../utils/httpResponse');

const registrar = async (req, res) =>
  success(res, await authService.register(req.body, req.user), 201);

const iniciarSesion = async (req, res) =>
  success(res, await authService.login(req.body));

const perfil = (req, res) => success(res, req.user);

const cerrarSesion = async (req, res) => {
  await authService.logout(req.token);
  return success(res, null);
};

const cambiarSucursal = async (req, res) =>
  success(res, await authService.switchBranch(req.body, req.user, req.token));

const cambiarPassword = async (req, res) => {
  await authService.changePassword(req.body, req.user);
  return success(res, null);
};

const restablecerPasswordEmpleado = async (req, res) => {
  await authService.resetEmployeePassword(req.params.employeeId, req.body, req.user);
  return success(res, null);
};

module.exports = {
  registrar,
  iniciarSesion,
  perfil,
  cerrarSesion,
  cambiarSucursal,
  cambiarPassword,
  restablecerPasswordEmpleado,
};
