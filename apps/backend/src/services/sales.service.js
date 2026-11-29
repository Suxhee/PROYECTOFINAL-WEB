// Registro de ventas
//Logica del negocio en si
const { CURRENCY } = require('../utils/constants');
const { calculateTotals } = require('../utils/taxCalculations');
const { createServiceError } = require('./serviceError');

const MAX_LINE_QUANTITY = 1000;
const MIN_PUBLIC_MENU_SIZE = 12;
const SALE_TYPES = new Set(['manufactured', 'packaged']);

function fail(message, statusCode = 400, code = 'SALES_REQUEST_FAILED') {
  throw createServiceError(message, statusCode, code);
}

function positiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    fail(`${label} debe ser un entero positivo.`);
  }
  return number;
}

function requiredText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 255) {
    fail(`${label} es obligatorio y debe tener máximo 255 caracteres.`);
  }
  return value.trim();
}

function toCents(value, label) {
  if (value == null || value === '') {
    fail(`${label} no está configurado correctamente.`, 500, 'INVALID_PRODUCT_PRICE');
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    fail(`${label} debe ser un monto no negativo.`);
  }
  return Math.round((amount + Number.EPSILON) * 100);
  // Number.EPSILON se utiliza para evitar errores de redondeo en números de punto flotante. Al sumar un valor muy pequeño (EPSILON) antes de redondear, se asegura que los cálculos sean consistentes, especialmente cuando se trabaja con cantidades monetarias.
  //https://developer-mozilla-org.translate.goog/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/EPSILON?_x_tr_sl=en&_x_tr_tl=es&_x_tr_hl=es&_x_tr_pto=tc
  //se esta por ver ya que el valor epsilon puede ser muy pequeno para calculos donde antes se hagan deducciones o adiciones como IVA, AFP o ISSS
}

function fromCents(value) {
  return Number((value / 100).toFixed(2));
}
//de centavos a dolares, redondeado a 2 decimales

function validateRepository(repository) {
  const requiredMethods = [
    'transaction',
    'getProductForSale',
    'getInventoryForUpdate',
    'createSale',
    'createSaleLine',
    'updateInventoryQuantity',
    'createInventoryMovement',
  ];
  const missingMethods = requiredMethods.filter((method) => typeof repository?.[method] !== 'function');
  if (missingMethods.length > 0) {
    throw createServiceError(
      `Sales repository is missing methods: ${missingMethods.join(', ')}.`,
      503,
      'SALES_REPOSITORY_NOT_CONFIGURED',
    );
  }
}

function validateMenuRepository(repository) {
  if (typeof repository?.getPublicMenuProducts !== 'function') {
    throw createServiceError(
      'Sales repository is missing getPublicMenuProducts.',
      503,
      'SALES_REPOSITORY_NOT_CONFIGURED',
    );
  }
}


 //getPublicMenuProducts debe devolver productos activos con id, name,
 //price y saleType. El tipo debe ser manufactured o packaged.
 //En productos empaquetados, el repositorio también devuelve inventoryId,
 //que identifica su existencia por sucursal.

async function getPublicMenu(filters = {}, repository) {
  validateMenuRepository(repository);

  const branchId = positiveInteger(filters.branchId, 'branchId');
  const products = await repository.getPublicMenuProducts({ branchId });
  if (!Array.isArray(products)) {
    fail('El repositorio debe devolver una lista de productos.', 500 );
  }

  const activeProducts = products.filter((product) => product.active);
  const menuProducts = activeProducts.map((product) => {
    const price = Number(product.price);
    if (
      !Number.isSafeInteger(Number(product.id))
      || Number(product.id) <= 0
      || typeof product.name !== 'string'
      || product.name.trim().length === 0
      || product.price == null
      || product.price === ''
      || !Number.isFinite(price)
      || price < 0
    ) {
      fail('El menú contiene un producto con datos inválidos.', 500);
    }
    if (!SALE_TYPES.has(product.saleType)) {
      fail(`El producto ${product.id} tiene un tipo de venta no reconocido.`, 500);
    }
    return {
      id: Number(product.id),
      name: product.name,
      price,
      saleType: product.saleType,
      currency: CURRENCY,
    };
  });

  const manufacturedCount = menuProducts.filter((product) => product.saleType === 'manufactured').length;
  if (manufacturedCount < MIN_PUBLIC_MENU_SIZE) {
    fail(
      `El menú de la sucursal debe tener al menos ${MIN_PUBLIC_MENU_SIZE} productos elaborados activos; hay ${manufacturedCount}.`,
      503
    );
  }

  return menuProducts;
}

