const { Op, Transaction } = require('sequelize');
const {
  sequelize,
  Sucursal,
  Empleado,
  CargoEmpleado,
  AsignacionSucursal,
  Usuario,
  Sesion,
  TurnoCaja,
  PeriodoPago,
  ConfiguracionDeduccion,
  Planilla,
  DetallePlanilla,
  DetalleDeduccion,
} = require('../models/index.model');
const { id, text, amount } = require('../utils/validation');
const { httpError } = require('../middlewares/errorHandler');
const authService = require('./auth.service');

function fail(status, message) {
  throw httpError(status, message);
}

function today() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = type => parts.find(item => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function date(value, label) {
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

function employeeView(employee, branchId, branchName) {
  return {
    id: Number(employee.id_empleado),
    nombre: employee.nombre,
    dui: employee.dui,
    correo: employee.correo,
    telefono: employee.telefono,
    salarioMensual: employee.salario_mensual == null ? null : Number(employee.salario_mensual),
    fechaIngreso: employee.fecha_ingreso,
    activo: Boolean(employee.activo),
    cargo: employee.cargo?.nombre_cargo?.toLowerCase() ?? null,
    branchId: Number(branchId),
    branchName: branchName ?? null,
  };
}

function currentAssignmentWhere(employeeId, branchId) {
  const todayDate = today();
  return {
    id_empleado: employeeId,
    id_sucursal: branchId,
    activa: true,
    fecha_asignacion: { [Op.lte]: todayDate },
    [Op.or]: [
      { fecha_fin: null },
      { fecha_fin: { [Op.gte]: todayDate } },
    ],
  };
}

async function loadBranchEmployees(branchId, employeeId) {
  const branch = id(branchId, 'Sucursal');
  const assignments = await AsignacionSucursal.findAll({
    attributes: ['id_empleado'],
    where: {
      id_sucursal: branch,
      activa: true,
      fecha_asignacion: { [Op.lte]: today() },
      [Op.or]: [
        { fecha_fin: null },
        { fecha_fin: { [Op.gte]: today() } },
      ],
    },
  });
  const assignedIds = [...new Set(assignments.map(item => Number(item.id_empleado)))];
  if (employeeId != null) {
    const key = id(employeeId, 'Empleado');
    if (!assignedIds.includes(key)) fail(404, 'Empleado no encontrado.');
    assignedIds.splice(0, assignedIds.length, key);
  }
  if (assignedIds.length === 0) return [];
  const [employees, branchRecord] = await Promise.all([
    Empleado.findAll({
      where: { id_empleado: { [Op.in]: assignedIds } },
      include: [{ model: CargoEmpleado, as: 'cargo' }],
      order: [['nombre', 'ASC']],
    }),
    Sucursal.findByPk(branch),
  ]);
  return employees.map(employee => employeeView(employee, branch, branchRecord?.nombre));
}

async function listEmployees(branchId) {
  return loadBranchEmployees(branchId);
}

async function getEmployee(branchId, employeeId) {
  const [employee] = await loadBranchEmployees(branchId, employeeId);
  if (!employee) fail(404, 'Empleado no encontrado.');
  return employee;
}

async function employeeInBranch(branchId, employeeId, transaction) {
  const assignment = await AsignacionSucursal.findOne({
    where: currentAssignmentWhere(employeeId, branchId),
    transaction,
  });
  if (!assignment) return null;
  return Empleado.findByPk(employeeId, {
    include: [{ model: CargoEmpleado, as: 'cargo' }],
    transaction,
  });
}

function employeeValues(body, existing) {
  const name = text(body.nombre ?? existing?.nombre, 'Nombre', 150);
  const dui = text(body.dui ?? existing?.dui, 'DUI', 20);
  const email = text(body.correo ?? existing?.correo, 'Correo', 100).toLowerCase();
  const jobTitle = text(body.cargo ?? existing?.cargo?.nombre_cargo, 'Cargo', 20).toLowerCase();
  const salary = amount(body.salarioMensual ?? existing?.salario_mensual, 'Salario');
  const hireDate = date(body.fechaIngreso ?? existing?.fecha_ingreso, 'Fecha de ingreso');
  const active = body.activo ?? (existing ? Boolean(existing.activo) : true);
  if (
    !/^\d{8}-\d$/.test(dui)
    || !/^\S+@[^\s@]+\.[^\s@]+$/.test(email)
    || salary <= 0
    || salary > 9999999999.99
    || hireDate > today()
  ) fail(400, 'Revisa DUI, correo, salario y fecha de ingreso.');
  if (!['barista', 'cajero', 'gerente'].includes(jobTitle)) fail(400, 'Cargo no configurado.');
  if (typeof active !== 'boolean') fail(400, 'Estado inválido.');
  return {
    nombre: name,
    dui,
    correo: email,
    id_cargo: null,
    salario_mensual: salary,
    fecha_ingreso: hireDate,
    activo: active,
    jobTitle,
  };
}

async function saveEmployee(body = {}, user, rawEmployeeId) {
  if (rawEmployeeId != null && Object.keys(body).length === 1 && body.activo === false) {
    return deactivateEmployee(rawEmployeeId, user);
  }
  const branchId = id(user.branchId, 'Sucursal');
  const employeeId = rawEmployeeId == null ? null : id(rawEmployeeId, 'Empleado');
  const destinationId = employeeId == null
    ? branchId
    : id(body.branchId ?? branchId, 'Sucursal');
  const existingEmployee = employeeId == null
    ? null
    : await employeeInBranch(branchId, employeeId);
  if (employeeId != null && !existingEmployee) fail(404, 'Empleado no encontrado.');
  const values = employeeValues(body, existingEmployee);
  const savedId = await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const [sourceBranch, destination] = await Promise.all([
        Sucursal.findOne({ where: { id_sucursal: branchId, activa: true }, transaction }),
        Sucursal.findOne({ where: { id_sucursal: destinationId, activa: true }, transaction }),
      ]);
      if (!sourceBranch || !destination) fail(409, 'La sucursal destino no existe o está inactiva.');
      const employee = employeeId == null
        ? null
        : await employeeInBranch(branchId, employeeId, transaction);
      if (employeeId != null && !employee) fail(404, 'Empleado no encontrado.');
      if (employeeId === Number(user.employeeId) && !values.activo) {
        fail(409, 'No puedes desactivar tu propio empleado.');
      }
      if (employee && !values.activo) {
        const openTurn = await TurnoCaja.findOne({
          attributes: ['id_turno'],
          where: { id_empleado: employeeId, fecha_cierre: null },
          transaction,
        });
        if (openTurn) fail(409, 'El empleado tiene un turno abierto.');
      }

      const duiWhere = { dui: values.dui };
      const emailWhere = {
        [Op.and]: [
          sequelize.where(sequelize.fn('LOWER', sequelize.col('correo')), values.correo),
        ],
      };
      if (employeeId != null) {
        duiWhere.id_empleado = { [Op.ne]: employeeId };
        emailWhere.id_empleado = { [Op.ne]: employeeId };
      }
      const [duplicateDui, duplicateEmail] = await Promise.all([
        Empleado.findOne({ attributes: ['id_empleado'], where: duiWhere, transaction }),
        Empleado.findOne({ attributes: ['id_empleado'], where: emailWhere, transaction }),
      ]);
      if (duplicateDui) fail(409, 'Ya existe un empleado con ese DUI.');
      if (duplicateEmail) fail(409, 'Ya existe un empleado con ese correo.');

      let job = await CargoEmpleado.findOne({
        where: { nombre_cargo: values.jobTitle },
        transaction,
      });
      if (!job) {
        job = await CargoEmpleado.create({ nombre_cargo: values.jobTitle }, { transaction });
      }
      values.id_cargo = job.id_cargo;
      delete values.jobTitle;
      if (!employee) {
        const created = await Empleado.create({ ...values, activo: true }, { transaction });
        await AsignacionSucursal.create({
          fecha_asignacion: values.fecha_ingreso,
          id_sucursal: destinationId,
          id_empleado: created.id_empleado,
          activa: true,
        }, { transaction });
        await authService.provisionEmployeeAccount({
          employeeId: created.id_empleado,
          email: values.correo,
          branchId: destinationId,
          role: body.accessRole,
          password: body.temporaryPassword,
        }, user, transaction);
        return Number(created.id_empleado);
      }

      if (destinationId !== branchId) {
        const activeAssignments = await AsignacionSucursal.findAll({
          where: { id_empleado: employeeId, activa: true },
          transaction,
        });
        if (activeAssignments.length !== 1) fail(409, 'El empleado no tiene una asignación activa única.');
        const source = activeAssignments.find(item => Number(item.id_sucursal) === branchId);
        if (!source) fail(404, 'Empleado fuera de la sucursal.');
        const openTurn = await TurnoCaja.findOne({
          attributes: ['id_turno'],
          where: { id_empleado: employeeId, fecha_cierre: null },
          transaction,
        });
        if (openTurn) fail(409, 'El empleado tiene un turno abierto y no puede ser recolocado.');
        const endDate = today() > source.fecha_asignacion
          ? new Date(Date.parse(`${today()}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)
          : source.fecha_asignacion;
        await source.update({ activa: false, fecha_fin: endDate }, { transaction });
        await AsignacionSucursal.create({
          fecha_asignacion: today(),
          fecha_fin: null,
          id_sucursal: destinationId,
          id_empleado: employeeId,
          activa: true,
        }, { transaction });
        const accounts = await Usuario.findAll({
          attributes: ['id_usuario'],
          where: { id_empleado: employeeId, activo: true },
          transaction,
        });
        await Usuario.update({ id_sucursal: destinationId }, {
          where: { id_empleado: employeeId, activo: true },
          transaction,
        });
        if (accounts.length) {
          await Sesion.destroy({
            where: { id_usuario: { [Op.in]: accounts.map(item => Number(item.id_usuario)) } },
            transaction,
          });
        }
      }
      await employee.update(values, { transaction });
      return employeeId;
    },
  );
  return getEmployee(destinationId, savedId);
}

async function deactivateEmployee(rawEmployeeId, user) {
  const branchId = id(user.branchId, 'Sucursal');
  const employeeId = id(rawEmployeeId, 'Empleado');
  if (employeeId === Number(user.employeeId)) fail(409, 'No puedes desactivar tu propio empleado.');
  await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const employee = await employeeInBranch(branchId, employeeId, transaction);
      if (!employee) fail(404, 'Empleado no encontrado.');
      const openTurn = await TurnoCaja.findOne({
        attributes: ['id_turno'],
        where: { id_empleado: employeeId, fecha_cierre: null },
        transaction,
      });
      if (openTurn) fail(409, 'El empleado tiene un turno abierto.');
      await employee.update({ activo: false }, { transaction });
    },
  );
  return getEmployee(branchId, employeeId);
}

function moneyCents(value) {
  return Math.round(Number(value) * 100);
}

function money(value) {
  return Number((value / 100).toFixed(2));
}

function academic(value) {
  return typeof value === 'string' && value.startsWith('QUINCENA-ACADEMICA:');
}

function periodText(period) {
  return `${period.fecha_inicio} al ${period.fecha_fin}`;
}

function isQuincenaPeriod(period) {
  if (!period) return false;
  const start = String(period.fecha_inicio);
  const end = String(period.fecha_fin);
  const startDay = Number(start.slice(-2));
  const lastDay = new Date(Date.UTC(
    Number(start.slice(0, 4)),
    Number(start.slice(5, 7)),
    0,
  )).getUTCDate();
  return (
    (startDay === 1 && end === `${start.slice(0, 7)}-15`)
    || (startDay === 16 && end === `${start.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`)
  );
}

async function listPayrolls(branchId) {
  const branch = id(branchId, 'Sucursal');
  const rows = await Planilla.findAll({
    where: { sucursal_id: branch },
    order: [['id_periodo', 'DESC'], ['id_planilla', 'DESC']],
  });
  if (!rows.length) return [];
  const payrollIds = rows.map(row => Number(row.id_planilla));
  const [details, periods] = await Promise.all([
    DetallePlanilla.findAll({
      attributes: ['id_planilla'],
      where: {
        id_planilla: { [Op.in]: payrollIds },
        regla_version: { [Op.like]: 'QUINCENA-ACADEMICA:%' },
      },
    }),
    PeriodoPago.findAll({
      where: { id_periodo: { [Op.in]: [...new Set(rows.map(row => Number(row.id_periodo)))] } },
    }),
  ]);
  const academicIds = new Set(details.map(row => Number(row.id_planilla)));
  const periodById = new Map(periods.map(row => [Number(row.id_periodo), row]));
  return rows.filter(row => (
    academicIds.has(Number(row.id_planilla))
    && isQuincenaPeriod(periodById.get(Number(row.id_periodo)))
  )).map(row => ({
    id: Number(row.id_planilla),
    periodo: periodText(periodById.get(Number(row.id_periodo))),
    fechaGeneracion: row.fecha_generacion,
    totalLiquido: Number(row.total_neto),
    totalBruto: Number(row.total_bruto),
    totalDeducciones: Number(row.total_deducciones),
    estado: row.estado,
  }));
}

async function loadPayroll(branchId, rawId) {
  const branch = id(branchId, 'Sucursal');
  const payrollId = id(rawId, 'Planilla');
  const payroll = await Planilla.findOne({
    where: { id_planilla: payrollId, sucursal_id: branch },
  });
  if (!payroll) fail(404, 'Planilla no encontrada.');
  const period = await PeriodoPago.findByPk(payroll.id_periodo);
  if (!isQuincenaPeriod(period)) fail(404, 'Planilla no encontrada.');
  const academicDetail = await DetallePlanilla.findOne({
    attributes: ['id_detalle_planilla'],
    where: {
      id_planilla: payrollId,
      regla_version: { [Op.like]: 'QUINCENA-ACADEMICA:%' },
    },
  });
  if (!academicDetail) fail(404, 'Planilla no encontrada.');
  const details = await DetallePlanilla.findAll({
    where: { id_planilla: payrollId },
    order: [['id_detalle_planilla', 'ASC']],
  });
  const detailIds = details.map(row => Number(row.id_detalle_planilla));
  const employeeIds = [...new Set(details.map(row => Number(row.id_empleado)))];
  const [employees, deductions] = await Promise.all([
    Empleado.findAll({
      where: { id_empleado: { [Op.in]: employeeIds } },
      include: [{ model: CargoEmpleado, as: 'cargo' }],
    }),
    DetalleDeduccion.findAll({
      where: { id_detalle_planilla: { [Op.in]: detailIds } },
      order: [['id_deduccion', 'ASC']],
    }),
  ]);
  const employeeById = new Map(employees.map(row => [Number(row.id_empleado), row]));
  const deductionsByDetail = new Map();
  for (const row of deductions) {
    const key = Number(row.id_detalle_planilla);
    const list = deductionsByDetail.get(key) ?? [];
    list.push(row);
    deductionsByDetail.set(key, list);
  }
  const payrollEmployees = details.map(row => {
    const employee = employeeById.get(Number(row.id_empleado));
    return {
      id: Number(row.id_empleado),
      nombre: row.nombre_snapshot ?? employee?.nombre ?? null,
      cargo: employee?.cargo?.nombre_cargo?.toLowerCase() ?? null,
      regla_version: row.regla_version,
      salarioQuincenal: Number(row.salario_bruto),
      isss: Number(row.isss ?? 0),
      afp: Number(row.afp ?? 0),
      renta: Number(row.renta ?? 0),
      totalDeducciones: Number(row.total_deducciones),
      liquidoPagar: Number(row.salario_neto),
      deducciones: (deductionsByDetail.get(Number(row.id_detalle_planilla)) ?? []).map(item => ({
        concepto: item.concepto,
        baseCalculo: Number(item.base_calculo),
        porcentaje: Number(item.porcentaje),
        monto: Number(item.monto_deduccion),
      })),
    };
  });
  return {
    id: Number(payroll.id_planilla),
    periodo: periodText(period),
    fechaGeneracion: payroll.fecha_generacion,
    totalLiquido: Number(payroll.total_neto),
    totalBruto: Number(payroll.total_bruto),
    totalDeducciones: Number(payroll.total_deducciones),
    estado: payroll.estado,
    empleados: payrollEmployees,
    calculoAcademico: payrollEmployees.some(row => academic(row.regla_version)),
  };
}

async function getPayroll(branchId, payrollId) {
  return loadPayroll(branchId, payrollId);
}

async function getPayslip(branchId, payrollId, employeeId) {
  const payroll = await loadPayroll(branchId, payrollId);
  const key = id(employeeId, 'Empleado');
  const slip = payroll.empleados.find(row => row.id === key);
  if (!slip) fail(404, 'Boleta no encontrada.');
  return slip;
}

function deductionAmount(baseCents, percentage) {
  const basisPoints = BigInt(Math.round(Number(percentage) * 100));
  return Number((BigInt(baseCents) * basisPoints + 5000n) / 10000n);
}

function deductionType(name) {
  const upper = String(name).toUpperCase();
  if (upper.startsWith('RENTA')) return 'RENTA';
  if (upper.startsWith('ISSS')) return 'ISSS';
  if (upper.startsWith('AFP')) return 'AFP';
  return 'OTRA';
}

async function generatePayroll(body = {}, user) {
  const year = Number(body.anio);
  const month = Number(body.mes);
  const half = Number(body.quincena);
  if (
    !Number.isInteger(year) || year < 2020 || year > 2100
    || !Number.isInteger(month) || month < 1 || month > 12
    || ![1, 2].includes(half)
  ) fail(400, 'Quincena inválida.');
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  const start = `${prefix}-${half === 1 ? '01' : '16'}`;
  const monthEnd = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${prefix}-${String(half === 1 ? 15 : monthEnd).padStart(2, '0')}`;
  if (start > today()) fail(422, 'La quincena seleccionada todavía no ha comenzado.');
  const branchId = id(user.branchId, 'Sucursal');
  const payrollId = await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const branch = await Sucursal.findOne({
        where: { id_sucursal: branchId, activa: true },
        transaction,
      });
      if (!branch) fail(422, 'La sucursal seleccionada no está activa. Verifica la sucursal e inténtalo de nuevo.');

      let period = await PeriodoPago.findOne({
        where: { fecha_inicio: start, fecha_fin: end },
        transaction,
      });
      if (!period) {
        const overlapping = await PeriodoPago.findOne({
          where: {
            estado: { [Op.ne]: 'CANCELADO' },
            fecha_inicio: { [Op.lte]: end },
            fecha_fin: { [Op.gte]: start },
          },
          transaction,
        });
        if (overlapping) fail(409, 'El período se traslapa con otro período de pago.');
        period = await PeriodoPago.create({
          fecha_inicio: start,
          fecha_fin: end,
          fecha_pago: end,
          estado: 'PENDIENTE',
        }, { transaction });
      }
      if (period.estado !== 'PENDIENTE') {
        fail(409, 'Este período ya está cerrado. Consulta las planillas registradas en Historial.');
      }
      const existing = await Planilla.findOne({
        attributes: ['id_planilla'],
        where: {
          id_periodo: period.id_periodo,
          estado: { [Op.ne]: 'ANULADA' },
          [Op.or]: [{ sucursal_id: null }, { sucursal_id: branchId }],
        },
        transaction,
      });
      if (existing) fail(409, 'Este período ya tiene una planilla. Puedes consultarla en Historial.');

      const assignments = await AsignacionSucursal.findAll({
        where: {
          id_sucursal: branchId,
          activa: true,
          fecha_asignacion: { [Op.lte]: end },
          [Op.or]: [{ fecha_fin: null }, { fecha_fin: { [Op.gte]: start } }],
        },
        transaction,
      });
      const assignmentByEmployee = new Map(assignments.map(row => [Number(row.id_empleado), row]));
      const employeeIds = [...assignmentByEmployee.keys()];
      const employees = employeeIds.length
        ? await Empleado.findAll({
          where: {
            id_empleado: { [Op.in]: employeeIds },
            activo: true,
            salario_mensual: { [Op.ne]: null },
          },
          transaction,
        })
        : [];
      const eligible = employees.filter(employee => (
        employee.fecha_ingreso == null || employee.fecha_ingreso <= end
      ));
      const partial = eligible.some(employee => {
        const assignment = assignmentByEmployee.get(Number(employee.id_empleado));
        return (
          employee.fecha_ingreso == null
          || employee.fecha_ingreso > start
          || assignment.fecha_asignacion > start
          || (assignment.fecha_fin != null && assignment.fecha_fin < end)
        );
      });
      if (partial) fail(422, 'Hay empleados con quincena parcial; requiere cálculo específico.');
      if (!eligible.length) fail(422, 'No hay empleados activos con salario.');

      const deductions = await ConfiguracionDeduccion.findAll({
        where: {
          activo: true,
          fecha_inicio: { [Op.lte]: start },
          [Op.or]: [{ fecha_fin: null }, { fecha_fin: { [Op.gte]: end } }],
        },
        order: [['id_configuracion', 'ASC']],
        transaction,
      });
      const configs = deductions.map(model => ({ model, type: deductionType(model.nombre) }));
      if (!['ISSS', 'AFP', 'RENTA'].every(type => configs.some(row => row.type === type))) {
        fail(422, 'Configura deducciones quincenales vigentes de ISSS, AFP y renta.');
      }
      if (['ISSS', 'AFP', 'RENTA'].some(type => configs.filter(row => row.type === type).length > 1)) {
        fail(422, 'Hay configuraciones de deducción duplicadas.');
      }
      const rule = `QUINCENA-ACADEMICA:${configs
        .map(row => Number(row.model.id_configuracion))
        .sort((left, right) => left - right)
        .join(',')}`.slice(0, 60);
      const results = eligible.map(employee => {
        const gross = Math.round(Number(employee.salario_mensual) * 50);
        const applied = configs.filter(row => row.type !== 'RENTA').map(config => {
          const cap = moneyCents(config.model.limite_base);
          const base = cap > 0 ? Math.min(gross, cap) : gross;
          return { config, base, value: deductionAmount(base, config.model.porcentaje) };
        });
        const isss = applied.find(row => row.config.type === 'ISSS')?.value ?? 0;
        const afp = applied.find(row => row.config.type === 'AFP')?.value ?? 0;
        const taxable = gross - isss - afp;
        const incomeTax = configs.find(row => row.type === 'RENTA');
        if (taxable > 0) {
          const cap = moneyCents(incomeTax.model.limite_base);
          const base = cap > 0 ? Math.min(taxable, cap) : taxable;
          applied.push({ config: incomeTax, base, value: deductionAmount(base, incomeTax.model.porcentaje) });
        }
        const totalDeductions = applied.reduce((sum, row) => sum + row.value, 0);
        if (gross < totalDeductions) fail(422, 'Las deducciones superan el salario de un empleado.');
        return {
          employee,
          gross,
          isss,
          afp,
          taxable,
          renta: applied.find(row => row.config.type === 'RENTA')?.value ?? 0,
          applied,
          totalDeductions,
          net: gross - totalDeductions,
        };
      });
      const totals = results.reduce((sum, row) => ({
        gross: sum.gross + row.gross,
        deductions: sum.deductions + row.totalDeductions,
        net: sum.net + row.net,
      }), { gross: 0, deductions: 0, net: 0 });
      if (Object.values(totals).some(value => value > 999999999999)) {
        fail(422, 'Los totales de planilla exceden el límite permitido.');
      }
      const payroll = await Planilla.create({
        fecha_generacion: today(),
        total_bruto: money(totals.gross),
        total_deducciones: money(totals.deductions),
        total_neto: money(totals.net),
        estado: 'GENERADA',
        id_periodo: period.id_periodo,
        sucursal_id: branchId,
      }, { transaction });
      for (const result of results) {
        const detail = await DetallePlanilla.create({
          salario_bruto: money(result.gross),
          salario_neto: money(result.net),
          total_deducciones: money(result.totalDeductions),
          isss: money(result.isss),
          afp: money(result.afp),
          renta: money(result.renta),
          base_gravada: money(result.taxable),
          nombre_snapshot: result.employee.nombre,
          regla_version: rule,
          id_planilla: payroll.id_planilla,
          id_empleado: result.employee.id_empleado,
        }, { transaction });
        await DetalleDeduccion.bulkCreate(result.applied.map(row => ({
          concepto: row.config.model.nombre,
          base_calculo: money(row.base),
          porcentaje: row.config.model.porcentaje,
          monto_deduccion: money(row.value),
          id_configuracion: row.config.model.id_configuracion,
          id_detalle_planilla: detail.id_detalle_planilla,
        })), { transaction, returning: false });
      }
      return Number(payroll.id_planilla);
    },
  );
  return loadPayroll(branchId, payrollId);
}

async function payPayroll(branchId, rawPayrollId) {
  const branch = id(branchId, 'Sucursal');
  const payrollId = id(rawPayrollId, 'Planilla');
  await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const payroll = await Planilla.findOne({ where: { id_planilla: payrollId }, transaction });
      if (!payroll) fail(404, 'Planilla no encontrada.');
      if (Number(payroll.sucursal_id) !== branch) fail(404, 'La planilla no pertenece a la sucursal consultada.');
      const [updated] = await Planilla.update(
        { total_neto: payroll.total_neto },
        { where: { id_planilla: payrollId, sucursal_id: branch, estado: 'GENERADA' }, transaction },
      );
      if (updated !== 1) fail(409, 'Solo se pueden pagar planillas generadas.');
      await payroll.update({ estado: 'PAGADA' }, { transaction });
      const outstanding = await Planilla.findOne({
        attributes: ['id_planilla'],
        where: {
          id_periodo: payroll.id_periodo,
          estado: { [Op.notIn]: ['PAGADA', 'ANULADA'] },
        },
        transaction,
      });
      if (!outstanding) {
        await PeriodoPago.update({ estado: 'PAGADO' }, {
          where: { id_periodo: payroll.id_periodo },
          transaction,
        });
      }
    },
  );
  return loadPayroll(branch, payrollId);
}

async function cancelPayroll(branchId, rawPayrollId) {
  const branch = id(branchId, 'Sucursal');
  const payrollId = id(rawPayrollId, 'Planilla');
  await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const payroll = await Planilla.findOne({
        where: { id_planilla: payrollId, sucursal_id: branch },
        transaction,
      });
      if (!payroll) fail(404, 'Planilla no encontrada.');
      const [updated] = await Planilla.update(
        { estado: 'ANULADA' },
        { where: { id_planilla: payrollId, estado: { [Op.in]: ['BORRADOR', 'GENERADA'] } }, transaction },
      );
      if (updated !== 1) fail(409, 'Solo se pueden anular planillas en BORRADOR o GENERADA.');
    },
  );
  return { id: payrollId, estado: 'ANULADA' };
}

module.exports = {
  listEmployees,
  getEmployee,
  saveEmployee,
  deactivateEmployee,
  listPayrolls,
  getPayroll,
  getPayslip,
  generatePayroll,
  payPayroll,
  cancelPayroll,
};
