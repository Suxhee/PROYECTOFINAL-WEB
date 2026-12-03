process.env.DB_HOST ||= 'localhost';
process.env.DB_NAME ||= 'origenes_sv_test';
process.env.DB_USER ||= 'origenes_test';
process.env.DB_PASSWORD ||= 'origenes_test';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');

const state = {
  branches: [],
  users: [],
  suppliers: [],
  purchases: [],
  purchaseDetails: [],
  invoices: [],
  supplierPayments: [],
  ingredients: [],
  stocks: [],
  stockMovements: [],
  employees: [],
  assignments: [],
  jobs: [],
  periods: [],
  configurations: [],
  payrolls: [],
  payrollDetails: [],
  payrollDeductions: [],
};
const counters = {};
let purchaseDetailBulkCreateOptions;

function matches(record, where = {}) {
  return Reflect.ownKeys(where).every(key => {
    if (key === Op.and) return where[key].every(condition => Array.isArray(condition)
      ? String(record.correo ?? '').toLowerCase() === condition.at(-1)
      : matches(record, condition));
    if (key === Op.or) return where[key].some(condition => matches(record, condition));
    const expected = where[key];
    if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
      if (Object.hasOwn(expected, Op.in)) return expected[Op.in].includes(record[key]);
      if (Object.hasOwn(expected, Op.ne)) return record[key] !== expected[Op.ne];
      if (Object.hasOwn(expected, Op.lte)) return String(record[key]) <= String(expected[Op.lte]);
      if (Object.hasOwn(expected, Op.gte)) return String(record[key]) >= String(expected[Op.gte]);
      if (Object.hasOwn(expected, Op.like)) {
        return String(record[key] ?? '').startsWith(expected[Op.like].replace(/%$/, ''));
      }
      return true;
    }
    return record[key] === expected;
  });
}

function instance(values) {
  return {
    ...values,
    async update(changes) {
      Object.assign(this, changes);
      return this;
    },
  };
}

