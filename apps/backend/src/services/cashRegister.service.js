const { Op, Transaction } = require('sequelize');
const {
  sequelize,
  Caja,
  TurnoCaja,
  PagoCaja,
  MovimientoEfectivo,
  FacturaPedido,
  Empleado,
} = require('../models/index.model');
const { id, amount, text } = require('../utils/validation');
const { parsePagination } = require('../utils/pagination');
const { httpError } = require('../middlewares/errorHandler');

function fail(status, message) {
  throw httpError(status, message);
}

function roleScope(user) {
  return {
    branchId: id(user.branchId, 'Sucursal'),
    employeeId: id(user.employeeId, 'Empleado'),
    canViewAll: ['admin', 'gerente'].includes(String(user.role).toLowerCase()),
  };
}

function cents(value) {
  return Math.round(Number(value) * 100);
}

function money(value) {
  return Number((Number(value) / 100).toFixed(2));
}

function parseClosure(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  return JSON.parse(value) || {};
}

function aggregatePayments(payments) {
  const totals = { efectivo: 0, tarjeta: 0, digital: 0 };
  for (const payment of payments) {
    const key = String(payment.metodo_pago).toLowerCase();
    if (Object.hasOwn(totals, key)) {
      totals[key] += cents(payment.monto_total);
    }
  }
  return totals;
}

function aggregateMovements(movements) {
  return movements.reduce((total, movement) => (
    total + cents(movement.monto) * (movement.tipo === 'ingreso' ? 1 : -1)
  ), 0);
}

async function availableCashCents(turn, transaction) {
  const [payments, movements] = await Promise.all([
    PagoCaja.findAll({
      attributes: ['metodo_pago', 'monto_total'],
      where: { id_turno: turn.id_turno, metodo_pago: 'EFECTIVO' },
      transaction,
    }),
    MovimientoEfectivo.findAll({
      attributes: ['tipo', 'monto'],
      where: { id_turno: turn.id_turno },
      transaction,
    }),
  ]);
  return cents(turn.monto_inicial) + aggregatePayments(payments).efectivo
    + aggregateMovements(movements);
}

function normalizeTurn(turn, employeeName, payments, movements) {
  const totals = aggregatePayments(payments);
  const initial = cents(turn.monto_inicial);
  const netMovements = aggregateMovements(movements);
  const closed = Boolean(turn.fecha_cierre);
  const cashExpected = closed && turn.monto_esperado != null
    ? cents(turn.monto_esperado)
    : initial + totals.efectivo + netMovements;
  const result = {
    id: Number(turn.id_turno),
    cajeroId: Number(turn.id_empleado),
    cajeroNombre: employeeName,
    cajaId: Number(turn.id_caja),
    fechaApertura: turn.fecha_inicio,
    fechaCierre: turn.fecha_cierre,
    montoInicial: money(initial),
    estado: closed ? 'cerrada' : 'abierta',
    efectivoEsperado: money(cashExpected),
    tarjetaEsperada: money(totals.tarjeta),
    digitalEsperado: money(totals.digital),
  };

  if (closed) {
    const closure = parseClosure(turn.cierre_json);
    const countedCash = cents(turn.monto_cierre);
    const countedCard = closure.tarjetaContada == null ? null : cents(closure.tarjetaContada);
    const countedDigital = closure.digitalContado == null ? null : cents(closure.digitalContado);
    const cashDifference = countedCash - cashExpected;
    const cardDifference = countedCard == null ? null : countedCard - totals.tarjeta;
    const digitalDifference = countedDigital == null ? null : countedDigital - totals.digital;
    Object.assign(result, {
      efectivoContado: money(countedCash),
      tarjetaContada: countedCard == null ? null : money(countedCard),
      digitalContado: countedDigital == null ? null : money(countedDigital),
      observacion: closure.observacion ?? '',
      diferenciaEfectivo: money(cashDifference),
    });
    if (cardDifference != null) result.diferenciaTarjeta = money(cardDifference);
    if (digitalDifference != null) result.diferenciaDigital = money(digitalDifference);
    result.diferenciaTotal = cardDifference == null || digitalDifference == null
      ? null
      : money(cashDifference + cardDifference + digitalDifference);
  }
  return result;
}

