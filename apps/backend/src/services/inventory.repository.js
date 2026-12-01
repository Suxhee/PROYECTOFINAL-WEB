const { Op, col, fn, where } = require('sequelize');
const {
  sequelize,
  Insumo,
  SucursalInsumo,
  Movimiento,
  Merma,
} = require('../models/index.model');
const { httpError } = require('../middlewares/errorHandler');

const ingredientAttributes = [
  'id_insumo',
  'nombre',
  'cant_unidad',
  'unidad_medida',
  'precio_unitario',
  'tipo_insumo',
  'activo',
];

function mapInventory(stock, ingredient) {
  return {
    id: Number(ingredient.id_insumo),
    name: ingredient.nombre,
    unit: ingredient.unidad_medida,
    unitCost: Number(ingredient.precio_unitario),
    unitsPerPackage: Number(ingredient.cant_unidad),
    type: ingredient.tipo_insumo,
    active: Boolean(ingredient.activo),
    branchId: Number(stock.id_sucursal),
    quantity: Number(stock.stock_actual),
    minimumQuantity: Number(stock.stock_minimo),
  };
}

async function findInventoryRecord(branchId, inventoryId, transaction) {
  const stock = await SucursalInsumo.findOne({
    where: { id_sucursal: branchId, id_insumo: inventoryId },
    transaction,
  });
  if (!stock) return null;

  const ingredient = await Insumo.findByPk(inventoryId, {
    attributes: ingredientAttributes,
    transaction,
  });
  return ingredient ? mapInventory(stock, ingredient) : null;
}

async function getInventorySnapshot(branchId, inventoryId, { transaction } = {}) {
  const stock = await SucursalInsumo.findOne({
    where: { id_sucursal: branchId, id_insumo: inventoryId },
    transaction,
  });
  if (!stock) return null;

  const ingredient = await Insumo.findByPk(inventoryId, {
    attributes: ingredientAttributes,
    transaction,
  });
  if (!ingredient) return null;

  return {
    id: Number(ingredient.id_insumo),
    branchId: Number(stock.id_sucursal),
    ingredientId: Number(ingredient.id_insumo),
    ingredientName: ingredient.nombre,
    quantity: stock.stock_actual,
    minimumQuantity: Number(stock.stock_minimo),
    unit: ingredient.unidad_medida,
    active: Boolean(ingredient.activo),
  };
}

async function listInventory(branchId) {
  const stocks = await SucursalInsumo.findAll({
    where: { id_sucursal: branchId },
    order: [['id_insumo', 'ASC']],
  });
  const ids = stocks.map(stock => Number(stock.id_insumo));
  if (ids.length === 0) return [];

  const ingredients = await Insumo.findAll({
    attributes: ingredientAttributes,
    where: { id_insumo: { [Op.in]: ids }, activo: true },
  });
  const byId = new Map(ingredients.map(ingredient => [Number(ingredient.id_insumo), ingredient]));
  return stocks
    .map(stock => {
      const ingredient = byId.get(Number(stock.id_insumo));
      return ingredient ? mapInventory(stock, ingredient) : null;
    })
    .filter(Boolean)
    .sort((left, right) => left.name.localeCompare(right.name) || left.id - right.id);
}

async function getLowStockInventory({ branchId = null } = {}) {
  const stocks = await SucursalInsumo.findAll({
    where: branchId == null ? undefined : { id_sucursal: branchId },
    order: [['id_sucursal', 'ASC'], ['id_insumo', 'ASC']],
  });
  const ids = [...new Set(stocks.map(stock => Number(stock.id_insumo)))];
  if (ids.length === 0) return [];

  const ingredients = await Insumo.findAll({
    attributes: ingredientAttributes,
    where: { id_insumo: { [Op.in]: ids }, activo: true },
  });
  const byId = new Map(ingredients.map(ingredient => [Number(ingredient.id_insumo), ingredient]));
  return stocks.flatMap(stock => {
    const ingredient = byId.get(Number(stock.id_insumo));
    if (!ingredient) return [];
    const record = mapInventory(stock, ingredient);
    return record.quantity <= record.minimumQuantity ? [record] : [];
  });
}

async function listMovements(branchId, { limit, offset }) {
  const result = await Movimiento.findAndCountAll({
    attributes: [
      ['id_movimiento', 'id'],
      ['id_insumo', 'inventoryItemId'],
      ['cantidad', 'quantity'],
      ['motivo', 'reason'],
      ['referencia', 'reference'],
      ['fecha', 'date'],
    ],
    where: { id_sucursal: branchId },
    order: [['fecha', 'DESC'], ['id_movimiento', 'DESC']],
    limit,
    offset,
    raw: true,
  });

  return {
    data: result.rows.map(row => ({ ...row, quantity: Number(row.quantity) })),
    total: Number(result.count),
  };
}

