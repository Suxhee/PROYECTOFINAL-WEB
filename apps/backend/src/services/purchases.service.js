const { Op, Transaction } = require('sequelize');
const {
  sequelize,
  Sucursal,
  Proveedor,
  CompraInventario,
  DetalleCompra,
  FacturaCompra,
  PagoProveedor,
  Insumo,
  SucursalInsumo,
  Movimiento,
} = require('../models/index.model');
const { id, text, amount } = require('../utils/validation');
const { parsePagination } = require('../utils/pagination');
const { httpError } = require('../middlewares/errorHandler');

const VAT_RATE = 0.13;
const PAYMENT_METHODS = {
  efectivo: 'EFECTIVO',
  transferencia: 'TRANSFERENCIA',
  tarjeta: 'TARJETA',
  cheque: 'CHEQUE',
};

function fail(status, message) {
  throw httpError(status, message);
}

function cents(value) {
  return Math.round(Number(value) * 100);
}

function money(value) {
  return Number((value / 100).toFixed(2));
}

function todayInElSalvador() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = type => parts.find(item => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function validDate(value, label) {
  const parsed = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : null;
  if (
    !parsed
    || !Number.isFinite(parsed.getTime())
    || parsed.getUTCFullYear() < 1
    || parsed.toISOString().slice(0, 10) !== value
  ) {
    fail(400, `${label} no válida.`);
  }
  return value;
}

function normalizeSupplier(supplier) {
  return {
    id: Number(supplier.id_proveedor),
    name: supplier.compania,
    contact: supplier.nombre_contacto,
    email: supplier.correo,
    phone: supplier.numero_telefonico,
    address: supplier.direccion,
    active: Boolean(supplier.activo),
  };
}

function normalizePurchase(purchase, supplier, invoice, balanceDue) {
  return {
    id: Number(purchase.id_compra_inventario),
    supplierId: Number(purchase.id_proveedor),
    supplierName: supplier?.compania ?? null,
    supplier: { name: supplier?.compania ?? null },
    branchId: Number(purchase.id_sucursal),
    documentNumber: purchase.numero_factura,
    documentType: purchase.tipo_documento,
    category: purchase.categoria,
    date: purchase.fecha_compra,
    subtotal: Number(purchase.subtotal),
    iva: Number(purchase.iva),
    total: Number(purchase.total),
    paymentCondition: purchase.credito ? 'credito' : 'contado',
    paymentStatus: invoice?.pagada ? 'pagada' : 'pendiente',
    dueDate: invoice?.fecha_limite ?? null,
    state: purchase.estado,
    balanceDue,
  };
}

async function purchaseBalances(invoices, transaction) {
  if (invoices.length === 0) return new Map();
  const invoiceIds = invoices.map(invoice => Number(invoice.id_factura));
  const payments = await PagoProveedor.findAll({
    attributes: ['id_factura', 'monto'],
    where: { id_factura: { [Op.in]: invoiceIds } },
    transaction,
  });
  const paidByInvoice = new Map();
  for (const payment of payments) {
    const key = Number(payment.id_factura);
    paidByInvoice.set(key, (paidByInvoice.get(key) ?? 0) + cents(payment.monto));
  }
  return new Map(invoices.map(invoice => {
    const invoiceId = Number(invoice.id_factura);
    return [invoiceId, money(cents(invoice.total) - (paidByInvoice.get(invoiceId) ?? 0))];
  }));
}

async function listSuppliers(query = {}) {
  if (query.active !== undefined && !['true', 'false'].includes(query.active)) {
    fail(400, 'Filtro active inválido.');
  }
  const where = query.active === undefined
    ? {}
    : { activo: query.active === 'true' };
  const suppliers = await Proveedor.findAll({
    where,
    order: [['compania', 'ASC']],
  });
  return suppliers.map(normalizeSupplier);
}

async function saveSupplier(body = {}, rawId) {
  const supplierId = rawId == null ? null : id(rawId, 'Proveedor');
  const active = body.active ?? true;
  if (typeof active !== 'boolean') fail(400, 'Estado de proveedor inválido.');
  const values = {
    compania: text(body.name, 'Compañía', 50),
    nombre_contacto: text(body.contact, 'Nombre del contacto', 50),
    correo: text(body.email, 'Correo', 50).toLowerCase(),
    numero_telefonico: body.phone == null || body.phone === ''
      ? null
      : text(body.phone, 'Teléfono', 20),
    direccion: body.address == null || body.address === ''
      ? null
      : text(body.address, 'Dirección', 100),
    activo: active,
  };
  if (!/^\S+@\S+\.\S+$/.test(values.correo)) fail(400, 'Correo inválido.');

  if (supplierId == null) {
    const created = await Proveedor.create(values);
    return normalizeSupplier(created);
  }
  const supplier = await Proveedor.findByPk(supplierId);
  if (!supplier) fail(404, 'Proveedor no encontrado.');
  await supplier.update(values);
  return normalizeSupplier(supplier);
}

async function loadPurchase(idCompra, branchId, transaction) {
  const purchase = await CompraInventario.findOne({
    where: {
      id_compra_inventario: idCompra,
      id_sucursal: branchId,
    },
    transaction,
  });
  if (!purchase) fail(404, 'Compra no encontrada.');
  const [supplier, invoice, details] = await Promise.all([
    Proveedor.findByPk(purchase.id_proveedor, { transaction }),
    FacturaCompra.findOne({
      where: { id_compra_inventario: idCompra },
      transaction,
    }),
    DetalleCompra.findAll({
      where: { id_compra_inventario: idCompra },
      order: [['id_detalle_compra', 'ASC']],
      transaction,
    }),
  ]);
  const balances = invoice ? await purchaseBalances([invoice], transaction) : null;
  const balance = balances?.get(Number(invoice?.id_factura)) ?? null;
  const result = normalizePurchase(purchase, supplier, invoice, balance);
  const items = await Promise.all(details.map(async detail => {
    const unitsPerPackage = Number(detail.unidades_paquete);
    const packageCost = Number(detail.costo_paquete);
    return {
      inventoryItemId: Number(detail.id_insumo),
      quantityPackages: Number(detail.cantidad_paquete),
      unitsPerPackage,
      packageCost,
      quantity: Number(detail.cantidad_paquete) * unitsPerPackage,
      unitCost: packageCost / unitsPerPackage,
      lineTotal: Number(detail.subtotal),
    };
  }));
  return { ...result, items };
}

async function listPurchases(branchId, query = {}) {
  const branch = id(branchId, 'Sucursal');
  const pagination = parsePagination(query);
  const result = await CompraInventario.findAndCountAll({
    where: { id_sucursal: branch },
    order: [['id_compra_inventario', 'DESC']],
    limit: pagination.limit,
    offset: pagination.offset,
  });
  if (result.rows.length === 0) {
    return { data: [], total: Number(result.count), pagination };
  }
  const supplierIds = [...new Set(result.rows.map(row => Number(row.id_proveedor)))];
  const purchaseIds = result.rows.map(row => Number(row.id_compra_inventario));
  const [suppliers, invoices] = await Promise.all([
    Proveedor.findAll({ where: { id_proveedor: { [Op.in]: supplierIds } } }),
    FacturaCompra.findAll({
      where: { id_compra_inventario: { [Op.in]: purchaseIds } },
    }),
  ]);
  const suppliersById = new Map(suppliers.map(row => [Number(row.id_proveedor), row]));
  const invoiceByPurchase = new Map(invoices.map(row => [
    Number(row.id_compra_inventario),
    row,
  ]));
  const balances = await purchaseBalances(invoices);
  return {
    data: result.rows.map(purchase => {
      const invoice = invoiceByPurchase.get(Number(purchase.id_compra_inventario));
      return normalizePurchase(
        purchase,
        suppliersById.get(Number(purchase.id_proveedor)),
        invoice,
        invoice ? balances.get(Number(invoice.id_factura)) : null,
      );
    }),
    total: Number(result.count),
    pagination,
  };
}

async function getPurchase(branchId, rawId) {
  return loadPurchase(id(rawId, 'Compra'), id(branchId, 'Sucursal'));
}

async function listPayables(branchId) {
  const branch = id(branchId, 'Sucursal');
  const purchases = await CompraInventario.findAll({
    where: { id_sucursal: branch, credito: true },
    order: [['id_compra_inventario', 'DESC']],
  });
  if (purchases.length === 0) return [];
  const ids = purchases.map(purchase => Number(purchase.id_compra_inventario));
  const [suppliers, invoices] = await Promise.all([
    Proveedor.findAll({
      where: { id_proveedor: { [Op.in]: [...new Set(purchases.map(row => Number(row.id_proveedor)))] } },
    }),
    FacturaCompra.findAll({
      where: { id_compra_inventario: { [Op.in]: ids }, pagada: false },
      order: [['fecha_limite', 'ASC']],
    }),
  ]);
  const supplierById = new Map(suppliers.map(row => [Number(row.id_proveedor), row]));
  const purchaseById = new Map(purchases.map(row => [Number(row.id_compra_inventario), row]));
  const balances = await purchaseBalances(invoices);
  return invoices.map(invoice => normalizePurchase(
    purchaseById.get(Number(invoice.id_compra_inventario)),
    supplierById.get(Number(purchaseById.get(Number(invoice.id_compra_inventario))?.id_proveedor)),
    invoice,
    balances.get(Number(invoice.id_factura)),
  ));
}

function prepareItems(value) {
  if (!Array.isArray(value) || value.length === 0) {
    fail(400, 'Agrega al menos un insumo a la compra.');
  }
  const seen = new Set();
  return value.map(item => {
    const inventoryItemId = id(item?.inventoryItemId, 'Insumo');
    const quantityPackages = Number(item?.quantityPackages);
    const unitsPerPackage = Number(item?.unitsPerPackage);
    const packageCost = amount(item?.packageCost, 'Costo del paquete');
    if (
      !Number.isSafeInteger(quantityPackages)
      || quantityPackages <= 0
      || quantityPackages > 2147483647
      || !Number.isSafeInteger(unitsPerPackage)
      || unitsPerPackage <= 0
      || unitsPerPackage > 2147483647
      || packageCost <= 0
      || packageCost > 99999999.99
    ) {
      fail(400, 'Cantidad, unidades y costo del paquete deben ser positivos y válidos.');
    }
    if (seen.has(inventoryItemId)) fail(400, 'No se permiten insumos duplicados.');
    seen.add(inventoryItemId);
    return { inventoryItemId, quantityPackages, unitsPerPackage, packageCost };
  });
}

function normalizePurchaseInput(body) {
  const supplierId = id(body.supplierId, 'Proveedor');
  const date = validDate(body.date, 'Fecha de compra');
  const documentNumber = text(body.documentNumber, 'Número de factura', 50);
  const documentType = body.documentType;
  const category = body.category;
  const paymentCondition = body.paymentCondition;
  if (!['factura', 'ccf'].includes(documentType) || !['costo', 'gasto'].includes(category)) {
    fail(400, 'El tipo o categoría de compra no es válido.');
  }
  if (!['credito', 'contado'].includes(paymentCondition)) {
    fail(400, 'Condición de pago inválida.');
  }
  const creditDays = paymentCondition === 'credito' ? Number(body.creditDays) : 0;
  if (!Number.isSafeInteger(creditDays) || creditDays < 0 || creditDays > 3650) {
    fail(400, 'Los días de crédito no son válidos.');
  }
  const dueDate = paymentCondition === 'credito'
    ? new Date(Date.parse(`${date}T00:00:00Z`) + creditDays * 86400000)
    : new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(dueDate.getTime()) || dueDate.getUTCFullYear() > 9999) {
    fail(400, 'La fecha límite de pago no es válida.');
  }
  const paymentMethod = paymentCondition === 'contado'
    ? PAYMENT_METHODS[body.paymentMethod]
    : null;
  if (paymentCondition === 'contado' && !paymentMethod) {
    fail(400, 'Medio de pago de contado inválido.');
  }
  return {
    supplierId,
    date,
    documentNumber,
    documentType,
    category,
    credit: paymentCondition === 'credito',
    dueDate: dueDate.toISOString().slice(0, 10),
    paymentMethod,
    items: prepareItems(body.items),
  };
}