async function hydrateTurns(turns, transaction) {
  if (turns.length === 0) return [];
  const turnIds = turns.map(turn => Number(turn.id_turno));
  const employeeIds = [...new Set(turns.map(turn => Number(turn.id_empleado)))];
  const [employees, payments, movements] = await Promise.all([
    Empleado.findAll({
      attributes: ['id_empleado', 'nombre'],
      where: { id_empleado: { [Op.in]: employeeIds } },
      transaction,
    }),
    PagoCaja.findAll({
      attributes: ['id_turno', 'metodo_pago', 'monto_total'],
      where: { id_turno: { [Op.in]: turnIds } },
      transaction,
    }),
    MovimientoEfectivo.findAll({
      attributes: ['id_turno', 'tipo', 'monto'],
      where: { id_turno: { [Op.in]: turnIds } },
      transaction,
    }),
  ]);
  const employeeNames = new Map(employees.map(employee => [
    Number(employee.id_empleado),
    employee.nombre,
  ]));
  const paymentsByTurn = new Map();
  for (const payment of payments) {
    const key = Number(payment.id_turno);
    const rows = paymentsByTurn.get(key) ?? [];
    rows.push(payment);
    paymentsByTurn.set(key, rows);
  }
  const movementsByTurn = new Map();
  for (const movement of movements) {
    const key = Number(movement.id_turno);
    const rows = movementsByTurn.get(key) ?? [];
    rows.push(movement);
    movementsByTurn.set(key, rows);
  }
  return turns.map(turn => normalizeTurn(
    turn,
    employeeNames.get(Number(turn.id_empleado)) ?? null,
    paymentsByTurn.get(Number(turn.id_turno)) ?? [],
    movementsByTurn.get(Number(turn.id_turno)) ?? [],
  ));
}

async function branchCashIds(branchId, transaction) {
  const boxes = await Caja.findAll({
    attributes: ['id_caja'],
    where: { id_sucursal: branchId },
    transaction,
  });
  return boxes.map(box => Number(box.id_caja));
}

async function findTurnForUser(user, { closed, transaction } = {}) {
  const scope = roleScope(user);
  const boxIds = await branchCashIds(scope.branchId, transaction);
  if (boxIds.length === 0) return null;
  const where = {
    id_caja: { [Op.in]: boxIds },
    id_empleado: scope.employeeId,
    fecha_cierre: closed === true ? { [Op.ne]: null } : null,
  };
  const turns = await TurnoCaja.findAll({
    where,
    order: closed === true
      ? [['fecha_cierre', 'DESC'], ['id_turno', 'DESC']]
      : [['id_turno', 'DESC']],
    limit: 1,
    transaction,
  });
  return turns[0] ?? null;
}

async function getState(user) {
  const current = await findTurnForUser(user, { closed: false });
  const last = await findTurnForUser(user, { closed: true });

  const [caja] = current ? await hydrateTurns([current]) : [null];
  const [ultimoCierre] = last ? await hydrateTurns([last]) : [null];

  // Obtener los datos del usuario y la sucursal seleccionada.
  const scope = roleScope(user);
  const role = String(user.role).toLowerCase();
  const isAdmin = role === 'admin';

  // Buscar las cajas habilitadas de la sucursal actual.
  const boxes = await Caja.findAll({
    attributes: ['id_caja', 'numero_caja'],
    where: {
      id_sucursal: scope.branchId,
      abierta: true,
    },
  });

  const boxNumbers = new Map(
    boxes.map(box => [
      Number(box.id_caja),
      Number(box.numero_caja),
    ])
  );

  // Buscar los turnos que siguen abiertos.
  const where = {
    id_caja: {
      [Op.in]: [...boxNumbers.keys()],
    },
    fecha_cierre: null,
  };

  // Solo el administrador puede vender en turnos ajenos.
  if (!isAdmin) {
    where.id_empleado = scope.employeeId;
  }

  const turns =
    boxes.length &&
    ['admin', 'gerente', 'cajero'].includes(role)
      ? await TurnoCaja.findAll({
          where,
          order: [['id_turno', 'ASC']],
        })
      : [];

  // Turnos disponibles para realizar ventas.
  const turnosVenta = (await hydrateTurns(turns)).map(turn => ({
    ...turn,
    numeroCaja: boxNumbers.get(turn.cajaId),
    propio: turn.cajeroId === scope.employeeId,
  }));

  return {
    abierta: Boolean(caja),
    caja,
    ultimoCierre,
    turnosVenta,
  };
}

async function getCurrent(user) {
  const turn = await findTurnForUser(user, { closed: false });
  if (!turn) return null;
  return (await hydrateTurns([turn]))[0];
}

