const branchesService = require('../services/branches.service');
const { success } = require('../utils/httpResponse');

const listarSucursales = async (req, res) =>
  success(res, await branchesService.list(req.user));

const obtenerSucursal = async (req, res) =>
  success(res, await branchesService.get(req.user, req.params.id));

module.exports = { listarSucursales, obtenerSucursal };
