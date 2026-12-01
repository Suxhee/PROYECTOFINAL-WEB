process.env.DB_HOST ||= 'localhost';
process.env.DB_NAME ||= 'origenes_sv_test';
process.env.DB_USER ||= 'origenes_test';
process.env.DB_PASSWORD ||= 'origenes_test';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');

const state = {
  orders: [],
  details: [],
  invoices: [],
  payments: [],
  boxes: [],
  turns: [],
  cashMovements: [],
  products: [],
  recipes: [],
  recipeDetails: [],
  ingredients: [],
  stocks: [],
  inventoryMovements: [],
  employees: [],
};
let nextOrderId = 1;
let nextDetailId = 1;
let nextInvoiceId = 1;
let nextPaymentId = 1;
let nextTurnId = 1;
let nextCashMovementId = 1;
let nextInventoryMovementId = 1;
let nextInvoiceSequence = 1;
let detailBulkCreateOptions;

function matches(record, where = {}) {
  return Reflect.ownKeys(where).every(key => {
    if (key === Op.and) return where[key].every(condition => matches(record, condition));
    if (key === Op.or) return where[key].some(condition => matches(record, condition));
    const expected = where[key];
    if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
      if (Object.hasOwn(expected, Op.in)) return expected[Op.in].includes(record[key]);
      if (Object.hasOwn(expected, Op.ne)) return record[key] !== expected[Op.ne];
      if (Object.hasOwn(expected, Op.gte)) return new Date(record[key]) >= new Date(expected[Op.gte]);
      if (Object.hasOwn(expected, Op.lt)) return new Date(record[key]) < new Date(expected[Op.lt]);
      return true;
    }
    return record[key] === expected;
  });
}

function row(values) {
  return {
    ...values,
    async update(changes) {
      Object.assign(this, changes);
      return this;
    },
  };
}

function sortRows(rows, order = []) {
  return [...rows].sort((left, right) => {
    for (const [field, direction] of order) {
      const a = left[field];
      const b = right[field];
      const difference = a instanceof Date || b instanceof Date
        ? new Date(a).getTime() - new Date(b).getTime()
        : a < b ? -1 : a > b ? 1 : 0;
      if (difference) return direction === 'DESC' ? -difference : difference;
    }
    return 0;
  });
}

function model(records, primaryKey, nextId) {
  return {
    async findByPk(value) {
      return records.find(record => Number(record[primaryKey]) === Number(value)) ?? null;
    },
    async findOne({ where = {}, order } = {}) {
      return sortRows(records.filter(record => matches(record, where)), order)[0] ?? null;
    },
    async findAll({ where = {}, order, limit, offset = 0 } = {}) {
      const selected = sortRows(records.filter(record => matches(record, where)), order);
      return limit == null ? selected : selected.slice(offset, offset + limit);
    },
    async findAndCountAll({ where = {}, order, limit, offset = 0 } = {}) {
      const selected = sortRows(records.filter(record => matches(record, where)), order);
      return { rows: selected.slice(offset, offset + limit), count: selected.length };
    },
    async create(values) {
      const created = row({ ...values, [primaryKey]: nextId() });
      records.push(created);
      return created;
    },
    async bulkCreate(values) {
      const created = values.map(value => row({ ...value, id_detalle: nextDetailId++ }));
      records.push(...created);
      return created;
    },
    async update(values, { where = {} } = {}) {
      const selected = records.filter(record => matches(record, where));
      selected.forEach(record => Object.assign(record, values));
      return [selected.length];
    },
  };
}

const sequelize = {
  async transaction(options, callback) {
    return (typeof options === 'function' ? options : callback)({ id: 'test-transaction' });
  },
  async query() {
    return [{ sequence: nextInvoiceSequence++ }];
  },
};

