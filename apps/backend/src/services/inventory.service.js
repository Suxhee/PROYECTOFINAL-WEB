const { createServiceError } = require('./serviceError');
const inventoryRepository = require('./inventory.repository');
const { httpError } = require('../middlewares/errorHandler');
const { Transaction } = require('sequelize');
const { parsePagination } = require('../utils/pagination');

const VALID_MOVEMENT_TYPES = new Set(['IN', 'OUT', 'SET']);
const QUANTITY_PRECISION = 1000;
const VALID_UNITS = new Set(['g', 'kg', 'ml', 'l', 'oz', 'lb', 'unidad']);
const MAX_STOCK = 99999999999;
const MAX_COST = 99999999.99;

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
    'getInventorySnapshot',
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
  repository ??= inventoryRepository;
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
    const inventory = await repository.getInventorySnapshot(branchId, inventoryId, { transaction });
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

    const updatedInventory = await repository.updateInventoryQuantity(
      branchId,
      inventoryId,
      resultingQuantity,
      { transaction, expectedQuantity: inventory.quantity },
    );
    const movement = await repository.createInventoryMovement({
      branchId,
      inventoryId,
      ingredientId: inventory.ingredientId,
      type,
      quantity: Math.abs(delta),
      delta,
      unit: inventory.unit,
      before,
      after: resultingQuantity,
      userId,
      reason,
    }, { transaction });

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

