const inventoryService = require('../services/inventory.service');
const { success, paged } = require('../utils/httpResponse');

const listarInsumos = async (req, res) =>
  success(res, await inventoryService.listInventory(req.user.branchId));

const obtenerInsumo = async (req, res) =>
  success(res, await inventoryService.getInventory(req.user.branchId, req.params.id));

const alertasStockBajo = async (req, res) =>
  success(res, await inventoryService.listLowStockAlerts({ branchId: req.user.branchId }));

async function listarMovimientos(req, res) {
  const result = await inventoryService.listInventoryMovements(req.user.branchId, req.query);
  return paged(res, result.data, result.pagination, result.total);
}

const crearInsumo = async (req, res) =>
  success(
    res,
    await inventoryService.saveIngredient(req.body, req.user.branchId, req.user.id),
    201,
  );

const actualizarInsumo = async (req, res) =>
  success(
    res,
    await inventoryService.saveIngredient(
      req.body,
      req.user.branchId,
      req.user.id,
      req.params.id,
    ),
  );

const eliminarInsumo = async (req, res) =>
  success(
    res,
    await inventoryService.deactivateIngredient(req.user.branchId, req.params.id),
  );

const ajustarStock = async (req, res) => {
  return success(res, await inventoryService.setStockCount({
    ...(req.body ?? {}),
    branchId: req.user.branchId,
    inventoryId: req.params.id,
    userId: req.user.id,
  }));
};

module.exports = {
  listarInsumos,
  obtenerInsumo,
  alertasStockBajo,
  listarMovimientos,
  crearInsumo,
  actualizarInsumo,
  eliminarInsumo,
  ajustarStock,
};