const Pedido = model(state.orders, 'id_pedido', () => nextOrderId++);
const DetallePedido = model(state.details, 'id_detalle', () => nextDetailId++);
const bulkCreateDetails = DetallePedido.bulkCreate;
DetallePedido.bulkCreate = async (values, options) => {
  detailBulkCreateOptions = options;
  return bulkCreateDetails(values, options);
};
const FacturaPedido = model(state.invoices, 'id_factura_pedido', () => nextInvoiceId++);
FacturaPedido.create = async values => {
  const invoice = row({
    ...values,
    total: Number((Number(values.sub_total) + Number(values.iva)).toFixed(2)),
    id_factura_pedido: nextInvoiceId++,
  });
  state.invoices.push(invoice);
  return invoice;
};
const PagoCaja = model(state.payments, 'id_pago', () => nextPaymentId++);
const Caja = model(state.boxes, 'id_caja', () => 1);
const TurnoCaja = model(state.turns, 'id_turno', () => nextTurnId++);
const MovimientoEfectivo = model(state.cashMovements, 'id_movimiento', () => nextCashMovementId++);
const Producto = model(state.products, 'id_producto', () => 1);
const Receta = model(state.recipes, 'id_receta', () => 1);
const DetalleReceta = model(state.recipeDetails, 'id_detalle', () => nextDetailId++);
const Insumo = model(state.ingredients, 'id_insumo', () => 1);
const SucursalInsumo = model(state.stocks, 'id_sucursal_insumo', () => 1);
SucursalInsumo.update = async (values, { where = {} } = {}) => {
  const selected = state.stocks.filter(stock => matches(stock, where));
  selected.forEach(stock => Object.assign(stock, values));
  return [selected.length];
};
const Movimiento = model(state.inventoryMovements, 'id_movimiento', () => nextInventoryMovementId++);
const Empleado = model(state.employees, 'id_empleado', () => 1);

require.cache[require.resolve('../src/models/index.model')] = {
  exports: {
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
    MovimientoEfectivo,
    Empleado,
  },
};

const salesService = require('../src/services/sales.service');
const cashRegisterService = require('../src/services/cashRegister.service');

function reset() {
  Object.values(state).forEach(records => records.splice(0, records.length));
  nextOrderId = 1;
  nextDetailId = 1;
  nextInvoiceId = 1;
  nextPaymentId = 1;
  nextTurnId = 1;
  nextCashMovementId = 1;
  nextInventoryMovementId = 1;
  nextInvoiceSequence = 1;
  detailBulkCreateOptions = null;
}

const user = { id: 5, employeeId: 8, branchId: 3, role: 'cajero' };

function prepareSaleData() {
  state.boxes.push(row({ id_caja: 2, id_sucursal: 3, numero_caja: 1, abierta: true }));
  state.turns.push(row({
    id_turno: 7,
    id_caja: 2,
    id_empleado: 8,
    fecha_inicio: new Date('2026-11-30T10:00:00Z'),
    fecha_cierre: null,
    monto_inicial: '25.00',
  }));
  state.employees.push(row({ id_empleado: 8, nombre: 'Cajero' }));
  state.products.push(row({
    id_producto: 10,
    nombre: 'Cafe',
    tipo_producto: 'ELABORADO',
    precio: '1.13',
    disponible: true,
  }));
  state.recipes.push(row({
    id_receta: 4,
    id_producto: 10,
    receta_disponible: true,
  }));
  state.recipeDetails.push(row({
    id_detalle: 12,
    id_receta: 4,
    id_insumo: 6,
    cantidad_insumo: '2.000',
  }));
  state.ingredients.push(row({
    id_insumo: 6,
    nombre: 'Cafe molido',
    unidad_medida: 'g',
    activo: true,
  }));
  state.stocks.push(row({
    id_sucursal_insumo: 1,
    id_sucursal: 3,
    id_insumo: 6,
    stock_actual: '10.000',
    stock_minimo: '1.000',
  }));
}

