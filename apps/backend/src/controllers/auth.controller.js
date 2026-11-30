const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { one, id, ok, fail, text } = require('../services/sql');
const { issue, hash, principal } = require('../services/session');

const roles = ['admin', 'gerente', 'cajero', 'bodega', 'compras', 'rrhh'];
const perfilSql = `
  SELECT u.id_usuario, u.rol, u.id_sucursal, u.id_empleado,
         u.correo AS email, e.nombre AS name
  FROM seguridad.usuario u
  JOIN rrhh.empleado e ON e.id_empleado = u.id_empleado
  WHERE u.id_usuario=$uid AND u.activo=1 AND e.activo=1`;

async function obtenerPerfil(uid) {
  const row = await one(perfilSql, { uid });
  if (!row) fail(404, 'Usuario no encontrado.');
  return {
    ...principal(row),
    email: row.email,
    name: row.name,
    assignedBranchId: row.id_sucursal,
    canSwitchBranch: false,
  };
}

async function registrar(req, res) {
  const email = text(req.body.email, 'Correo', 150).toLowerCase();
  const password = req.body.password;
  const role = req.body.role ?? 'cajero';
  if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72) {
    fail(400, 'La contraseña debe tener al menos 6 caracteres y ocupar como máximo 72 bytes.');
  }
  if (!roles.includes(role)) fail(400, 'Rol inválido.');
  const branch = id(req.body.branchId, 'Sucursal');
  const employee = id(req.body.employeeId, 'Empleado');
  const digest = await bcrypt.hash(password, 12);
  const row = await one(`EXEC seguridad.sp_crear_usuario
    @id_usuario_solicitante=$uid, @correo=$email, @password_hash=$digest,
    @rol=$role, @id_sucursal=$branch, @id_empleado=$employee`,
  { uid: req.user.id, email, digest, role: role.toUpperCase(), branch, employee });
  return ok(res, { user: await obtenerPerfil(row.id_usuario) }, 201);
}

async function iniciarSesion(req, res) {
  const email = text(req.body.email, 'Correo', 150).toLowerCase();
  const password = req.body.password;
  if (typeof password !== 'string' || !password || password.length > 255) fail(400, 'Contraseña inválida.');
  const credencial = await one('EXEC seguridad.sp_obtener_credencial @correo=$email', { email });
  if (!credencial || !await bcrypt.compare(password, credencial.password_hash)) {
    fail(401, 'Credenciales inválidas');
  }
  const uid = credencial.id_usuario;
  const user = await obtenerPerfil(uid);
  const token = issue(uid);
  await one(`EXEC seguridad.sp_crear_sesion
    @id_usuario=$uid, @token_hash=$digest, @minutos=$minutes`,
  { uid, digest: hash(token), minutes: env.JWT_SESSION_MINUTES });
  return ok(res, { user, token });
}

const perfil = async (req, res) => ok(res, await obtenerPerfil(req.user.id));

async function cerrarSesion(req, res) {
  await one('EXEC seguridad.sp_cerrar_sesion @token_hash=$digest', { digest: hash(req.token) });
  return res.json({ success: true, message: 'Sesión cerrada correctamente' });
}

module.exports = { registrar, iniciarSesion, perfil, cerrarSesion };
