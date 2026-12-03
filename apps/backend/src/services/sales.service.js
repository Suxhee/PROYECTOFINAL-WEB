const { createHash } = require('node:crypto');
const { Op, QueryTypes, Transaction } = require('sequelize');
const {
  sequelize,
  Pedido,
  DetallePedido,
  FacturaPedido,
  PagoCaja,
  TurnoCaja,
  Caja,
  Producto,
  Receta,
  DetalleReceta,
  Insumo,
  SucursalInsumo,
  Movimiento,
} = require('../models/index.model');
const { id, text } = require('../utils/validation');
const { parsePagination } = require('../utils/pagination');
const { httpError } = require('../middlewares/errorHandler');
const { availableCashCents } = require('./cashRegister.service');

const IVA_RATE = 0.13;
const MAX_ORDER_TOTAL_CENTS = 9999999999;

function fail(status, message) {
  throw httpError(status, message);
}

function cents(value, label) {
  if (
    value == null
    || value === ''
    || !Number.isFinite(Number(value))
    || Number(value) < 0
  ) {
    fail(400, `${label} inválido.`);
  }
  return Math.round(Number(value) * 100);
}

function dollars(value) {
  return Number((value / 100).toFixed(2));
}

function normalizeCustomer(documentType, customer) {
  if (documentType !== 'CCF' && documentType !== 'FCF') {
    fail(400, 'Tipo de comprobante inválido.');
  }
  if (customer == null) {
    if (documentType === 'CCF') fail(400, 'El crédito fiscal requiere datos del cliente.');
    return null;
  }
  if (typeof customer !== 'object' || Array.isArray(customer)) {
    fail(400, 'Los datos del cliente no son válidos.');
  }

  const clean = {
    razonSocial: text(customer.razonSocial, 'Razón social', 120),
  };
  if (documentType === 'CCF') {
    clean.nit = text(customer.nit, 'NIT', 20);
    clean.nrc = text(customer.nrc, 'NRC', 20);
    clean.giro = text(customer.giro, 'Giro', 100);
    clean.direccion = text(customer.direccion, 'Dirección', 200);
  }
  const serialized = JSON.stringify(clean);
  if (serialized.length > 1000) fail(400, 'Los datos del cliente exceden el límite permitido.');
  return { clean, serialized };
}

function normalizeSaleRequest(body, user) {
  const paymentMethods = {
    efectivo: 'EFECTIVO',
    tarjeta: 'TARJETA',
    digital: 'DIGITAL',
  };

  const paymentMethod =
    paymentMethods[body.metodoPago ?? body.paymentMethod];

  if (!paymentMethod) {
    fail(400, 'Método de pago inválido.');
  }

  const rawDocumentType =
    body.tipoComprobante ?? body.documentType;

  const documentType =
    rawDocumentType === 'CF' ? 'FCF' : rawDocumentType;

  const customer = normalizeCustomer(
    documentType,
    body.cliente ?? body.customer
  );

  const turnId = id(
    body.turnoId ?? body.turnId,
    'Turno'
  );

  const rawItems = body.items ?? body.productos;

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    fail(400, 'La venta debe incluir al menos un producto.');
  }

  const items = rawItems.map(item => ({
    productId: id(
      item?.productId ?? item?.productoId,
      'Producto'
    ),
    quantity: id(
      item?.quantity ?? item?.cantidad,
      'Cantidad'
    ),
  }));

  const idempotencyKey = text(
    body.idempotencyKey,
    'Clave de venta',
    64
  );

  const reference =
    paymentMethod === 'EFECTIVO'
      ? null
      : text(
          body.referencia ?? body.reference,
          'Referencia',
          100
        );

  const receivedCents =
    paymentMethod === 'EFECTIVO'
      ? cents(
          body.montoRecibido ?? body.amountReceived,
          'Efectivo recibido'
        )
      : null;

  if (paymentMethod === 'EFECTIVO' && receivedCents <= 0) {
    fail(400, 'El efectivo recibido debe ser mayor que cero.');
  }

  const orderType = body.tipoPedido ?? 'LOCAL';

  if (!['LOCAL', 'DOMICILIO', 'LLEVAR'].includes(orderType)) {
    fail(400, 'Tipo de pedido inválido.');
  }

  const requestPayload = {
    branchId: id(user.branchId, 'Sucursal'),
    turnId,
    orderType,
    documentType,
    customer: customer?.clean ?? null,
    paymentMethod,
    reference,
    amountReceived:
      receivedCents == null
        ? null
        : dollars(receivedCents),
    items,
  };

  return {
    ...requestPayload,
    userId: id(user.id, 'Usuario'),
    employeeId: id(user.employeeId, 'Empleado'),

    // Obtener el rol del usuario autenticado.
    role: String(user.role).toLowerCase(),

    idempotencyKey,
    customerJson: customer?.serialized ?? null,
    receivedCents,
    requestHash: createHash('sha256')
      .update(
        Buffer.from(
          JSON.stringify(requestPayload),
          'utf16le'
        )
      )
      .digest('hex')
      .toUpperCase(),
  };
}