test('ORM sale registers order, stock use, invoice, payment and idempotent replay in one flow', async () => {
  reset();
  prepareSaleData();
  const request = {
    turnoId: 7,
    idempotencyKey: 'sale-once',
    tipoComprobante: 'CF',
    metodoPago: 'efectivo',
    montoRecibido: 2,
    items: [{ productId: 10, quantity: 1 }],
  };

  const first = await salesService.registerSale(request, user);
  const replay = await salesService.registerSale(request, user);

  assert.equal(first.correlativo, 'FCF-0000000001');
  assert.equal(first.subtotal, 1);
  assert.equal(first.iva, 0.13);
  assert.equal(first.total, 1.13);
  assert.equal(first.pago.cambio, 0.87);
  assert.equal(first.productos[0].nombre, 'Cafe');
  assert.deepEqual(replay, first);
  assert.equal(state.orders.length, 1);
  assert.equal(state.invoices.length, 1);
  assert.equal(state.payments.length, 1);
  assert.equal(Number(state.stocks[0].stock_actual), 8);
  assert.equal(state.inventoryMovements[0].cantidad, -2);
  assert.equal(detailBulkCreateOptions.returning, false);
});

test('cash sale with insufficient change leaves the sale untouched and accepts exact payment', async () => {
  reset();
  prepareSaleData();
  const request = {
    turnoId: 7,
    idempotencyKey: 'insufficient-change',
    tipoComprobante: 'CF',
    metodoPago: 'efectivo',
    montoRecibido: 50,
    items: [{ productId: 10, quantity: 1 }],
  };

  await assert.rejects(salesService.registerSale(request, user), /efectivo suficiente para dar el cambio/);
  assert.equal(state.orders.length, 0);
  assert.equal(state.payments.length, 0);
  assert.equal(Number(state.stocks[0].stock_actual), 10);

  const result = await salesService.registerSale({ ...request, montoRecibido: 1.13 }, user);
  assert.equal(result.pago.cambio, 0);
});

test('sale idempotency rejects reuse of a key with a different request', async () => {
  reset();
  prepareSaleData();
  const request = {
    turnoId: 7,
    idempotencyKey: 'sale-once',
    tipoComprobante: 'CF',
    metodoPago: 'efectivo',
    montoRecibido: 2,
    items: [{ productId: 10, quantity: 1 }],
  };
  await salesService.registerSale(request, user);
  await assert.rejects(
    salesService.registerSale({
      ...request,
      items: [{ productId: 10, quantity: 2 }],
    }, user),
    error => error.statusCode === 409,
  );
  assert.equal(state.orders.length, 1);
});

test('sale refuses insufficient stock before creating financial records', async () => {
  reset();
  prepareSaleData();
  state.stocks[0].stock_actual = '1.000';

  await assert.rejects(
    salesService.registerSale({
      turnoId: 7,
      idempotencyKey: 'not-enough-stock',
      tipoComprobante: 'CF',
      metodoPago: 'efectivo',
      montoRecibido: 2,
      items: [{ productId: 10, quantity: 1 }],
    }, user),
    error => error.statusCode === 409,
  );
  assert.equal(state.orders.length, 0);
  assert.equal(state.invoices.length, 0);
  assert.equal(state.payments.length, 0);
});

test('resale products consume their linked inventory item in base units', async () => {
  reset();
  state.boxes.push(row({ id_caja: 2, id_sucursal: 3, numero_caja: 1, abierta: true }));
  state.turns.push(row({
    id_turno: 7,
    id_caja: 2,
    id_empleado: 8,
    fecha_inicio: new Date('2026-11-30T10:00:00Z'),
    fecha_cierre: null,
    monto_inicial: '25.00',
  }));
  state.products.push(row({
    id_producto: 11,
    nombre: 'Agua',
    tipo_producto: 'REVENTA',
    precio: '1.50',
    disponible: true,
    id_insumo_reventa: 9,
  }));
  state.ingredients.push(row({
    id_insumo: 9,
    nombre: 'Agua embotellada',
    unidad_medida: 'unidad',
    activo: true,
  }));
  state.stocks.push(row({
    id_sucursal_insumo: 2,
    id_sucursal: 3,
    id_insumo: 9,
    stock_actual: '8.000',
    stock_minimo: '1.000',
  }));

  const result = await salesService.registerSale({
    turnoId: 7,
    idempotencyKey: 'resale-sale',
    tipoComprobante: 'CF',
    metodoPago: 'tarjeta',
    referencia: 'POS-123',
    items: [{ productId: 11, quantity: 3 }],
  }, user);

  assert.equal(result.total, 4.5);
  assert.equal(Number(state.stocks[0].stock_actual), 5);
  assert.equal(state.inventoryMovements[0].cantidad, -3);
  assert.equal(state.payments[0].metodo_pago, 'TARJETA');
});