async function createPurchase(body = {}, user) {
  const purchase = normalizePurchaseInput(body);
  const branchId = id(user.branchId, 'Sucursal');
  const itemIds = purchase.items.map(item => item.inventoryItemId);

  const purchaseId = await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const branch = await Sucursal.findOne({
        attributes: ['id_sucursal'],
        where: { id_sucursal: branchId, activa: true },
        transaction,
      });
      if (!branch) fail(409, 'La sucursal no existe o está inactiva.');
      const supplier = await Proveedor.findOne({
        where: { id_proveedor: purchase.supplierId, activo: true },
        transaction,
      });
      if (!supplier) fail(409, 'El proveedor no existe o está inactivo.');
      const duplicate = await CompraInventario.findOne({
        attributes: ['id_compra_inventario'],
        where: {
          id_proveedor: purchase.supplierId,
          numero_factura: purchase.documentNumber,
        },
        transaction,
      });
      if (duplicate) fail(409, 'Ya existe una compra de ese proveedor con ese número de factura.');

      const ingredients = await Insumo.findAll({
        where: { id_insumo: { [Op.in]: itemIds }, activo: true },
        transaction,
      });
      if (ingredients.length !== itemIds.length) {
        fail(409, 'Hay insumos inexistentes o inactivos en la compra.');
      }
      const ingredientsById = new Map(ingredients.map(item => [Number(item.id_insumo), item]));
      let subtotalCents = 0;
      for (const item of purchase.items) {
        subtotalCents += cents(item.packageCost) * item.quantityPackages;
        if (!Number.isSafeInteger(subtotalCents) || subtotalCents > 99999999999999) {
          fail(400, 'El subtotal de la compra excede el límite permitido.');
        }
      }
      const taxCents = Math.round(subtotalCents * VAT_RATE);
      const totalCents = subtotalCents + taxCents;
      if (totalCents > 99999999999999) {
        fail(400, 'El total de la compra excede el límite permitido.');
      }
      const total = money(totalCents);
      const created = await CompraInventario.create({
        fecha_compra: purchase.date,
        estado: 'PENDIENTE',
        subtotal: money(subtotalCents),
        iva: money(taxCents),
        numero_factura: purchase.documentNumber,
        tipo_documento: purchase.documentType,
        categoria: purchase.category,
        credito: purchase.credit,
        id_sucursal: branchId,
        id_proveedor: purchase.supplierId,
      }, { transaction });
      const createdId = Number(created.id_compra_inventario);
      await DetalleCompra.bulkCreate(purchase.items.map(item => ({
        id_compra_inventario: createdId,
        id_insumo: item.inventoryItemId,
        cantidad_paquete: item.quantityPackages,
        unidades_paquete: item.unitsPerPackage,
        costo_paquete: item.packageCost,
      })), { transaction, returning: false });

      const stocks = await SucursalInsumo.findAll({
        where: {
          id_sucursal: branchId,
          id_insumo: { [Op.in]: itemIds },
        },
        transaction,
      });
      const stockByIngredient = new Map(stocks.map(stock => [
        Number(stock.id_insumo),
        stock,
      ]));
      const receivedByIngredient = new Map();
      for (const item of purchase.items) {
        const ingredient = ingredientsById.get(item.inventoryItemId);
        const received = Math.round(
          item.quantityPackages
          * item.unitsPerPackage
          * Number(ingredient.cant_unidad)
          * 1000,
        ) / 1000;
        if (received > 99999999999.999) {
          fail(400, 'La cantidad recibida excede el límite permitido.');
        }
        receivedByIngredient.set(
          item.inventoryItemId,
          (receivedByIngredient.get(item.inventoryItemId) ?? 0) + received,
        );
      }
      for (const [ingredientId, received] of receivedByIngredient) {
        const stock = stockByIngredient.get(ingredientId);
        if (stock) {
          const current = Number(stock.stock_actual);
          const [updated] = await SucursalInsumo.update({
            stock_actual: Math.round((current + received) * 1000) / 1000,
          }, {
            where: {
              id_sucursal_insumo: stock.id_sucursal_insumo,
              stock_actual: stock.stock_actual,
            },
            transaction,
          });
          if (updated !== 1) fail(409, 'El inventario cambió durante la compra. Actualiza e inténtalo de nuevo.');
        } else {
          await SucursalInsumo.create({
            stock_actual: received,
            stock_minimo: 0,
            id_sucursal: branchId,
            id_insumo: ingredientId,
          }, { transaction });
        }
        await Movimiento.create({
          cantidad: received,
          motivo: 'COMPRA',
          referencia: `COMPRA-${createdId}`,
          fecha: new Date(),
          id_sucursal: branchId,
          id_insumo: ingredientId,
          usuario_id: id(user.id, 'Usuario'),
        }, { transaction });
      }

      await created.update({ estado: 'REGISTRADA' }, { transaction });
      const invoice = await FacturaCompra.create({
        total,
        fecha_emision: purchase.date,
        fecha_limite: purchase.dueDate,
        pagada: false,
        id_compra_inventario: createdId,
      }, { transaction });
      if (!purchase.credit) {
        await PagoProveedor.create({
          fecha_pago: purchase.date,
          monto: total,
          metodo_pago: purchase.paymentMethod,
          id_factura: invoice.id_factura,
        }, { transaction });
      }
      return createdId;
    },
  );
  return loadPurchase(purchaseId, branchId);
}

