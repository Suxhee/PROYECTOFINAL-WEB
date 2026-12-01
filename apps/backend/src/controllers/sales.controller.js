const salesService = require('../services/sales.service');
const { success, paged } = require('../utils/httpResponse');

async function listarVentas(req, res) {
  const result = await salesService.listSales(req.user.branchId, req.query);
  return paged(res, result.data, result.pagination, result.total);
}

const obtenerVenta = async (req, res) =>
  success(res, await salesService.getSale(req.params.id, req.user.branchId));

const resumenDiario = async (req, res) =>
  success(res, await salesService.dailySummary(req.user.branchId));

const crearVenta = async (req, res) =>
  success(res, await salesService.registerSale(req.body, req.user), 201);

const anularVenta = async (req, res) =>
  success(res, await salesService.cancelSale(req.params.id, req.user.branchId));

module.exports = {
  listarVentas,
  obtenerVenta,
  resumenDiario,
  crearVenta,
  anularVenta,
};