function combineItems(items) {
  const quantities = new Map();
  for (const item of items) {
    const quantity = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (quantity > 2147483647) fail(400, 'La cantidad total del producto excede el límite permitido.');
    quantities.set(item.productId, quantity);
  }
  return quantities;
}

async function lockOpenTurn(
  turnId,
  branchId,
  employeeId,
  role,
  transaction
) {
  // Verificar que el usuario tenga permiso para vender.
  if (!['admin', 'gerente', 'cajero'].includes(role)) {
    fail(403, 'No tienes permiso para realizar ventas.');
  }

  // Buscar el turno seleccionado.
  const turn = await TurnoCaja.findByPk(turnId, {
    transaction,
  });

  if (!turn) {
    fail(
      409,
      'El turno no está abierto en la sucursal de la venta.'
    );
  }

  // Comprobar que la caja pertenezca a la sucursal
  // seleccionada y que esté habilitada.
  const box = await Caja.findOne({
    attributes: [
      'id_caja',
      'id_sucursal',
      'abierta',
    ],
    where: {
      id_caja: turn.id_caja,
      id_sucursal: branchId,
      abierta: true,
    },
    transaction,
  });

  if (!box || turn.fecha_cierre != null) {
    fail(
      409,
      'El turno no está abierto en la sucursal de la venta.'
    );
  }

  // Solo el administrador puede vender
  // utilizando el turno de otro empleado.
  if (
    role !== 'admin' &&
    Number(turn.id_empleado) !== employeeId
  ) {
    fail(403, 'No tienes permiso para vender en este turno.');
  }

  // Bloquear temporalmente el turno durante la venta
  // para evitar conflictos con el cierre de caja.
  const [locked] = await TurnoCaja.update(
    {
      monto_inicial: turn.monto_inicial,
    },
    {
      where: {
        id_turno: turnId,
        id_caja: box.id_caja,
        fecha_cierre: null,
      },
      transaction,
    }
  );

  if (locked !== 1) {
    fail(409, 'El turno ya no está abierto.');
  }

  return turn;
}

async function invoiceForIdempotency(key, transaction) {
  return FacturaPedido.findOne({
    where: { clave_idempotencia: key },
    transaction,
  });
}

async function getSaleResult(invoice, transaction) {
  const order = await Pedido.findByPk(invoice.id_pedido, { transaction });
  if (!order) fail(500, 'La factura registrada no tiene un pedido asociado.');
  const [details, payment] = await Promise.all([
    DetallePedido.findAll({
      where: { id_pedido: order.id_pedido },
      order: [['id_detalle', 'ASC']],
      transaction,
    }),
    PagoCaja.findOne({
      where: { id_factura_pedido: invoice.id_factura_pedido },
      order: [['id_pago', 'DESC']],
      transaction,
    }),
  ]);
  if (!payment) fail(500, 'La factura registrada no tiene un pago asociado.');
  const productIds = [...new Set(details.map(detail => Number(detail.id_producto)))];
  const products = productIds.length === 0
    ? []
    : await Producto.findAll({
      attributes: ['id_producto', 'nombre'],
      where: { id_producto: { [Op.in]: productIds } },
      transaction,
    });
  const names = new Map(products.map(product => [Number(product.id_producto), product.nombre]));

  return {
    id: Number(invoice.id_factura_pedido),
    orderId: Number(order.id_pedido),
    correlativo: invoice.correlativo,
    fecha: order.fecha,
    productos: details.map(detail => ({
      productoId: Number(detail.id_producto),
      nombre: names.get(Number(detail.id_producto)) ?? null,
      cantidad: Number(detail.cantidad),
      precio: Number(detail.precio_unitario),
    })),
    subtotal: Number(invoice.sub_total),
    iva: Number(invoice.iva),
    total: Number(invoice.total),
    pago: {
      tipoComprobante: invoice.tipo_documento === 'CCF' ? 'CCF' : 'CF',
      metodoPago: String(payment.metodo_pago).toLowerCase(),
      cliente: invoice.cliente_json ?? null,
      montoRecibido: Number(payment.monto_recibido ?? payment.monto_total),
      cambio: Number(payment.cambio ?? 0),
      referencia: payment.referencia ?? null,
    },
  };
}

