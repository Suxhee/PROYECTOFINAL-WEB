const jwt = require('jsonwebtoken');
const { createHash, randomUUID } = require('node:crypto');
const env = require('../config/env');
const { one } = require('./sql');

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
  }
);
const verify = token => jwt.verify(token, env.JWT_SECRET, {
  algorithms: ['HS256'],
  issuer,
  audience,
});

function principal(row) {
  const role = String(row.role).toLowerCase();
  return {
    id: Number(row.id),
    id_usuario: Number(row.id),
    name: row.name,
    email: row.email,
    role,
    rol: role.toUpperCase(),
    employeeId: Number(row.employeeId),
    id_sucursal: Number(row.assignedBranchId),
    assignedBranchId: Number(row.assignedBranchId),
    assignedBranchName: row.assignedBranchName,
    branchId: Number(row.branchId),
    branchName: row.branchName,
    canSwitchBranch: Boolean(row.canSwitchBranch),
  };
}

async function loadPrincipal(uid, branchId) {
  const row = await one(
    `SELECT
       u.id_usuario AS id,
       u.correo AS email,
       e.nombre AS name,
       u.rol AS role,
       u.id_empleado AS employeeId,
       u.id_sucursal AS assignedBranchId,
       asignada.nombre AS assignedBranchName,
       consulta.id_sucursal AS branchId,
       consulta.nombre AS branchName,
       CAST(CASE
         WHEN u.rol IN ('ADMIN', 'RRHH')
          AND (SELECT COUNT(*) FROM catalogo.sucursal WHERE activa = 1) > 1
         THEN 1 ELSE 0
       END AS BIT) AS canSwitchBranch
     FROM seguridad.usuario AS u
     JOIN rrhh.empleado AS e ON e.id_empleado = u.id_empleado
     JOIN catalogo.sucursal AS asignada ON asignada.id_sucursal = u.id_sucursal
     JOIN catalogo.sucursal AS consulta ON consulta.id_sucursal = $branch
     WHERE u.id_usuario = $uid
       AND u.activo = 1
       AND e.activo = 1
       AND consulta.activa = 1
       AND (u.rol IN ('ADMIN', 'RRHH') OR u.id_sucursal = consulta.id_sucursal)`,
    { uid, branch: branchId }
  );

  return row ? principal(row) : null;
}

module.exports = { hash, issue, verify, principal, loadPrincipal };