async function listLowStockAlerts(filters = {}, repository = inventoryRepository) {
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

function stock(value, label) {
  if (
    value == null
    || value === ''
    || typeof value === 'boolean'
    || !Number.isFinite(Number(value))
    || Number(value) < 0
    || Number(value) > MAX_STOCK
  ) {
    throw httpError(400, `${label} inválido.`);
  }
  return Math.round(Number(value) * QUANTITY_PRECISION) / QUANTITY_PRECISION;
}

function cost(value) {
  if (
    value == null
    || value === ''
    || typeof value === 'boolean'
    || !Number.isFinite(Number(value))
    || Number(value) < 0
    || Number(value) > MAX_COST
  ) {
    throw httpError(400, 'Costo inválido.');
  }
  return Math.round(Number(value) * 100) / 100;
}

async function listInventory(branchId, repository = inventoryRepository) {
  const branch = positiveInteger(branchId, 'branchId');
  return repository.listInventory(branch);
}

async function getInventory(branchId, inventoryId, repository = inventoryRepository) {
  const branch = positiveInteger(branchId, 'branchId');
  const item = positiveInteger(inventoryId, 'inventoryId');
  const record = await repository.findInventoryRecord(branch, item);
  if (!record?.active) throw httpError(404, 'Insumo no encontrado.');
  return record;
}

async function listInventoryMovements(branchId, query = {}, repository = inventoryRepository) {
  const branch = positiveInteger(branchId, 'branchId');
  const pagination = parsePagination(query);
  const result = await repository.listMovements(branch, pagination);
  return { ...result, pagination };
}

async function saveIngredient(body = {}, branchId, userId, inventoryId, repository = inventoryRepository) {
  const branch = positiveInteger(branchId, 'branchId');
  const user = positiveInteger(userId, 'userId');
  const updating = inventoryId != null;
  const itemId = updating ? positiveInteger(inventoryId, 'inventoryId') : null;
  const existing = updating
    ? await repository.findInventoryRecord(branch, itemId)
    : null;
  if (updating && !existing?.active) throw httpError(404, 'Insumo no encontrado.');

  const name = typeof (body.name ?? existing?.name) === 'string'
    ? (body.name ?? existing.name).trim()
    : '';
  if (!name || name.length > 100) throw httpError(400, 'Nombre de insumo inválido.');
  const unit = body.unit ?? existing?.unit;
  if (typeof unit !== 'string' || !VALID_UNITS.has(unit)) {
    throw httpError(400, 'Unidad de medida inválida.');
  }
  const unitCost = cost(body.cost ?? body.unitCost ?? existing?.unitCost ?? 0);
  const minimumQuantity = stock(
    body.minStock ?? body.minimumQuantity ?? existing?.minimumQuantity ?? 0,
    'Stock mínimo',
  );
  const initialQuantity = updating
    ? 0
    : stock(body.stock ?? body.quantity ?? 0, 'Stock inicial');
  const active = body.active ?? existing?.active ?? true;
  if (typeof active !== 'boolean') throw httpError(400, 'Estado de insumo inválido.');

  return repository.transaction(async transaction => {
    if (await repository.findDuplicateIngredient(name, {
      excludeId: itemId,
      transaction,
    })) {
      throw httpError(409, 'Ya existe un insumo con ese nombre.');
    }

    let savedId = itemId;
    if (updating) {
      const updated = await repository.updateIngredient(itemId, {
        nombre: name,
        unidad_medida: unit,
        precio_unitario: unitCost,
        activo: active,
      }, { transaction });
      if (!updated) throw httpError(404, 'Insumo no encontrado.');
      const configured = await repository.updateBranchMinimum(
        branch,
        itemId,
        minimumQuantity,
        { transaction },
      );
      if (!configured) throw httpError(404, 'Insumo no configurado en esta sucursal.');
    } else {
      const created = await repository.createIngredient({
        nombre: name,
        cant_unidad: 1,
        unidad_medida: unit,
        precio_unitario: unitCost,
        tipo_insumo: 'INSUMO',
        activo: active,
      }, { transaction });
      savedId = Number(created.id_insumo);
      await repository.createBranchInventory({
        stock_actual: initialQuantity,
        stock_minimo: minimumQuantity,
        id_sucursal: branch,
        id_insumo: savedId,
      }, { transaction });
      if (initialQuantity > 0) {
        await repository.createInventoryMovement({
          branchId: branch,
          inventoryId: savedId,
          userId: user,
          type: 'SET',
          delta: initialQuantity,
          movementReason: 'AJUSTE',
          reference: 'STOCK-INICIAL',
          reason: 'STOCK-INICIAL',
        }, { transaction });
      }
    }

    const saved = await repository.findInventoryRecord(branch, savedId, transaction);
    if (!saved) throw httpError(404, 'Insumo no configurado en esta sucursal.');
    return saved;
  }, { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE });
}

async function deactivateIngredient(branchId, inventoryId, repository = inventoryRepository) {
  const branch = positiveInteger(branchId, 'branchId');
  const item = positiveInteger(inventoryId, 'inventoryId');
  const deactivated = await repository.transaction(
    async transaction => repository.setIngredientInactive(branch, item, { transaction }),
  );
  if (!deactivated) throw httpError(409, 'El insumo no está configurado en esta sucursal.');
  return { id: item, active: false };
}

async function setStockCount(adjustment = {}, repository = inventoryRepository) {
  const branchId = positiveInteger(adjustment.branchId, 'branchId');
  const inventoryId = positiveInteger(adjustment.inventoryId, 'inventoryId');
  const userId = positiveInteger(adjustment.userId, 'userId');
  const quantity = stock(adjustment.cantidadReal ?? adjustment.quantity, 'Cantidad real');
  const rawNote = adjustment.nota ?? adjustment.note;
  const note = typeof rawNote === 'string' ? rawNote.trim() : '';
  if (adjustment.type && adjustment.type !== 'conteo') {
    throw httpError(400, 'Este endpoint recibe conteos físicos, no entradas o salidas.');
  }
  if (!note || note.length > 300) throw httpError(400, 'La nota es obligatoria y debe tener hasta 300 caracteres.');

  return repository.transaction(async transaction => {
    const inventory = await repository.getInventorySnapshot(
      branchId,
      inventoryId,
      { transaction },
    );
    if (!inventory) throw httpError(404, 'El insumo no tiene registro de stock en esta sucursal.');

    const before = Number(inventory.quantity);
    if (!Number.isFinite(before) || before < 0) {
      throw httpError(500, 'El registro de inventario tiene una existencia inválida.');
    }
    const difference = Math.round((quantity - before) * QUANTITY_PRECISION) / QUANTITY_PRECISION;
    if (difference === 0) return { stock_actual: before, diferencia: 0 };

    await repository.updateInventoryQuantity(
      branchId,
      inventoryId,
      quantity,
      { transaction, expectedQuantity: inventory.quantity },
    );

    let movementReason;
    let reference;
    if (difference < 0) {
      const loss = await repository.createInventoryLoss({
        branchId,
        inventoryId,
        userId,
        quantity: Math.abs(difference),
        note,
      }, { transaction });
      movementReason = 'MERMA';
      reference = `MERMA-${loss.id_merma}`;
    } else {
      movementReason = 'AJUSTE';
      reference = `AJUSTE: ${note}`.slice(0, 60);
    }

    await repository.createInventoryMovement({
      branchId,
      inventoryId,
      userId,
      type: difference < 0 ? 'OUT' : 'IN',
      delta: difference,
      movementReason,
      reference,
      reason: note,
    }, { transaction });

    return { stock_actual: quantity, diferencia: difference };
  });
}

module.exports = {
  adjustInventory,
  listLowStockAlerts,
  listInventory,
  getInventory,
  listInventoryMovements,
  saveIngredient,
  deactivateIngredient,
  setStockCount,
};