async function registerSale(saleData = {}, repository) {
  validateRepository(repository);

  const branchId = positiveInteger(saleData.branchId, 'branchId');
  const userId = positiveInteger(saleData.userId, 'userId');
  const documentType = requiredText(saleData.documentType, 'documentType');
  const paymentMethod = requiredText(saleData.paymentMethod, 'paymentMethod');
  if (!Array.isArray(saleData.items) || saleData.items.length === 0) {
    fail('La venta debe incluir al menos un producto.');
  }

  const quantitiesByProduct = new Map();
  for (const item of saleData.items) {
    const productId = positiveInteger(item?.productId, 'productId');
    const quantity = positiveInteger(item?.quantity, 'quantity');
    const accumulated = (quantitiesByProduct.get(productId) || 0) + quantity;
    if (accumulated > MAX_LINE_QUANTITY) {
      fail(`La cantidad del producto ${productId} excede el máximo permitido.`);
    }
    quantitiesByProduct.set(productId, accumulated);
  }

  return repository.transaction(async (transaction) => {
    const lines = [];
    const requirements = new Map();
    let subtotalCents = 0;

    for (const [productId, quantity] of quantitiesByProduct) {
      const product = await repository.getProductForSale(productId, { transaction });
      if (!product || !product.active) {
        fail(`El producto ${productId} no existe o está inactivo.`, 404, 'PRODUCT_NOT_FOUND');
      }

      const unitPriceCents = toCents(product.price, `Precio del producto ${productId}`);
      const lineSubtotalCents = unitPriceCents * quantity;
      subtotalCents += lineSubtotalCents;
      lines.push({
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice: fromCents(unitPriceCents),
        subtotal: fromCents(lineSubtotalCents),
      });

      if (!SALE_TYPES.has(product.saleType)) {
        fail(`El producto "${product.name}" no tiene un tipo de venta configurado.`, 409, 'INVALID_PRODUCT_SALE_TYPE');
      }

      if (product.saleType === 'packaged') {
        // Packaged resale items deduct one finished unit per quantity sold.
        const inventoryId = positiveInteger(product.inventoryId, `inventoryId del producto ${productId}`);
        const previous = requirements.get(inventoryId) || { quantity: 0, saleType: 'packaged' };
        previous.quantity += quantity;
        requirements.set(inventoryId, previous);
        continue;
      }

      if (!Array.isArray(product.recipe) || product.recipe.length === 0) {
        fail(`El producto elaborado "${product.name}" no tiene receta configurada.`, 409, 'RECIPE_NOT_CONFIGURED');
      }

      for (const ingredient of product.recipe) {
        const inventoryId = positiveInteger(ingredient.inventoryId, `inventoryId de receta ${product.name}`);
        const requiredQuantity = Number(ingredient.quantity) * quantity;
        if (!Number.isFinite(requiredQuantity) || requiredQuantity <= 0) {
          fail(`La receta del producto "${product.name}" contiene una cantidad inválida.`, 409, 'INVALID_RECIPE');
        }
        const previous = requirements.get(inventoryId) || { quantity: 0, saleType: 'manufactured' };
        if (previous.saleType !== 'manufactured') {
          fail(`El inventario ${inventoryId} está asignado a tipos de producto incompatibles.`, 409, 'INVALID_INVENTORY_MAPPING');
        }
        requirements.set(
          inventoryId,
          {
            quantity: Number((previous.quantity + requiredQuantity).toFixed(3)),
            saleType: 'manufactured',
          },
        );
      }
    }

    const inventoryChanges = [];
    // Lock rows in a deterministic order to reduce deadlocks between concurrent sales.
    for (const [inventoryId, requirement] of [...requirements].sort(([left], [right]) => left - right)) {
      const { quantity: requiredQuantity, saleType } = requirement;
      const inventory = await repository.getInventoryForUpdate(branchId, inventoryId, { transaction });
      if (!inventory) {
        fail(`No existe el insumo ${inventoryId} para la sucursal ${branchId}.`, 404, 'INVENTORY_NOT_FOUND');
      }

      const available = Number(inventory.quantity);
      if (!Number.isFinite(available) || available < requiredQuantity) {
        fail(
          `Existencia insuficiente de "${inventory.ingredientName}". Disponible: ${inventory.quantity} ${inventory.unit}; requerido: ${requiredQuantity} ${inventory.unit}.`,
          409,
          'INSUFFICIENT_INVENTORY',
        );
      }
      inventoryChanges.push({
        inventory,
        quantity: requiredQuantity,
        saleType,
        resultingQuantity: Number((available - requiredQuantity).toFixed(3)),
      });
    }

    const totals = calculateTotals(fromCents(subtotalCents));
    const sale = await repository.createSale({
      branchId,
      userId,
      documentType,
      paymentMethod,
      customer: saleData.customer ?? null,
      ...totals,
      currency: CURRENCY,
      status: 'completed',
    }, { transaction });

    for (const line of lines) {
      await repository.createSaleLine(sale.id, line, { transaction });
    }

    for (const change of inventoryChanges) {
      const before = Number(change.inventory.quantity);
      await repository.updateInventoryQuantity(
        branchId,
        change.inventory.id,
        change.resultingQuantity,
        { transaction },
      );
      await repository.createInventoryMovement({
        branchId,
        inventoryId: change.inventory.id,
        ingredientId: change.inventory.ingredientId,
        type: change.saleType === 'packaged' ? 'PACKAGED_SALE' : 'SALE',
        quantity: change.quantity,
        unit: change.inventory.unit,
        before,
        after: change.resultingQuantity,
        userId,
        reason: change.saleType === 'packaged'
          ? `Venta de producto empaquetado ${sale.id}`
          : `Consumo de venta ${sale.id}`,
        referenceId: sale.id,
      }, { transaction });
    }

    return {
      ...sale,
      lines,
      inventoryChanges: inventoryChanges.map(({ inventory, quantity, saleType }) => ({
        inventoryId: inventory.id,
        stockItemName: inventory.ingredientName ?? inventory.name,
        quantity,
        unit: inventory.unit,
        saleType,
      })),
    };
  });
}

module.exports = { getPublicMenu, registerSale };