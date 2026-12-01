const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { sequelize, Usuario, Empleado, Sucursal } = require('../models/index.model');
const { httpError } = require('../middlewares/errorHandler');
const { id, text } = require('../utils/validation');
const {
  createSession,
  hash,
  issue,
  loadPrincipal,
  rotateSession,
  closeSession,
} = require('./session');

const VALID_ROLES = ['ADMIN', 'GERENTE', 'CAJERO', 'BODEGA', 'COMPRAS', 'RRHH'];
const PASSWORD_MIN_BYTES = 12;
const PASSWORD_MAX_BYTES = 72;

function validatePassword(password, { allowShort = false } = {}) {
  if (typeof password !== 'string') {
    throw httpError(400, 'La contraseña no es válida.');
  }

  const bytes = Buffer.byteLength(password, 'utf8');
  if (
    bytes > PASSWORD_MAX_BYTES ||
    (!allowShort && bytes < PASSWORD_MIN_BYTES) ||
    (allowShort && bytes === 0)
  ) {
    throw httpError(
      400,
      allowShort
        ? 'La contraseña no es válida.'
        : 'La contraseña debe tener entre 12 y 72 bytes.',
    );
  }
}

function validateEmail(email) {
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    throw httpError(400, 'El correo no tiene un formato válido.');
  }
}

async function register(body = {}, requester) {
  const email = text(body.email, 'Correo', 150).toLowerCase();
  validateEmail(email);
  const role = String(body.role ?? '').trim().toUpperCase();
  const password = body.password;

  validatePassword(password);
  if (!VALID_ROLES.includes(role)) throw httpError(400, 'El rol solicitado no es válido.');
  if (!requester || requester.role !== 'admin') {
    throw httpError(403, 'Solo un administrador puede registrar usuarios.');
  }

  const branchId = id(body.branchId, 'Sucursal');
  const employeeId = id(body.employeeId, 'Empleado');
  const passwordHash = await bcrypt.hash(password, 12);

  return sequelize.transaction(async transaction => {
    const employee = await Empleado.findOne({
      attributes: ['id_empleado'],
      where: { id_empleado: employeeId, activo: true },
      transaction,
    });
    if (!employee) throw httpError(400, 'El empleado no existe o está inactivo.');

    const branch = await Sucursal.findOne({
      attributes: ['id_sucursal'],
      where: { id_sucursal: branchId, activa: true },
      transaction,
    });
    if (!branch) throw httpError(400, 'La sucursal no existe o está inactiva.');

    const duplicate = await Usuario.unscoped().findOne({
      attributes: ['id_usuario'],
      where: { correo: email },
      transaction,
    });
    if (duplicate) throw httpError(409, 'Ya existe un usuario con ese correo.');

    const employeeHasUser = await Usuario.unscoped().findOne({
      attributes: ['id_usuario'],
      where: { id_empleado: employeeId },
      transaction,
    });
    if (employeeHasUser) throw httpError(409, 'El empleado ya tiene un usuario.');

    const created = await Usuario.create({
      correo: email,
      password_hash: passwordHash,
      rol: role,
      id_sucursal: branchId,
      id_empleado: employeeId,
      activo: true,
    }, { transaction });

    const user = await loadPrincipal(created.id_usuario, branchId, { transaction });
    if (!user) throw httpError(500, 'No se pudo cargar el usuario creado.');

    const token = issue(user.id, branchId);
    await createSession(user.id, token, { transaction });
    return { user, token };
  });
}

async function login(body = {}) {
  const email = text(body.email, 'Correo', 150).toLowerCase();
  const password = body.password;
  validatePassword(password, { allowShort: true });

  const credentials = await Usuario.unscoped().findOne({
    where: { correo: email, activo: true },
  });
  const employee = credentials
    ? await Empleado.findOne({
      attributes: ['id_empleado'],
      where: { id_empleado: credentials.id_empleado, activo: true },
    })
    : null;
  const validPassword = credentials && employee
    ? await bcrypt.compare(password, credentials.password_hash)
    : false;

  if (!credentials || !employee || !validPassword) {
    throw httpError(401, 'Credenciales inválidas.');
  }

  const userId = id(credentials.id_usuario, 'Usuario');
  const branchId = id(credentials.id_sucursal, 'Sucursal asignada');
  const user = await loadPrincipal(userId, branchId);
  if (!user) throw httpError(403, 'La cuenta no tiene una sucursal activa asignada.');

  const token = issue(userId, branchId);
  await sequelize.transaction(async transaction => {
    await createSession(userId, token, { transaction });
  });
  return { user, token };
}

async function logout(token) {
  await closeSession(hash(token));
}

async function switchBranch(body = {}, currentUser, currentToken) {
  if (!currentUser.canSwitchBranch) {
    throw httpError(403, 'No tienes permiso para cambiar de sucursal.');
  }

  const branchId = id(body.branchId, 'Sucursal');
  if (branchId === currentUser.branchId) {
    throw httpError(409, 'Ya estás consultando esta sucursal.');
  }

  const token = issue(currentUser.id, branchId);
  let user;
  await sequelize.transaction(async transaction => {
    user = await loadPrincipal(currentUser.id, branchId, { transaction });
    if (!user) throw httpError(403, 'No tienes permiso para consultar esa sucursal.');

    const updated = await rotateSession(
      currentToken,
      token,
      currentUser.id,
      env.JWT_SESSION_MINUTES,
      { transaction },
    );
    if (!updated) throw httpError(401, 'La sesión ya no está vigente.');
  });
  return { user, token };
}

module.exports = { register, login, logout, switchBranch };
