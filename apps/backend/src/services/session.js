const jwt = require('jsonwebtoken');
const { createHash, randomUUID } = require('node:crypto');
const { Op } = require('sequelize');
const env = require('../config/env');
const { Usuario, Sesion, Empleado, Sucursal } = require('../models/index.model');

const issuer = 'origenes-sv-api';
const audience = 'origenes-sv-web';

const hash = token => createHash('sha256').update(token).digest('hex');
const issue = (uid, branchId) => jwt.sign(
  { sub: String(uid), branchId: Number(branchId) },
  env.JWT_SECRET,
  {
    algorithm: 'HS256',
    issuer,
    audience,
    jwtid: randomUUID(),
    expiresIn: env.JWT_SESSION_MINUTES * 60,
  },
);
const verify = token => jwt.verify(token, env.JWT_SECRET, {
  algorithms: ['HS256'],
  issuer,
  audience,
});

async function loadPrincipal(uid, branchId, { transaction } = {}) {
  const user = await Usuario.unscoped().findByPk(uid, { transaction });
  if (!user || !user.activo) return null;

  const employee = await Empleado.findByPk(user.id_empleado, { transaction });
  const assignedBranch = await Sucursal.findByPk(user.id_sucursal, { transaction });
  const branch = await Sucursal.findByPk(branchId, { transaction });
  if (
    !employee?.activo ||
    !assignedBranch?.activa ||
    !branch?.activa
  ) return null;

  const role = String(user.rol).toLowerCase();
  const canSwitchBranch = role === 'admin';
  if (!canSwitchBranch && Number(user.id_sucursal) !== Number(branchId)) return null;

  return {
    id: Number(user.id_usuario),
    id_usuario: Number(user.id_usuario),
    name: employee.nombre,
    email: user.correo,
    role,
    rol: role.toUpperCase(),
    mustChangePassword: Boolean(user.debe_cambiar_password),
    employeeId: Number(user.id_empleado),
    id_sucursal: Number(user.id_sucursal),
    assignedBranchId: Number(user.id_sucursal),
    assignedBranchName: assignedBranch.nombre,
    branchId: Number(branch.id_sucursal),
    branchName: branch.nombre,
    canSwitchBranch: canSwitchBranch && await Sucursal.count({
      where: { activa: true },
      transaction,
    }) > 1,
  };
}

async function hasActiveSession(token, userId) {
  const session = await Sesion.findOne({
    attributes: ['id_sesion'],
    where: {
      token_hash: hash(token),
      id_usuario: userId,
      expira: { [Op.gt]: new Date() },
    },
  });
  return Boolean(session);
}

async function createSession(userId, token, { transaction } = {}) {
  const now = new Date();
  await Sesion.destroy({
    where: { id_usuario: userId, expira: { [Op.lte]: now } },
    transaction,
  });
  return Sesion.create({
    token_hash: hash(token),
    expira: new Date(now.getTime() + env.JWT_SESSION_MINUTES * 60_000),
    id_usuario: userId,
  }, { transaction });
}

async function rotateSession(currentToken, nextToken, userId, minutes, { transaction } = {}) {
  const now = new Date();
  const [updated] = await Sesion.update({
    token_hash: hash(nextToken),
    expira: new Date(now.getTime() + minutes * 60_000),
  }, {
    where: {
      token_hash: hash(currentToken),
      id_usuario: userId,
      expira: { [Op.gt]: now },
    },
    transaction,
  });
  return updated === 1;
}

async function closeSession(tokenHash) {
  return Sesion.destroy({ where: { token_hash: tokenHash } });
}

module.exports = {
  hash,
  issue,
  verify,
  loadPrincipal,
  hasActiveSession,
  createSession,
  rotateSession,
  closeSession,
};
