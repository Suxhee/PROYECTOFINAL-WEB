process.env.DB_HOST ||= 'localhost';
process.env.DB_NAME ||= 'origenes_sv_test';
process.env.DB_USER ||= 'origenes_test';
process.env.DB_PASSWORD ||= 'origenes_test';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');

const state = {
  ingredients: [],
  stocks: [],
  movements: [],
  losses: [],
  products: [],
  recipes: [],
  details: [],
};
let nextIngredientId = 1;
let nextProductId = 1;
let nextRecipeId = 1;
let nextDetailId = 1;
let updateStockSucceeds = true;

function matches(record, where = {}) {
  return Reflect.ownKeys(where).every(key => {
    if (key === Op.and) return where[key].every(condition => matches(record, condition));
    const expected = where[key];
    if (expected && typeof expected === 'object') {
      if (Object.hasOwn(expected, Op.in)) return expected[Op.in].includes(record[key]);
      if (Object.hasOwn(expected, Op.ne)) return record[key] !== expected[Op.ne];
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

const sequelize = {
  async transaction(options, callback) {
    return (typeof options === 'function' ? options : callback)({ id: 'test-transaction' });
  },
};

const Insumo = {
  async findByPk(id) {
    return state.ingredients.find(item => item.id_insumo === Number(id)) ?? null;
  },
  async findOne({ where = {} }) {
    return state.ingredients.find(item => matches(item, where)) ?? null;
  },
  async findAll({ where = {} } = {}) {
    return state.ingredients.filter(item => matches(item, where));
  },
  async create(values) {
    const created = row({ ...values, id_insumo: nextIngredientId++ });
    state.ingredients.push(created);
    return created;
  },
  async update(values, { where = {} }) {
    const selected = state.ingredients.filter(item => matches(item, where));
    selected.forEach(item => Object.assign(item, values));
    return [selected.length];
  },
};

const SucursalInsumo = {
  async findOne({ where = {} }) {
    return state.stocks.find(item => matches(item, where)) ?? null;
  },
  async findAll({ where = {} } = {}) {
    return state.stocks.filter(item => matches(item, where));
  },
  async create(values) {
    const created = row({ id_sucursal_insumo: state.stocks.length + 1, ...values });
    state.stocks.push(created);
    return created;
  },
  async update(values, { where = {} }) {
    if (!updateStockSucceeds) return [0];
    const selected = state.stocks.filter(item => matches(item, where));
    selected.forEach(item => Object.assign(item, values));
    return [selected.length];
  },
};

const Movimiento = {
  async findAndCountAll({ where = {}, limit, offset }) {
    const rows = state.movements.filter(item => matches(item, where));
    return { rows: rows.slice(offset, offset + limit), count: rows.length };
  },
  async create(values) {
    const created = row({ ...values, id_movimiento: state.movements.length + 1 });
    state.movements.push(created);
    return created;
  },
};

const Merma = {
  async create(values) {
    const created = row({ ...values, id_merma: state.losses.length + 1 });
    state.losses.push(created);
    return created;
  },
};

const Producto = {
  async findByPk(id) {
    return state.products.find(product => product.id_producto === Number(id)) ?? null;
  },
  async findAll({ where = {} } = {}) {
    return state.products.filter(product => matches(product, where));
  },
  async create(values) {
    const created = row({ ...values, id_producto: nextProductId++ });
    state.products.push(created);
    return created;
  },
  async update(values, { where = {} }) {
    const selected = state.products.filter(product => matches(product, where));
    selected.forEach(product => Object.assign(product, values));
    return [selected.length];
  },
};

const Receta = {
  async findByPk(id) {
    return state.recipes.find(recipe => recipe.id_receta === Number(id)) ?? null;
  },
  async findOne({ where = {}, order } = {}) {
    const selected = state.recipes.filter(recipe => matches(recipe, where));
    if (order) selected.sort((left, right) => left.id_receta - right.id_receta);
    return selected[0] ?? null;
  },
  async findAll({ where = {} } = {}) {
    return state.recipes.filter(recipe => matches(recipe, where));
  },
  async create(values) {
    const created = row({ ...values, id_receta: nextRecipeId++ });
    state.recipes.push(created);
    return created;
  },
  async update(values, { where = {} }) {
    const selected = state.recipes.filter(recipe => matches(recipe, where));
    selected.forEach(recipe => Object.assign(recipe, values));
    return [selected.length];
  },
};

const DetalleReceta = {
  async findAll({ where = {} } = {}) {
    return state.details.filter(detail => matches(detail, where));
  },
  async destroy({ where = {} }) {
    const retained = state.details.filter(detail => !matches(detail, where));
    const deleted = state.details.length - retained.length;
    state.details.splice(0, state.details.length, ...retained);
    return deleted;
  },
  async bulkCreate(values) {
    const created = values.map(value => row({ ...value, id_detalle: nextDetailId++ }));
    state.details.push(...created);
    return created;
  },
};

require.cache[require.resolve('../src/models/index.model')] = {
  exports: {
    sequelize,
    Insumo,
    SucursalInsumo,
    Movimiento,
    Merma,
    Producto,
    Receta,
    DetalleReceta,
  },
};

const inventoryService = require('../src/services/inventory.service');
const catalogService = require('../src/services/catalog.service');

function reset() {
  Object.values(state).forEach(records => records.splice(0, records.length));
  nextIngredientId = 1;
  nextProductId = 1;
  nextRecipeId = 1;
  nextDetailId = 1;
  updateStockSucceeds = true;
}

test('ORM inventory reads stay within the requested branch and low-stock threshold', async () => {
  reset();
  state.ingredients.push(
    row({ id_insumo: 1, nombre: 'Cafe', unidad_medida: 'g', cant_unidad: 1, precio_unitario: 2, tipo_insumo: 'INSUMO', activo: true }),
    row({ id_insumo: 2, nombre: 'Leche', unidad_medida: 'ml', cant_unidad: 1, precio_unitario: 1, tipo_insumo: 'INSUMO', activo: true }),
  );
  state.stocks.push(
    row({ id_sucursal: 3, id_insumo: 1, stock_actual: '2.000', stock_minimo: '3.000' }),
    row({ id_sucursal: 3, id_insumo: 2, stock_actual: '8.000', stock_minimo: '3.000' }),
    row({ id_sucursal: 4, id_insumo: 1, stock_actual: '1.000', stock_minimo: '3.000' }),
  );

  const items = await inventoryService.listInventory(3);
  const alerts = await inventoryService.listLowStockAlerts({ branchId: 3 });
  assert.deepEqual(items.map(item => item.name), ['Cafe', 'Leche']);
  assert.deepEqual(alerts.map(item => item.branchId), [3]);
  assert.equal(alerts[0].shortage, 1);
});

test('creating an ingredient transactionally initializes branch stock and logs its opening quantity', async () => {
  reset();
  const saved = await inventoryService.saveIngredient(
    { name: 'Canela', unit: 'g', cost: 1.25, minStock: 2, stock: 5 },
    3,
    7,
  );

  assert.equal(saved.branchId, 3);
  assert.equal(saved.quantity, 5);
  assert.equal(state.stocks[0].stock_minimo, 2);
  assert.equal(state.movements[0].cantidad, 5);
  assert.equal(state.movements[0].referencia, 'STOCK-INICIAL');
});

test('ingredient creation rejects case-insensitive duplicate names before writing', async () => {
  let created = false;
  const repository = {
    async transaction(callback) { return callback({ id: 'test-transaction' }); },
    async findDuplicateIngredient() { return { id_insumo: 2 }; },
    async createIngredient() { created = true; },
  };

  await assert.rejects(
    inventoryService.saveIngredient(
      { name: 'Cafe', unit: 'g' },
      3,
      7,
      undefined,
      repository,
    ),
    error => error.statusCode === 409,
  );
  assert.equal(created, false);
});

test('physical stock counts record losses and movements atomically', async () => {
  reset();
  state.ingredients.push(row({
    id_insumo: 6,
    nombre: 'Cafe',
    unidad_medida: 'g',
    cant_unidad: 1,
    precio_unitario: 2,
    tipo_insumo: 'INSUMO',
    activo: true,
  }));
  state.stocks.push(row({
    id_sucursal: 3,
    id_insumo: 6,
    stock_actual: '5.000',
    stock_minimo: '1.000',
  }));

  const result = await inventoryService.setStockCount({
    branchId: 3,
    inventoryId: 6,
    userId: 7,
    cantidadReal: 3,
    nota: 'Conteo físico',
  });

  assert.deepEqual(result, { stock_actual: 3, diferencia: -2 });
  assert.equal(state.losses[0].cantidad, 2);
  assert.equal(state.losses[0].motivo, 'DIFERENCIA');
  assert.equal(state.movements[0].cantidad, -2);
  assert.equal(state.movements[0].motivo, 'MERMA');
  assert.equal(state.movements[0].referencia, 'MERMA-1');
});

test('stock-count endpoint rejects non-count movement types and avoids no-op records', async () => {
  reset();
  await assert.rejects(
    inventoryService.setStockCount({
      branchId: 3,
      inventoryId: 6,
      userId: 7,
      quantity: 3,
      note: 'Conteo',
      type: 'entrada',
    }),
    error => error.statusCode === 400,
  );

  state.ingredients.push(row({
    id_insumo: 6,
    nombre: 'Cafe',
    unidad_medida: 'g',
    cant_unidad: 1,
    precio_unitario: 2,
    tipo_insumo: 'INSUMO',
    activo: true,
  }));
  state.stocks.push(row({
    id_sucursal: 3,
    id_insumo: 6,
    stock_actual: '3.000',
    stock_minimo: '1.000',
  }));
  assert.deepEqual(await inventoryService.setStockCount({
    branchId: 3,
    inventoryId: 6,
    userId: 7,
    quantity: 3,
    note: 'Conteo',
  }), { stock_actual: 3, diferencia: 0 });
  assert.equal(state.movements.length, 0);
  assert.equal(state.losses.length, 0);
});

test('concurrent stock changes fail rather than overwrite a newer quantity', async () => {
  reset();
  state.ingredients.push(row({
    id_insumo: 6,
    nombre: 'Cafe',
    unidad_medida: 'g',
    cant_unidad: 1,
    precio_unitario: 2,
    tipo_insumo: 'INSUMO',
    activo: true,
  }));
  state.stocks.push(row({
    id_sucursal: 3,
    id_insumo: 6,
    stock_actual: '5.000',
    stock_minimo: '1.000',
  }));
  updateStockSucceeds = false;

  await assert.rejects(
    inventoryService.setStockCount({
      branchId: 3,
      inventoryId: 6,
      userId: 7,
      quantity: 3,
      note: 'Conteo físico',
    }),
    error => error.statusCode === 409,
  );
  assert.equal(state.movements.length, 0);
  assert.equal(state.losses.length, 0);
});

test('catalog products use branch stock and require a configured active resale ingredient', async () => {
  reset();
  state.ingredients.push(row({
    id_insumo: 5,
    nombre: 'Botella',
    unidad_medida: 'unidad',
    cant_unidad: 1,
    precio_unitario: 1,
    tipo_insumo: 'REVENTA',
    activo: true,
  }));
  state.stocks.push(row({
    id_sucursal: 3,
    id_insumo: 5,
    stock_actual: '8.000',
    stock_minimo: '1.000',
  }));

  const product = await catalogService.saveProduct({
    name: 'Agua',
    category: 'Bebidas',
    price: 2.5,
    type: 'reventa',
    inventoryItemId: 5,
  }, 3);

  assert.equal(product.type, 'reventa');
  assert.equal(product.category, 'Bebidas');
  assert.equal(product.stock, 8);
  assert.equal(product.inventoryItemId, 5);
});

test('recipe creation replaces detail rows using ORM and returns ingredient units', async () => {
  reset();
  state.products.push(row({
    id_producto: 9,
    nombre: 'Cafe con leche',
    tipo_producto: 'ELABORADO',
    precio: 3,
    disponible: true,
    categoria: 'Bebidas',
  }));
  state.ingredients.push(row({
    id_insumo: 5,
    nombre: 'Cafe',
    unidad_medida: 'g',
    cant_unidad: 1,
    precio_unitario: 1,
    tipo_insumo: 'INSUMO',
    activo: true,
  }));

  const recipe = await catalogService.saveRecipe({
    productId: 9,
    items: [{ inventoryItemId: 5, quantity: 12.5 }],
  });

  assert.equal(recipe.productId, 9);
  assert.deepEqual(recipe.items[0], {
    id: 1,
    inventoryItemId: 5,
    quantity: 12.5,
    unit: 'g',
  });
  assert.equal(state.details.length, 1);
});