async function loadProducts(productIds, transaction) {
  const products = await Producto.findAll({
    where: { id_producto: { [Op.in]: productIds }, disponible: true },
    transaction,
  });
  const byId = new Map(products.map(product => [Number(product.id_producto), product]));
  return byId;
}

async function loadRecipes(productIds, transaction) {
  const recipes = await Receta.findAll({
    where: { id_producto: { [Op.in]: productIds }, receta_disponible: true },
    order: [['id_producto', 'ASC'], ['id_receta', 'ASC']],
    transaction,
  });
  if (recipes.length === 0) return new Map();
  const recipeIds = recipes.map(recipe => Number(recipe.id_receta));
  const details = await DetalleReceta.findAll({
    where: { id_receta: { [Op.in]: recipeIds } },
    transaction,
  });
  const byRecipeId = new Map();
  for (const detail of details) {
    const key = Number(detail.id_receta);
    const rows = byRecipeId.get(key) ?? [];
    rows.push({
      inventoryId: Number(detail.id_insumo),
      quantity: Number(detail.cantidad_insumo),
    });
    byRecipeId.set(key, rows);
  }
  const result = new Map();
  for (const recipe of recipes) {
    const productId = Number(recipe.id_producto);
    const rows = result.get(productId) ?? [];
    rows.push(...(byRecipeId.get(Number(recipe.id_receta)) ?? []));
    result.set(productId, rows);
  }
  return result;
}

async function getInventoryRows(branchId, inventoryIds, transaction) {
  if (inventoryIds.length === 0) return new Map();
  const stocks = await SucursalInsumo.findAll({
    where: {
      id_sucursal: branchId,
      id_insumo: { [Op.in]: inventoryIds },
    },
    transaction,
  });
  const ingredients = await Insumo.findAll({
    attributes: ['id_insumo', 'nombre', 'unidad_medida'],
    where: { id_insumo: { [Op.in]: inventoryIds } },
    transaction,
  });
  const ingredientsById = new Map(ingredients.map(ingredient => [
    Number(ingredient.id_insumo),
    ingredient,
  ]));
  return new Map(stocks.map(stock => {
    const ingredient = ingredientsById.get(Number(stock.id_insumo));
    return [Number(stock.id_insumo), {
      id: Number(stock.id_insumo),
      branchId: Number(stock.id_sucursal),
      ingredientId: Number(stock.id_insumo),
      ingredientName: ingredient?.nombre ?? null,
      quantity: stock.stock_actual,
      unit: ingredient?.unidad_medida ?? null,
    }];
  }));
}

async function updateStock(branchId, inventory, quantity, orderId, userId, transaction) {
  const resultingQuantity = Math.round((Number(inventory.quantity) - quantity) * 1000) / 1000;
  const [updated] = await SucursalInsumo.update({
    stock_actual: resultingQuantity,
  }, {
    where: {
      id_sucursal: branchId,
      id_insumo: inventory.id,
      stock_actual: inventory.quantity,
    },
    transaction,
  });
  if (updated !== 1) {
    fail(409, 'El inventario cambió durante la venta. Actualiza las existencias e inténtalo de nuevo.');
  }
  await Movimiento.create({
    cantidad: -quantity,
    motivo: 'VENTA',
    referencia: `PEDIDO-${orderId}`,
    fecha: new Date(),
    id_sucursal: branchId,
    id_insumo: inventory.id,
    usuario_id: userId,
  }, { transaction });
}