function model(records, primaryKey, tableName) {
  return {
    async findByPk(key) {
      return records.find(record => Number(record[primaryKey]) === Number(key)) ?? null;
    },
    async findOne({ where = {}, order } = {}) {
      const found = records.filter(record => matches(record, where));
      if (order) {
        found.sort((left, right) => {
          for (const [field, direction] of order) {
            if (left[field] === right[field]) continue;
            const comparison = left[field] < right[field] ? -1 : 1;
            return direction === 'DESC' ? -comparison : comparison;
          }
          return 0;
        });
      }
      return found[0] ?? null;
    },
    async findAll({ where = {}, order } = {}) {
      const found = records.filter(record => matches(record, where));
      if (order) {
        found.sort((left, right) => {
          for (const [field, direction] of order) {
            if (left[field] === right[field]) continue;
            const comparison = left[field] < right[field] ? -1 : 1;
            return direction === 'DESC' ? -comparison : comparison;
          }
          return 0;
        });
      }
      return found;
    },
    async create(values) {
      counters[tableName] = (counters[tableName] ?? 0) + 1;
      const computed = tableName === 'purchase'
        ? { total: Number((Number(values.subtotal) + Number(values.iva)).toFixed(2)) }
        : tableName === 'purchaseDetail'
          ? { subtotal: Number((values.cantidad_paquete * values.costo_paquete).toFixed(2)) }
          : {};
      const created = instance({
        ...values,
        ...computed,
        [primaryKey]: values[primaryKey] ?? counters[tableName],
      });
      records.push(created);
      return created;
    },
    async bulkCreate(values, options) {
      if (tableName === 'purchaseDetail') {
        purchaseDetailBulkCreateOptions = options;
      }
      const created = [];
      for (const value of values) {
        created.push(await this.create(value));
      }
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
  fn: (...args) => args,
  col: (...args) => args,
  where: (...args) => args,
};

const models = {
  sequelize,
  Sucursal: model(state.branches, 'id_sucursal', 'branch'),
  Proveedor: model(state.suppliers, 'id_proveedor', 'supplier'),
  CompraInventario: model(state.purchases, 'id_compra_inventario', 'purchase'),
  DetalleCompra: model(state.purchaseDetails, 'id_detalle_compra', 'purchaseDetail'),
  FacturaCompra: model(state.invoices, 'id_factura', 'purchaseInvoice'),
  PagoProveedor: model(state.supplierPayments, 'id_pago', 'supplierPayment'),
  Insumo: model(state.ingredients, 'id_insumo', 'ingredient'),
  SucursalInsumo: model(state.stocks, 'id_sucursal_insumo', 'stock'),
  Movimiento: model(state.stockMovements, 'id_movimiento', 'stockMovement'),
  Empleado: model(state.employees, 'id_empleado', 'employee'),
  CargoEmpleado: model(state.jobs, 'id_cargo', 'job'),
  AsignacionSucursal: model(state.assignments, 'id_asignacion', 'assignment'),
  Usuario: model(state.users, 'id_usuario', 'user'),
  Sesion: { destroy: async () => 0 },
  TurnoCaja: model([], 'id_turno', 'turn'),
  PeriodoPago: model(state.periods, 'id_periodo', 'period'),
  ConfiguracionDeduccion: model(state.configurations, 'id_configuracion', 'configuration'),
  Planilla: model(state.payrolls, 'id_planilla', 'payroll'),
  DetallePlanilla: model(state.payrollDetails, 'id_detalle_planilla', 'payrollDetail'),
  DetalleDeduccion: model(state.payrollDeductions, 'id_deduccion', 'payrollDeduction'),
};
models.Usuario.unscoped = () => models.Usuario;
require.cache[require.resolve('../src/models/index.model')] = { exports: models };

const purchasesService = require('../src/services/purchases.service');
const payrollService = require('../src/services/payrollOperations.service');

function reset() {
  Object.values(state).forEach(rows => rows.splice(0, rows.length));
  Object.keys(counters).forEach(key => delete counters[key]);
  purchaseDetailBulkCreateOptions = null;
}

test('ORM purchase receives base-unit stock and atomically creates the invoice and payment', async () => {
  reset();
  state.branches.push(instance({ id_sucursal: 3, activa: true }));
  state.suppliers.push(instance({ id_proveedor: 4, compania: 'Proveedor', activo: true }));
  state.ingredients.push(instance({
    id_insumo: 8,
    cant_unidad: '0.500',
    activo: true,
  }));
  state.stocks.push(instance({
    id_sucursal_insumo: 2,
    id_sucursal: 3,
    id_insumo: 8,
    stock_actual: '4.500',
    stock_minimo: '1.000',
  }));
  const result = await purchasesService.createPurchase({
    supplierId: 4,
    date: '2026-11-29',
    documentNumber: 'F-31',
    documentType: 'factura',
    category: 'costo',
    paymentCondition: 'contado',
    paymentMethod: 'efectivo',
    items: [{ inventoryItemId: 8, quantityPackages: 2, unitsPerPackage: 10, packageCost: 10 }],
  }, { id: 5, branchId: 3 });

  assert.equal(result.subtotal, 20);
  assert.equal(result.iva, 2.6);
  assert.equal(result.total, 22.6);
  assert.equal(result.state, 'REGISTRADA');
  assert.equal(Number(state.stocks[0].stock_actual), 14.5);
  assert.equal(state.stockMovements[0].cantidad, 10);
  assert.equal(state.invoices.length, 1);
  assert.equal(state.supplierPayments[0].monto, 22.6);
  assert.equal(purchaseDetailBulkCreateOptions.returning, false);
});

test('ORM payroll applies the configured quincenal deductions and stores an auditable rule version', async () => {
  reset();
  state.branches.push(instance({ id_sucursal: 3, activa: true }));
  state.assignments.push(instance({
    id_asignacion: 1,
    id_empleado: 8,
    id_sucursal: 3,
    activa: true,
    fecha_asignacion: '2020-01-01',
    fecha_fin: null,
  }));
  state.employees.push(instance({
    id_empleado: 8,
    nombre: 'Empleado',
    activo: true,
    salario_mensual: '1200.00',
    fecha_ingreso: '2020-01-01',
    id_cargo: 1,
  }));
  state.jobs.push(instance({ id_cargo: 1, nombre_cargo: 'barista' }));
  state.configurations.push(
    instance({ id_configuracion: 1, nombre: 'ISSS empleado', porcentaje: '3.00', limite_base: '1000.00', activo: true, fecha_inicio: '2020-01-01', fecha_fin: null }),
    instance({ id_configuracion: 2, nombre: 'AFP empleado', porcentaje: '7.25', limite_base: '1000.00', activo: true, fecha_inicio: '2020-01-01', fecha_fin: null }),
    instance({ id_configuracion: 3, nombre: 'RENTA empleado', porcentaje: '10.00', limite_base: '0.00', activo: true, fecha_inicio: '2020-01-01', fecha_fin: null }),
  );
  const result = await payrollService.generatePayroll({
    anio: 2026,
    mes: 10,
    quincena: 2,
  }, { branchId: 3 });

  assert.equal(result.empleados.length, 1);
  assert.equal(result.empleados[0].salarioQuincenal, 600);
  assert.equal(result.empleados[0].isss, 18);
  assert.equal(result.empleados[0].afp, 43.5);
  assert.equal(result.empleados[0].renta, 53.85);
  assert.equal(result.totalBruto, 600);
  assert.equal(result.totalDeducciones, 115.35);
  assert.equal(result.totalLiquido, 484.65);
  assert.equal(result.calculoAcademico, true);
  assert.equal(state.payrollDetails[0].regla_version, 'QUINCENA-ACADEMICA:1,2,3');
  assert.equal(state.payrollDeductions.length, 3);
});

test('payroll rejects a partially assigned quincena before creating a planilla', async () => {
  reset();
  state.branches.push(instance({ id_sucursal: 3, activa: true }));
  state.assignments.push(instance({
    id_asignacion: 1,
    id_empleado: 8,
    id_sucursal: 3,
    activa: true,
    fecha_asignacion: '2026-10-20',
    fecha_fin: null,
  }));
  state.employees.push(instance({
    id_empleado: 8,
    nombre: 'Empleado',
    activo: true,
    salario_mensual: '1200.00',
    fecha_ingreso: '2020-01-01',
    id_cargo: 1,
  }));
  await assert.rejects(
    payrollService.generatePayroll({ anio: 2026, mes: 10, quincena: 2 }, { branchId: 3 }),
    error => error.statusCode === 422,
  );
  assert.equal(state.payrolls.length, 0);
});

test('hiring creates the employee, branch assignment and forced-change login atomically', async () => {
  reset();
  state.branches.push(instance({ id_sucursal: 3, activa: true, nombre: 'Centro' }));

  const result = await payrollService.saveEmployee({
    nombre: 'Nueva persona',
    dui: '12345678-9',
    correo: 'nueva@example.test',
    cargo: 'barista',
    salarioMensual: 900,
    fechaIngreso: '2020-01-01',
    branchId: 3,
    accessRole: 'CAJERO',
    temporaryPassword: 'Temporary-password-2026!',
  }, { branchId: 3, employeeId: 99, role: 'rrhh' });

  assert.equal(result.nombre, 'Nueva persona');
  assert.equal(state.employees.length, 1);
  assert.equal(state.assignments.length, 1);
  assert.equal(state.users.length, 1);
  assert.equal(state.users[0].correo, 'nueva@example.test');
  assert.equal(state.users[0].rol, 'CAJERO');
  assert.equal(state.users[0].debe_cambiar_password, true);
});
