const cashRegisterService = require('../services/cashRegister.service');
const { success, paged } = require('../utils/httpResponse');

const estadoCaja = async (req, res) =>
  success(res, await cashRegisterService.getState(req.user));

const cajaActual = async (req, res) =>
  success(res, await cashRegisterService.currentCash(req.user));

const abrirCaja = async (req, res) =>
  success(res, await cashRegisterService.openTurn(req.body, req.user), 201);

const cerrarCaja = async (req, res) =>
  success(res, await cashRegisterService.closeTurn(req.body, req.user));

async function responderPaginado(res, result) {
  return paged(res, result.data, result.pagination, result.total);
}

const listarCajas = async (req, res) =>
  responderPaginado(res, await cashRegisterService.listTurns(req.user, req.query));

const obtenerCaja = async (req, res) =>
  success(res, await cashRegisterService.getTurn(req.params.id, req.user));

const listarDisponibles = async (req, res) =>
  success(res, await cashRegisterService.listAvailable(req.user));

const listarActivas = async (req, res) =>
  responderPaginado(
    res,
    await cashRegisterService.listTurns(req.user, req.query, { closed: false }),
  );

const listarCierres = async (req, res) =>
  responderPaginado(
    res,
    await cashRegisterService.listTurns(req.user, req.query, { closed: true }),
  );

const listarMovimientos = async (req, res) =>
  responderPaginado(
    res,
    await cashRegisterService.listMovements(req.user, req.query),
  );

const listarActividad = async (req, res) =>
  responderPaginado(
    res,
    await cashRegisterService.listActivity(req.params.id, req.user, req.query),
  );

const registrarMovimiento = async (req, res) =>
  success(res, await cashRegisterService.registerMovement(req.body, req.user), 201);

module.exports = {
  listarActivas,
  listarCierres,
  listarMovimientos,
  listarActividad,
  registrarMovimiento,
  estadoCaja,
  cajaActual,
  abrirCaja,
  cerrarCaja,
  listarCajas,
  obtenerCaja,
  listarDisponibles,
};