async function nextInvoiceNumber(transaction) {
  // SQL Server sequences have no ORM operation; this fixed query has no user input.
  const [row] = await sequelize.query(
    'SELECT NEXT VALUE FOR ventas.sq_correlativo_factura AS sequence',
    {
      type: QueryTypes.SELECT,
      transaction,
    },
  );
  const sequence = Number(row?.sequence);
  if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence > 2147483647) {
    fail(500, 'No se pudo obtener un correlativo de factura válido.');
  }
  return sequence;
}

async function registerSale(body = {}, user) {
  const sale = normalizeSaleRequest(body, user);
  const quantitiesByProduct = combineItems(sale.items);

  try {
    return await sequelize.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async transaction => {
        const turn = await lockOpenTurn(
          sale.turnId,
          sale.branchId,
          sale.employeeId,
          sale.role,
          transaction
        );
        const existingInvoice = await invoiceForIdempotency(sale.idempotencyKey, transaction);
        if (existingInvoice) {
        if (
          Number(existingInvoice.usuario_id) !== sale.userId ||
          existingInvoice.solicitud_hash !== sale.requestHash
          ) {            fail(409, 'La clave de idempotencia ya se usó con otra venta.');
          }
          return getSaleResult(existingInvoice, transaction);
        }

        const productIds = [...quantitiesByProduct.keys()];
        const productsById = await loadProducts(productIds, transaction);
        if (productsById.size !== productIds.length) {
          fail(404, 'Hay productos inexistentes o no disponibles.');
        }
        const recipesByProduct = await loadRecipes(productIds, transaction);
        const lines = [];
        const requirements = new Map();
        let totalCents = 0;

        for (const [productId, quantity] of quantitiesByProduct) {
          const product = productsById.get(productId);
          const priceCents = cents(product.precio, `Precio del producto ${productId}`);
          const lineTotal = priceCents * quantity;
          if (!Number.isSafeInteger(lineTotal)) fail(400, 'El total de la venta excede el límite permitido.');
          totalCents += lineTotal;
          lines.push({
            id_producto: productId,
            cantidad: quantity,
            precio_unitario: dollars(priceCents),
            productName: product.nombre,
          });

          if (product.tipo_producto === 'REVENTA') {
            if (product.id_insumo_reventa == null) {
              fail(409, `El producto "${product.nombre}" no tiene insumo de inventario asociado.`);
            }
            const inventoryId = Number(product.id_insumo_reventa);
            requirements.set(inventoryId, (requirements.get(inventoryId) ?? 0) + quantity);
            continue;
          }

          if (product.tipo_producto !== 'ELABORADO') {
            fail(409, `El producto "${product.nombre}" no tiene un tipo de venta configurado.`);
          }
          const recipe = recipesByProduct.get(productId);
          if (!recipe?.length) {
            fail(409, `El producto elaborado "${product.nombre}" no tiene receta configurada.`);
          }
          for (const item of recipe) {
            const required = Number((item.quantity * quantity).toFixed(3));
            requirements.set(
              item.inventoryId,
              Number(((requirements.get(item.inventoryId) ?? 0) + required).toFixed(3)),
            );
          }
        }

        if (totalCents <= 0 || totalCents > MAX_ORDER_TOTAL_CENTS) {
          fail(409, 'El total de la venta debe ser mayor que cero y estar dentro del límite permitido.');
        }
        const stockById = await getInventoryRows(
          sale.branchId,
          [...requirements.keys()],
          transaction,
        );
        for (const [inventoryId, required] of requirements) {
          const inventory = stockById.get(inventoryId);
          const available = Number(inventory?.quantity ?? 0);
          if (!inventory || !Number.isFinite(available) || available < required) {
            const name = inventory?.ingredientName ?? `insumo ${inventoryId}`;
            const unit = inventory?.unit ? ` ${inventory.unit}` : '';
            fail(409, `Existencia insuficiente de "${name}". Disponible: ${available}${unit}; requerido: ${required}${unit}.`);
          }
        }

        if (sale.receivedCents != null && sale.receivedCents < totalCents) {
          fail(409, 'El efectivo recibido es inferior al total calculado.');
        }
        const receivedCents = sale.receivedCents ?? totalCents;
        const changeCents = receivedCents - totalCents;
        if (changeCents > 0 && changeCents > await availableCashCents(turn, transaction)) {
          fail(409, 'La caja no tiene efectivo suficiente para dar el cambio. Ingresa el monto exacto o usa otro método de pago.');
        }

        const order = await Pedido.create({
          tipo_pedido: sale.orderType,
          estado: 'PENDIENTE',
          total: 0,
          id_empleado: sale.employeeId,
          id_sucursal: sale.branchId,
        }, { transaction });
        await DetallePedido.bulkCreate(lines.map(line => ({
          id_pedido: order.id_pedido,
          id_producto: line.id_producto,
          cantidad: line.cantidad,
          precio_unitario: line.precio_unitario,
        })), { transaction, returning: false });

        for (const [inventoryId, required] of [...requirements].sort(([left], [right]) => left - right)) {
          const inventory = stockById.get(inventoryId);
          await updateStock(sale.branchId, inventory, required, order.id_pedido, sale.userId, transaction);
        }
        await order.update({ estado: 'ENTREGADO' }, { transaction });

        const subtotalCents = Math.round(totalCents / (1 + IVA_RATE));
        const ivaCents = totalCents - subtotalCents;
        const total = dollars(totalCents);
        const sequence = await nextInvoiceNumber(transaction);
        const correlativo = `${sale.documentType}-${String(sequence).padStart(10, '0')}`;
        const invoice = await FacturaPedido.create({
          fecha_emision: new Date(),
          sub_total: dollars(subtotalCents),
          iva: dollars(ivaCents),
          pagada: false,
          tipo_documento: sale.documentType,
          correlativo,
          cliente_json: sale.customer,
          clave_idempotencia: sale.idempotencyKey,
          solicitud_hash: sale.requestHash,
          id_pedido: order.id_pedido,
          usuario_id: sale.userId,
        }, { transaction });
        await PagoCaja.create({
          metodo_pago: sale.paymentMethod,
          monto_total: total,
          id_turno: sale.turnId,
          id_factura_pedido: invoice.id_factura_pedido,
          referencia: sale.reference,
          monto_recibido: dollars(receivedCents),
          cambio: dollars(changeCents),
        }, { transaction });

        return getSaleResult(invoice, transaction);
      },
    );
  } catch (error) {
    const number = error.original?.number ?? error.parent?.number;

    if (number !== 2601 && number !== 2627) {
      throw error;
    }

    return sequelize.transaction(
      {
        isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE,
      },
      async transaction => {
        // Verificar nuevamente los permisos sobre el turno.
        await lockOpenTurn(
          sale.turnId,
          sale.branchId,
          sale.employeeId,
          sale.role,
          transaction
        );

        const existingInvoice = await invoiceForIdempotency(
          sale.idempotencyKey,
          transaction
        );

        if (!existingInvoice) {
          throw error;
        }

        if (
          Number(existingInvoice.usuario_id) !== sale.userId ||
          existingInvoice.solicitud_hash !== sale.requestHash
        ) {
          fail(
            409,
            'La clave de idempotencia ya se usó con otra venta.'
          );
        }

        return getSaleResult(
          existingInvoice,
          transaction
        );
      }
    );
  }
}
function mapSale(order, invoice) {
  return {
    id: Number(order.id_pedido),
    date: order.fecha,
    total: Number(order.total),
    status: order.estado,
    branchId: Number(order.id_sucursal),
    invoiceId: invoice ? Number(invoice.id_factura_pedido) : null,
    correlativo: invoice?.correlativo ?? null,
    subtotal: invoice ? Number(invoice.sub_total) : null,
    iva: invoice ? Number(invoice.iva) : null,
    invoiceTotal: invoice ? Number(invoice.total) : null,
    documentType: invoice?.tipo_documento ?? null,
    paid: invoice ? Boolean(invoice.pagada) : null,
  };
}