async function currentCash(user) {
  const turn = await getCurrent(user);
  if (!turn) fail(409, 'No hay turno abierto.');
  return turn;
}

async function listAvailable(user) {
  const { branchId } = roleScope(user);
  const boxes = await Caja.findAll({
    attributes: ['id_caja', 'numero_caja'],
    where: { id_sucursal: branchId, abierta: true },
    order: [['numero_caja', 'ASC']],
  });
  if (boxes.length === 0) return [];
  const openTurns = await TurnoCaja.findAll({
    attributes: ['id_caja'],
    where: {
      id_caja: { [Op.in]: boxes.map(box => Number(box.id_caja)) },
      fecha_cierre: null,
    },
  });
  const opened = new Set(openTurns.map(turn => Number(turn.id_caja)));
  return boxes
    .filter(box => !opened.has(Number(box.id_caja)))
    .map(box => ({ id: Number(box.id_caja), numero: Number(box.numero_caja) }));
}

async function openTurn(body = {}, user) {
  const scope = roleScope(user);
  if (body.cajeroId != null && id(body.cajeroId, 'Cajero') !== scope.employeeId) {
    fail(403, 'Solo puedes abrir un turno con tu propio usuario.');
  }
  const initialAmount = amount(body.montoInicial, 'Fondo inicial');
  let boxId = body.cajaId == null ? null : id(body.cajaId, 'Caja');
  if (boxId == null) {
    const available = await listAvailable(user);
    if (available.length !== 1) {
      fail(409, 'Se requiere seleccionar una caja física disponible (cajaId).');
    }
    boxId = available[0].id;
  }

  await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const box = await Caja.findOne({
        where: { id_caja: boxId, id_sucursal: scope.branchId },
        transaction,
      });
      if (!box) fail(404, 'Caja no encontrada en tu sucursal.');
      if (!box.abierta) fail(409, 'Esta caja está deshabilitada. Selecciona otra caja disponible.');

      const existing = await TurnoCaja.findOne({
        where: {
          [Op.or]: [
            { id_caja: boxId },
            { id_empleado: scope.employeeId },
          ],
          fecha_cierre: null,
        },
        transaction,
      });
      if (existing) {
        const sameBox = Number(existing.id_caja) === boxId;
        fail(409, sameBox ? 'Esta caja ya tiene un turno abierto.' : 'Ya tienes un turno abierto.');
      }

      await TurnoCaja.create({
        id_empleado: scope.employeeId,
        id_caja: boxId,
        monto_inicial: initialAmount,
      }, { transaction });
    },
  );
  return getState(user);
}

async function getTurnScope(turnId, user, { transaction } = {}) {
  const scope = roleScope(user);
  const turn = await TurnoCaja.findByPk(turnId, { transaction });
  if (!turn) return null;
  if (!scope.canViewAll && Number(turn.id_empleado) !== scope.employeeId) return null;
  const box = await Caja.findByPk(turn.id_caja, { transaction });
  if (!box || Number(box.id_sucursal) !== scope.branchId) return null;
  return turn;
}

async function listTurns(user, query = {}, { closed } = {}) {
  const scope = roleScope(user);
  const pagination = parsePagination(query);
  const boxIds = await branchCashIds(scope.branchId);
  if (boxIds.length === 0) return { data: [], total: 0, pagination };
  const where = { id_caja: { [Op.in]: boxIds } };
  if (!scope.canViewAll) where.id_empleado = scope.employeeId;
  if (closed != null) where.fecha_cierre = closed ? { [Op.ne]: null } : null;
  const result = await TurnoCaja.findAndCountAll({
    where,
    order: [['id_turno', 'DESC']],
    limit: pagination.limit,
    offset: pagination.offset,
  });
  return {
    data: await hydrateTurns(result.rows),
    total: Number(result.count),
    pagination,
  };
}

async function getTurn(turnId, user) {
  const turn = await getTurnScope(id(turnId, 'Turno'), user);
  if (!turn) fail(404, 'Turno no encontrado.');
  return (await hydrateTurns([turn]))[0];
}