async function payPurchase(body = {}, rawPurchaseId, branchId) {
  const purchaseId = id(rawPurchaseId, 'Compra');
  const branch = id(branchId, 'Sucursal');
  const method = PAYMENT_METHODS[body.paymentMethod];
  if (!method) fail(400, 'Medio de pago inválido.');
  const invoice = await FacturaCompra.findOne({
    include: [{
      model: CompraInventario,
      as: 'compra',
      where: { id_compra_inventario: purchaseId, id_sucursal: branch, credito: true },
      required: true,
    }],
  });
  if (!invoice) fail(404, 'Factura de crédito no encontrada.');
  const bodyAmount = body.amount == null
    ? null
    : amount(body.amount, 'Monto del pago');
  await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const lockedInvoice = await FacturaCompra.findByPk(invoice.id_factura, { transaction });
      if (!lockedInvoice) fail(404, 'Factura de crédito no encontrada.');
      const [locked] = await FacturaCompra.update({
        total: lockedInvoice.total,
      }, {
        where: { id_factura: lockedInvoice.id_factura, pagada: false },
        transaction,
      });
      if (locked !== 1) fail(409, 'La factura ya está pagada.');
      const payments = await PagoProveedor.findAll({
        attributes: ['monto'],
        where: { id_factura: lockedInvoice.id_factura },
        transaction,
      });
      const balanceCents = cents(lockedInvoice.total)
        - payments.reduce((sum, payment) => sum + cents(payment.monto), 0);
      const paymentCents = bodyAmount == null ? balanceCents : cents(bodyAmount);
      if (paymentCents <= 0) fail(409, 'La factura no tiene saldo pendiente.');
      if (paymentCents > balanceCents) fail(409, 'El monto excede el saldo pendiente de la factura.');
      await PagoProveedor.create({
        fecha_pago: todayInElSalvador(),
        monto: money(paymentCents),
        metodo_pago: method,
        id_factura: lockedInvoice.id_factura,
      }, { transaction });
    },
  );
  return loadPurchase(purchaseId, branch);
}

module.exports = {
  listSuppliers,
  saveSupplier,
  listPurchases,
  getPurchase,
  listPayables,
  createPurchase,
  payPurchase,
};