async function listSales(branchId, query = {}) {
  const branch = id(branchId, 'Sucursal');
  const pagination = parsePagination(query);
  const result = await Pedido.findAndCountAll({
    where: { id_sucursal: branch },
    order: [['fecha', 'DESC'], ['id_pedido', 'DESC']],
    limit: pagination.limit,
    offset: pagination.offset,
  });
  const orderIds = result.rows.map(order => Number(order.id_pedido));
  const invoices = orderIds.length === 0
    ? []
    : await FacturaPedido.findAll({
      where: { id_pedido: { [Op.in]: orderIds } },
    });
  const invoicesByOrder = new Map(invoices.map(invoice => [Number(invoice.id_pedido), invoice]));
  return {
    data: result.rows.map(order => mapSale(order, invoicesByOrder.get(Number(order.id_pedido)))),
    total: Number(result.count),
    pagination,
  };
}

async function getSale(saleId, branchId) {
  const orderKey = id(saleId, 'Venta');
  const branch = id(branchId, 'Sucursal');
  const order = await Pedido.findOne({
    where: { id_pedido: orderKey, id_sucursal: branch },
  });
  if (!order) fail(404, 'Venta no encontrada.');
  const invoice = await FacturaPedido.findOne({ where: { id_pedido: orderKey } });
  const details = await DetallePedido.findAll({
    where: { id_pedido: orderKey },
    order: [['id_detalle', 'ASC']],
  });
  const products = details.length === 0
    ? []
    : await Producto.findAll({
      attributes: ['id_producto', 'nombre'],
      where: { id_producto: { [Op.in]: [...new Set(details.map(item => Number(item.id_producto)))] } },
    });
  const names = new Map(products.map(product => [Number(product.id_producto), product.nombre]));
  return {
    ...mapSale(order, invoice),
    items: details.map(detail => ({
      productId: Number(detail.id_producto),
      name: names.get(Number(detail.id_producto)) ?? null,
      quantity: Number(detail.cantidad),
      unitPrice: Number(detail.precio_unitario),
    })),
  };
}