test('cash closing stores exact channel totals and returns the normalized summary', async () => {
  reset();
  prepareSaleData();
  state.payments.push(
    row({ id_pago: 1, id_turno: 7, metodo_pago: 'EFECTIVO', monto_total: '10.00' }),
    row({ id_pago: 2, id_turno: 7, metodo_pago: 'TARJETA', monto_total: '8.00' }),
    row({ id_pago: 3, id_turno: 7, metodo_pago: 'DIGITAL', monto_total: '5.00' }),
  );
  state.cashMovements.push(row({
    id_movimiento: 1,
    id_turno: 7,
    id_empleado: 8,
    tipo: 'ingreso',
    monto: '2.00',
    fecha: new Date('2026-11-30T11:00:00Z'),
  }));
  state.cashMovements.push(row({
    id_movimiento: 2,
    id_turno: 7,
    id_empleado: 8,
    tipo: 'retiro',
    monto: '3.00',
    fecha: new Date('2026-11-30T12:00:00Z'),
  }));

  const result = await cashRegisterService.closeTurn({
    turnoId: 7,
    efectivoContado: 34,
    tarjetaContada: 8,
    digitalContado: 5,
    observacion: '',
  }, user);

  assert.equal(result.estado, 'cerrada');
  assert.equal(result.efectivoEsperado, 34);
  assert.equal(result.efectivoContado, 34);
  assert.equal(result.diferenciaTotal, 0);
  assert.equal(result.cajeroNombre, 'Cajero');
});

test('cash withdrawal cannot exceed the serialized available cash', async () => {
  reset();
  prepareSaleData();
  state.payments.push(row({
    id_pago: 1,
    id_turno: 7,
    metodo_pago: 'EFECTIVO',
    monto_total: '10.00',
  }));

  await assert.rejects(
    cashRegisterService.registerMovement({
      turnoId: 7,
      tipo: 'retiro',
      monto: 36,
      concepto: 'Retiro de prueba',
    }, user),
    error => error.statusCode === 422,
  );
  assert.equal(state.cashMovements.length, 0);
});

test('cash activity merges and paginates payments and movements without loading every row', async () => {
  reset();
  prepareSaleData();
  state.invoices.push(row({
    id_factura_pedido: 20,
    correlativo: 'FCF-0000000001',
  }));
  state.payments.push(
    row({
      id_pago: 1,
      id_turno: 7,
      id_factura_pedido: 20,
      fecha_pago: new Date('2026-11-30T09:00:00Z'),
      metodo_pago: 'EFECTIVO',
      monto_total: '4.00',
    }),
    row({
      id_pago: 2,
      id_turno: 7,
      id_factura_pedido: 20,
      fecha_pago: new Date('2026-11-30T11:00:00Z'),
      metodo_pago: 'TARJETA',
      monto_total: '5.00',
    }),
  );
  state.cashMovements.push(
    row({
      id_movimiento: 1,
      id_turno: 7,
      id_empleado: 8,
      fecha: new Date('2026-11-30T08:00:00Z'),
      tipo: 'ingreso',
      monto: '1.00',
      concepto: 'Fondo',
    }),
    row({
      id_movimiento: 2,
      id_turno: 7,
      id_empleado: 8,
      fecha: new Date('2026-11-30T12:00:00Z'),
      tipo: 'retiro',
      monto: '2.00',
      concepto: 'Compra',
    }),
  );

  const firstPage = await cashRegisterService.listActivity(7, user, { page: 1, limit: 2 });
  const secondPage = await cashRegisterService.listActivity(7, user, { page: 2, limit: 2 });

  assert.equal(firstPage.total, 4);
  assert.deepEqual(firstPage.data.map(item => item.tipo), ['retiro', 'cobro']);
  assert.deepEqual(secondPage.data.map(item => item.tipo), ['cobro', 'ingreso']);
});
