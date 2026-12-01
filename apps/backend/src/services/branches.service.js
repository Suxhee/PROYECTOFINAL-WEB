const { Sucursal } = require('../models/index.model');
const { httpError } = require('../middlewares/errorHandler');
const { id } = require('../utils/validation');

function isBranchAdministrator(user) {
  return ['admin', 'rrhh'].includes(user.role);
}

function normalizeBranch(branch) {
  return {
    id: Number(branch.id_sucursal),
    name: branch.nombre,
    address: branch.direccion,
    department: branch.departamento,
    active: Boolean(branch.activa),
  };
}

async function list(user) {
  const where = { activa: true };
  if (!isBranchAdministrator(user)) where.id_sucursal = user.assignedBranchId;

  const branches = await Sucursal.findAll({
    attributes: ['id_sucursal', 'nombre', 'direccion', 'departamento', 'activa'],
    where,
    order: [['nombre', 'ASC']],
    raw: true,
  });
  return branches.map(normalizeBranch);
}

async function get(user, rawId) {
  const branchId = id(rawId, 'Sucursal');
  if (!isBranchAdministrator(user) && Number(user.assignedBranchId) !== branchId) {
    throw httpError(404, 'Sucursal no encontrada.');
  }
  const where = { id_sucursal: branchId, activa: true };

  const branch = await Sucursal.findOne({
    attributes: ['id_sucursal', 'nombre', 'direccion', 'departamento', 'activa'],
    where,
    raw: true,
  });
  if (!branch) throw httpError(404, 'Sucursal no encontrada.');
  return normalizeBranch(branch);
}

module.exports = { list, get };