async function dailySummary(branchId) {
  const branch = id(branchId, 'Sucursal');
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = type => dateParts.find(item => item.type === type).value;
  const today = `${part('year')}-${part('month')}-${part('day')}`;
  const invoices = await FacturaPedido.findAll({
    attributes: ['id_pedido', 'total'],
    where: { fecha_emision: today, pagada: true },
  });
  const invoiceByOrder = new Map(invoices.map(invoice => [Number(invoice.id_pedido), invoice]));
  const ids = [...invoiceByOrder.keys()];
  if (ids.length === 0) return { count: 0, total: 0 };
  const orders = await Pedido.findAll({
    attributes: ['id_pedido'],
    where: { id_pedido: { [Op.in]: ids }, id_sucursal: branch },
  });
  const scopedInvoices = orders.map(order => invoiceByOrder.get(Number(order.id_pedido)));
  return {
    count: scopedInvoices.length,
    total: Number(scopedInvoices.reduce((sum, invoice) => sum + Number(invoice.total), 0).toFixed(2)),
  };
}

async function cancelSale(saleId, branchId) {
  const key = id(saleId, 'Venta');
  const branch = id(branchId, 'Sucursal');
  return sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const order = await Pedido.findOne({
        where: { id_pedido: key, id_sucursal: branch },
        transaction,
      });
      if (!order) fail(404, 'Venta no encontrada.');
      if (order.estado !== 'PENDIENTE') {
        fail(409, 'Solo se pueden anular pedidos pendientes sin factura.');
      }
      const invoice = await FacturaPedido.findOne({
        attributes: ['id_factura_pedido'],
        where: { id_pedido: key },
        transaction,
      });
      if (invoice) fail(409, 'Solo se pueden anular pedidos pendientes sin factura.');

      const [updated] = await Pedido.update({ estado: 'CANCELADO' }, {
        where: {
          id_pedido: key,
          id_sucursal: branch,
          estado: 'PENDIENTE',
        },
        transaction,
      });
      if (updated !== 1) fail(409, 'El pedido ya no se puede anular.');
      return { id: key, status: 'CANCELADO' };
    },
  );
}

module.exports = {
  registerSale,
  listSales,
  getSale,
  dailySummary,
  cancelSale,
};
