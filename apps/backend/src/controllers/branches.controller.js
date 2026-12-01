const { query, one, id, fail, ok } = require('../services/sql');

const columnas = `SELECT
  id_sucursal AS id,
  nombre AS name,
  direccion AS address,
  departamento AS department,
  activa AS active
FROM catalogo.sucursal`;

const parametros = req => ({
  admin: ['admin', 'rrhh'].includes(req.user.role) ? 1 : 0,
  assigned: req.user.assignedBranchId,
});

function normalizarSucursal(row) {
  return {
    ...row,
    id: Number(row.id),
    active: Boolean(row.active),
  };
}

async function listarSucursales(req, res) {
  const rows = await query(
    `${columnas}
     WHERE activa = 1
       AND ($admin = 1 OR id_sucursal = $assigned)
     ORDER BY nombre`,
    parametros(req)
  );
  return ok(res, rows.map(normalizarSucursal));
}

async function obtenerSucursal(req, res) {
  const branchId = id(req.params.id, 'Sucursal');
  const row = await one(
    `${columnas}
     WHERE id_sucursal = $branch
       AND activa = 1
       AND ($admin = 1 OR id_sucursal = $assigned)`,
    { ...parametros(req), branch: branchId }
  );

  if (!row) fail(404, 'Sucursal no encontrada.');
  return ok(res, normalizarSucursal(row));
}

module.exports = { listarSucursales, obtenerSucursal };