async function listMovements(user, query = {}) {
  const scope = roleScope(user);
  const pagination = parsePagination(query);
  const boxIds = await branchCashIds(scope.branchId);
  const turnWhere = { id_caja: { [Op.in]: boxIds } };
  if (!scope.canViewAll) turnWhere.id_empleado = scope.employeeId;
  const turns = boxIds.length === 0
    ? []
    : await TurnoCaja.findAll({ attributes: ['id_turno'], where: turnWhere });
  const turnIds = turns.map(turn => Number(turn.id_turno));
  if (turnIds.length === 0) return { data: [], total: 0, pagination };

  const result = await MovimientoEfectivo.findAndCountAll({
    attributes: ['id_movimiento', 'id_turno', 'id_empleado', 'fecha', 'tipo', 'monto', 'concepto'],
    where: { id_turno: { [Op.in]: turnIds } },
    order: [['id_movimiento', 'DESC']],
    limit: pagination.limit,
    offset: pagination.offset,
  });
  const employeeIds = [...new Set(result.rows.map(row => Number(row.id_empleado)))];
  const employees = await Empleado.findAll({
    attributes: ['id_empleado', 'nombre'],
    where: { id_empleado: { [Op.in]: employeeIds } },
  });
  const names = new Map(employees.map(employee => [Number(employee.id_empleado), employee.nombre]));
  return {
    data: result.rows.map(row => ({
      id: Number(row.id_movimiento),
      turnoId: Number(row.id_turno),
      cajeroId: Number(row.id_empleado),
      cajeroNombre: names.get(Number(row.id_empleado)) ?? null,
      fecha: row.fecha,
      tipo: row.tipo,
      monto: Number(row.monto),
      concepto: row.concepto,
    })),
    total: Number(result.count),
    pagination,
  };
}

async function listActivity(turnId, user, query = {}) {
  const key = id(turnId, 'Turno');
  const pagination = parsePagination(query);
  const turn = await getTurnScope(key, user);
  if (!turn) fail(404, 'Turno no encontrado.');

  const fetchLimit = pagination.offset + pagination.limit;
  const [paymentResult, movementResult] = await Promise.all([
    PagoCaja.findAndCountAll({
      where: { id_turno: key },
      order: [['fecha_pago', 'DESC'], ['id_pago', 'DESC']],
      limit: fetchLimit,
      offset: 0,
    }),
    MovimientoEfectivo.findAndCountAll({
      where: { id_turno: key },
      order: [['fecha', 'DESC'], ['id_movimiento', 'DESC']],
      limit: fetchLimit,
      offset: 0,
    }),
  ]);
  const payments = paymentResult.rows;
  const movements = movementResult.rows;
  const invoiceIds = [...new Set(payments.map(payment => Number(payment.id_factura_pedido)))];
  const invoices = invoiceIds.length === 0
    ? []
    : await FacturaPedido.findAll({
      attributes: ['id_factura_pedido', 'correlativo'],
      where: { id_factura_pedido: { [Op.in]: invoiceIds } },
    });
  const correlations = new Map(invoices.map(invoice => [
    Number(invoice.id_factura_pedido),
    invoice.correlativo,
  ]));
  const activity = [
    ...payments.map(payment => ({
      id: Number(payment.id_pago),
      tipo: 'cobro',
      referencia: correlations.get(Number(payment.id_factura_pedido)) ?? null,
      fecha: payment.fecha_pago,
      metodo: payment.metodo_pago,
      importe: Number(payment.monto_total),
      recibido: payment.monto_recibido == null ? null : Number(payment.monto_recibido),
      cambio: payment.cambio == null ? null : Number(payment.cambio),
      concepto: null,
    })),
    ...movements.map(movement => ({
      id: Number(movement.id_movimiento),
      tipo: movement.tipo,
      referencia: `MOV-${String(movement.id_movimiento).padStart(5, '0')}`,
      fecha: movement.fecha,
      metodo: 'EFECTIVO',
      importe: Number(movement.monto) * (movement.tipo === 'retiro' ? -1 : 1),
      recibido: null,
      cambio: null,
      concepto: movement.concepto,
    })),
  ].sort((left, right) => (
    new Date(right.fecha).getTime() - new Date(left.fecha).getTime()
    || left.tipo.localeCompare(right.tipo)
    || right.id - left.id
  ));

  return {
    data: activity.slice(pagination.offset, pagination.offset + pagination.limit),
    total: Number(paymentResult.count) + Number(movementResult.count),
    pagination,
  };
}

