const purchasesService = require('../services/purchases.service');
const { success, paged } = require('../utils/httpResponse');

const listarProveedores = async (req, res) =>
  success(res, await purchasesService.listSuppliers(req.query));

const crearProveedor = async (req, res) =>
  success(res, await purchasesService.saveSupplier(req.body), 201);

const actualizarProveedor = async (req, res) =>
  success(res, await purchasesService.saveSupplier(req.body, req.params.id));

const listarCompras = async (req, res) => {
  const result = await purchasesService.listPurchases(req.user.branchId, req.query);
  return paged(res, result.data, result.pagination, result.total);
};

const obtenerCompra = async (req, res) =>
  success(res, await purchasesService.getPurchase(req.user.branchId, req.params.id));

const cuentasPorPagar = async (req, res) =>
  success(res, await purchasesService.listPayables(req.user.branchId));

const crearCompra = async (req, res) =>
  success(res, await purchasesService.createPurchase(req.body, req.user), 201);

const pagarCompra = async (req, res) =>
  success(res, await purchasesService.payPurchase(req.body, req.params.id, req.user.branchId));

module.exports = {
  listarProveedores,
  crearProveedor,
  actualizarProveedor,
  listarCompras,
  obtenerCompra,
  cuentasPorPagar,
  crearCompra,
  pagarCompra,
};
