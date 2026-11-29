const { createServiceError } = require('./serviceError');

const VALID_MOVEMENT_TYPES = new Set(['IN', 'OUT', 'SET']);
const QUANTITY_PRECISION = 1000;

function fail(message, statusCode = 400, code = 'INVALID_INVENTORY_ADJUSTMENT') {
  throw createServiceError(message, statusCode, code);
}

function positiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    fail(`${label} debe ser un entero positivo.`);
  }
  return number;
}

function parseQuantity(value, { allowZero = false } = {}) {
  if (value == null || value === '') {
    fail('quantity debe ser un número válido y no negativo.');
  }
  const quantity = Number(value);
  if (
    !Number.isFinite(quantity)
    || quantity < 0
    || quantity > 1_000_000_000
    || (!allowZero && quantity === 0)
  ) {
    fail('quantity debe ser un número válido y no negativo.');
  }
  return Math.round(quantity * QUANTITY_PRECISION) / QUANTITY_PRECISION;
}

function validateRepository(repository) {
  const requiredMethods = [
    'transaction',
    'getInventoryForUpdate',
    'updateInventoryQuantity',
    'createInventoryMovement',
  ];
  const missingMethods = requiredMethods.filter((method) => typeof repository?.[method] !== 'function');
  if (missingMethods.length > 0) {
    throw createServiceError(
      `Inventory repository is missing methods: ${missingMethods.join(', ')}.`,
      503,
      'INVENTORY_REPOSITORY_NOT_CONFIGURED',
    );
  }
}

function validateAlertRepository(repository) {
  if (typeof repository?.getLowStockInventory !== 'function') {
    throw createServiceError(
      'Inventory repository is missing getLowStockInventory.',
      503,
      'INVENTORY_REPOSITORY_NOT_CONFIGURED',
    );
  }
}

async function adjustInventory(adjustment = {}, repository) {
  validateRepository(repository);

  const branchId = positiveInteger(adjustment.branchId, 'branchId');
  const inventoryId = positiveInteger(adjustment.inventoryId, 'inventoryId');
  const userId = positiveInteger(adjustment.userId, 'userId');
  const type = String(adjustment.type || '').toUpperCase();
  const reason = typeof adjustment.reason === 'string' ? adjustment.reason.trim() : '';

  if (!VALID_MOVEMENT_TYPES.has(type)) {
    fail('type debe ser IN (entrada), OUT (salida) o SET (ajuste al saldo indicado).');
  }
  if (reason.length < 3 || reason.length > 200) {
    fail('reason es obligatorio y debe tener entre 3 y 200 caracteres.');
  }

  const quantity = parseQuantity(adjustment.quantity, { allowZero: type === 'SET' });
  return repository.transaction(async (transaction) => {
    const inventory = await repository.getInventoryForUpdate(branchId, inventoryId, { transaction });
    if (!inventory) {
      fail(`No existe el insumo ${inventoryId} para la sucursal ${branchId}.`, 404, 'INVENTORY_NOT_FOUND');
    }

    const before = Number(inventory.quantity);
    if (!Number.isFinite(before) || before < 0) {
      fail('El registro de inventario tiene una existencia inválida.', 500, 'INVALID_INVENTORY_RECORD');
    }

    const delta = type === 'IN'
      ? quantity
      : type === 'OUT'
        ? -quantity
        : quantity - before;
    const resultingQuantity = Math.round((before + delta) * QUANTITY_PRECISION) / QUANTITY_PRECISION;
    if (resultingQuantity < 0) {
      fail(
        `Existencia insuficiente de "${inventory.ingredientName}". Disponible: ${before} ${inventory.unit}.`,
        409,
        'INSUFFICIENT_INVENTORY',
      );
    }

    const movement = await repository.createInventoryMovement({
      branchId,
      inventoryId,
      ingredientId: inventory.ingredientId,
      type,
      quantity: Math.abs(delta),
      unit: inventory.unit,
      before,
      after: resultingQuantity,
      userId,
      reason,
    }, { transaction });
    const updatedInventory = await repository.updateInventoryQuantity(
      branchId,
      inventoryId,
      resultingQuantity,
      { transaction },
    );

    return {
      inventory: {
        id: updatedInventory.id,
        branchId: updatedInventory.branchId,
        ingredientId: updatedInventory.ingredientId,
        ingredientName: updatedInventory.ingredientName,
        quantity: Number(updatedInventory.quantity),
        minimumQuantity: Number(updatedInventory.minimumQuantity),
        unit: updatedInventory.unit,
        lowStock: Number(updatedInventory.quantity) <= Number(updatedInventory.minimumQuantity),
      },
      movement,
    };
  });
}

async function listLowStockAlerts(filters = {}, repository) {
  validateAlertRepository(repository);

  const branchId = filters.branchId == null
    ? null
    : positiveInteger(filters.branchId, 'branchId');
  const records = await repository.getLowStockInventory({ branchId });
  if (!Array.isArray(records)) {
    fail('El repositorio debe devolver una lista de existencias.', 500, 'INVALID_INVENTORY_DATA');
  }

  return records.flatMap((record) => {
    const quantity = Number(record.quantity);
    const minimumQuantity = Number(record.minimumQuantity);
    if (
      !Number.isFinite(quantity)
      || quantity < 0
      || !Number.isFinite(minimumQuantity)
      || minimumQuantity < 0
    ) {
      fail(`El registro de inventario ${record.id} contiene cantidades inválidas.`, 500, 'INVALID_INVENTORY_DATA');
    }
    if (quantity > minimumQuantity) return [];

    return [{
      inventoryId: record.id,
      branchId: record.branchId,
      ingredientId: record.ingredientId,
      stockItemName: record.ingredientName ?? record.name,
      quantity,
      minimumQuantity,
      unit: record.unit,
      shortage: Number((minimumQuantity - quantity).toFixed(3)),
    }];
  });
}

module.exports = { adjustInventory, listLowStockAlerts };