async function findDuplicateIngredient(name, { excludeId, transaction } = {}) {
  const conditions = [
    where(
      fn('LOWER', fn('LTRIM', fn('RTRIM', col('nombre')))),
      name.toLowerCase(),
    ),
  ];
  if (excludeId != null) conditions.push({ id_insumo: { [Op.ne]: excludeId } });

  return Insumo.findOne({
    attributes: ['id_insumo'],
    where: { [Op.and]: conditions },
    transaction,
  });
}

async function createIngredient(values, { transaction } = {}) {
  return Insumo.create(values, { transaction });
}

async function updateIngredient(inventoryId, values, { transaction } = {}) {
  const [updated] = await Insumo.update(values, {
    where: { id_insumo: inventoryId },
    transaction,
  });
  return updated === 1;
}

async function createBranchInventory(values, { transaction } = {}) {
  return SucursalInsumo.create(values, { transaction });
}

async function updateBranchMinimum(branchId, inventoryId, minimumQuantity, { transaction } = {}) {
  const [updated] = await SucursalInsumo.update({
    stock_minimo: minimumQuantity,
  }, {
    where: { id_sucursal: branchId, id_insumo: inventoryId },
    transaction,
  });
  return updated === 1;
}

async function updateInventoryQuantity(
  branchId,
  inventoryId,
  quantity,
  { transaction, expectedQuantity },
) {
  const [updated] = await SucursalInsumo.update({
    stock_actual: quantity,
  }, {
    where: {
      id_sucursal: branchId,
      id_insumo: inventoryId,
      stock_actual: expectedQuantity,
    },
    transaction,
  });
  if (updated !== 1) {
    throw httpError(409, 'El stock cambió durante la operación. Actualiza la información e inténtalo de nuevo.');
  }

  return findInventoryRecord(branchId, inventoryId, transaction);
}

async function createInventoryMovement(movement, { transaction } = {}) {
  const type = String(movement.type).toUpperCase();
  const quantity = Number(movement.delta ?? movement.quantity);
  const saved = await Movimiento.create({
    cantidad: quantity,
    motivo: movement.movementReason ?? ({
      IN: 'ENTRADA',
      OUT: 'SALIDA',
      SET: 'AJUSTE',
    }[type] ?? type),
    referencia: movement.reference ?? movement.reason?.slice(0, 60) ?? null,
    fecha: new Date(),
    id_sucursal: movement.branchId,
    id_insumo: movement.inventoryId,
    usuario_id: movement.userId,
  }, { transaction });

  return {
    id: Number(saved.id_movimiento),
    branchId: Number(movement.branchId),
    inventoryId: Number(movement.inventoryId),
    quantity,
    reason: movement.reason,
    reference: movement.reference ?? null,
  };
}

async function createInventoryLoss(loss, { transaction } = {}) {
  return Merma.create({
    cantidad: loss.quantity,
    motivo: 'DIFERENCIA',
    nota: loss.note,
    fecha: new Date(),
    id_sucursal: loss.branchId,
    id_insumo: loss.inventoryId,
    usuario_id: loss.userId,
  }, { transaction });
}

async function setIngredientInactive(branchId, inventoryId, { transaction } = {}) {
  const stock = await SucursalInsumo.findOne({
    attributes: ['id_sucursal_insumo'],
    where: { id_sucursal: branchId, id_insumo: inventoryId },
    transaction,
  });
  if (!stock) return false;
  return updateIngredient(inventoryId, { activo: false }, { transaction });
}

async function getBranchStocks(branchId, inventoryIds) {
  if (inventoryIds.length === 0) return [];
  return SucursalInsumo.findAll({
    attributes: ['id_insumo', 'stock_actual'],
    where: {
      id_sucursal: branchId,
      id_insumo: { [Op.in]: inventoryIds },
    },
  });
}

module.exports = {
  sequelize,
  transaction: (callback, options = {}) => sequelize.transaction(options, callback),
  listInventory,
  getLowStockInventory,
  listMovements,
  findInventoryRecord,
  getInventorySnapshot,
  findDuplicateIngredient,
  createIngredient,
  updateIngredient,
  createBranchInventory,
  updateBranchMinimum,
  updateInventoryQuantity,
  createInventoryMovement,
  createInventoryLoss,
  setIngredientInactive,
  getBranchStocks,
};
