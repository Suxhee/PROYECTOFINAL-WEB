const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { query, one, id, text, fail, ok } = require('../services/sql');
const { hash, issue, loadPrincipal } = require('../services/session');

const ROLES_VALIDOS = ['ADMIN', 'GERENTE', 'CAJERO', 'BODEGA', 'COMPRAS', 'RRHH'];
const PASSWORD_MIN_BYTES = 12;
const PASSWORD_MAX_BYTES = 72;

async function crearSesion(uid, branchId) {
  const token = issue(uid, branchId);
  await query(
    'EXEC seguridad.sp_crear_sesion @id_usuario=$uid,@token_hash=$digest,@minutos=$minutes',
    { uid, digest: hash(token), minutes: env.JWT_SESSION_MINUTES }
  );
  return token;
}

async function registrar(req, res) {
  const { email, password } = req.body ?? {};
  const correo = text(email, 'Correo', 150).toLowerCase();
  const role = String(req.body?.role ?? '').trim().toUpperCase();

  const passwordBytes = typeof password === 'string'
    ? Buffer.byteLength(password, 'utf8')
    : 0;
  if (passwordBytes < PASSWORD_MIN_BYTES || passwordBytes > PASSWORD_MAX_BYTES) {
    fail(400, 'La contraseña debe tener entre 12 y 72 bytes.');
  }
  if (!ROLES_VALIDOS.includes(role)) fail(400, 'El rol solicitado no es válido.');

  const branchId = id(req.body?.branchId, 'Sucursal');
  const employeeId = id(req.body?.employeeId, 'Empleado');
  const passwordHash = await bcrypt.hash(password, 12);
  const created = await one(
    `EXEC seguridad.sp_crear_usuario
       @id_usuario_solicitante=$requester,
       @correo=$correo,
       @password_hash=$passwordHash,
       @rol=$role,
       @id_sucursal=$branch,
       @id_empleado=$employee`,
    {
      requester: req.user.id,
      correo,
      passwordHash,
      role,
      branch: branchId,
      employee: employeeId,
    }
  );

  if (!created?.id_usuario) fail(500, 'No se pudo crear el usuario.');

  const user = await loadPrincipal(created.id_usuario, branchId);
  if (!user) fail(500, 'No se pudo cargar el usuario creado.');

  const token = await crearSesion(user.id, branchId);
  return ok(res, { user, token }, 201);
}

async function iniciarSesion(req, res) {
  const { email, password } = req.body ?? {};
  const correo = text(email, 'Correo', 150).toLowerCase();

  if (
    typeof password !== 'string' ||
    password.length === 0 ||
    Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES
  ) {
    fail(400, 'La contraseña no es válida.');
  }

  const credential = await one(
    'EXEC seguridad.sp_obtener_credencial @correo=$correo',
    { correo }
  );
  const validPassword = credential
    ? await bcrypt.compare(password, credential.password_hash)
    : false;

  if (!credential || !validPassword) fail(401, 'Credenciales inválidas.');

  const uid = id(credential.id_usuario, 'Usuario');
  const branchId = id(credential.id_sucursal, 'Sucursal asignada');
  const user = await loadPrincipal(uid, branchId);
  if (!user) fail(403, 'La cuenta no tiene una sucursal activa asignada.');

  const token = await crearSesion(uid, branchId);
  return ok(res, { user, token });
}

async function perfil(req, res) {
  return ok(res, req.user);
}

async function cerrarSesion(req, res) {
  await query(
    'EXEC seguridad.sp_cerrar_sesion @token_hash=$digest',
    { digest: hash(req.token) }
  );
  return ok(res, null);
}

async function cambiarSucursal(req, res) {
  if (!req.user.canSwitchBranch) {
    fail(403, 'No tienes permiso para cambiar de sucursal.');
  }

  const branchId = id(req.body?.branchId, 'Sucursal');
  if (branchId === req.user.branchId) {
    fail(409, 'Ya estás consultando esta sucursal.');
  }

  const user = await loadPrincipal(req.user.id, branchId);
  if (!user) fail(403, 'No tienes permiso para consultar esa sucursal.');

  const token = issue(req.user.id, branchId);
  await query(
    `EXEC seguridad.sp_cambiar_sucursal_sesion
       @token_hash_actual=$currentHash,
       @token_hash_nuevo=$nextHash,
       @id_sucursal=$branch,
       @minutos=$minutes`,
    {
      currentHash: hash(req.token),
      nextHash: hash(token),
      branch: branchId,
      minutes: env.JWT_SESSION_MINUTES,
    }
  );

  return ok(res, { user, token });
}

module.exports = {
  registrar,
  iniciarSesion,
  perfil,
  cerrarSesion,
  cambiarSucursal,
};