async function closeTurn(body = {}, user) {
  const scope = roleScope(user);
  const turnId = id(body.turnoId, 'Turno');
  const counted = {
    cash: amount(body.efectivoContado, 'Efectivo contado'),
    card: amount(body.tarjetaContada, 'Tarjeta contada'),
    digital: amount(body.digitalContado, 'Digital contado'),
  };
  const observation = String(body.observacion ?? '').trim();
  if (observation.length > 500) fail(400, 'Observación demasiado larga.');

  return sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const turn = await TurnoCaja.findByPk(turnId, { transaction });
      if (
        !turn
        || Number(turn.id_empleado) !== scope.employeeId
        || !(await Caja.findOne({
          where: { id_caja: turn.id_caja, id_sucursal: scope.branchId },
          transaction,
        }))
      ) {
        fail(409, 'El turno ya no está abierto o no te pertenece.');
      }

      const [locked] = await TurnoCaja.update({
        fecha_cierre: new Date(),
        monto_esperado: 0,
        monto_cierre: 0,
        cierre_json: {},
      }, {
        where: { id_turno: turnId, id_empleado: scope.employeeId, fecha_cierre: null },
        transaction,
      });
      if (locked !== 1) fail(409, 'El turno ya no está abierto o no te pertenece.');

      const [turnPayments, turnMovements] = await Promise.all([
        PagoCaja.findAll({
          attributes: ['metodo_pago', 'monto_total'],
          where: { id_turno: turnId },
          transaction,
        }),
        MovimientoEfectivo.findAll({
          attributes: ['tipo', 'monto'],
          where: { id_turno: turnId },
          transaction,
        }),
      ]);
      const totals = aggregatePayments(turnPayments);
      const expectedCash = cents(turn.monto_inicial) + totals.efectivo + aggregateMovements(turnMovements);
      const hasDifference = (
        cents(counted.cash) !== expectedCash
        || cents(counted.card) !== totals.tarjeta
        || cents(counted.digital) !== totals.digital
      );
      if (hasDifference && !observation) fail(400, 'Explica las diferencias del cierre.');

      const closedAt = new Date();
      const closure = {
        tarjetaContada: counted.card,
        digitalContado: counted.digital,
        observacion: observation,
      };
      await TurnoCaja.update({
        fecha_cierre: closedAt,
        monto_esperado: money(expectedCash),
        monto_cierre: counted.cash,
        cierre_json: closure,
      }, {
        where: { id_turno: turnId, id_empleado: scope.employeeId },
        transaction,
      });

      const closedTurn = await TurnoCaja.findByPk(turnId, { transaction });
      return (await hydrateTurns([closedTurn], transaction))[0];
    },
  );
}

async function registerMovement(body = {}, user) {
  const scope = roleScope(user);
  const turnId = id(body.turnoId, 'Turno');
  const type = body.tipo;
  const value = amount(body.monto, 'Importe');
  const concept = text(body.concepto, 'Concepto', 500);
  if (!['ingreso', 'retiro'].includes(type) || value <= 0) {
    fail(400, 'Tipo o importe inválido.');
  }

  return sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const turn = await TurnoCaja.findByPk(turnId, { transaction });
      if (
        !turn
        || Number(turn.id_empleado) !== scope.employeeId
        || !(await Caja.findOne({
          where: { id_caja: turn.id_caja, id_sucursal: scope.branchId },
          transaction,
        }))
      ) {
        fail(409, 'No hay turno propio vigente.');
      }
      const [locked] = await TurnoCaja.update({
        monto_inicial: turn.monto_inicial,
      }, {
        where: { id_turno: turnId, id_empleado: scope.employeeId, fecha_cierre: null },
        transaction,
      });
      if (locked !== 1) fail(409, 'No hay turno propio vigente.');

      if (type === 'retiro' && cents(value) > await availableCashCents(turn, transaction)) {
        fail(422, 'El retiro excede el efectivo disponible.');
      }

      const movement = await MovimientoEfectivo.create({
        id_turno: turnId,
        id_empleado: scope.employeeId,
        tipo: type,
        monto: value,
        concepto: concept,
      }, { transaction });
      const employee = await Empleado.findByPk(scope.employeeId, { transaction });
      return {
        id: Number(movement.id_movimiento),
        turnoId: turnId,
        cajeroId: scope.employeeId,
        cajeroNombre: employee?.nombre ?? null,
        fecha: movement.fecha,
        tipo: movement.tipo,
        monto: Number(movement.monto),
        concepto: movement.concepto,
      };
    },
  );
}

module.exports = {
  availableCashCents,
  getState,
  currentCash,
  listAvailable,
  openTurn,
  closeTurn,
  listTurns,
  getTurn,
  listMovements,
  listActivity,
  registerMovement,
};
