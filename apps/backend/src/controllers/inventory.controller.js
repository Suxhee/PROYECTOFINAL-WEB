const { query, one, id, amount, fail, ok, paged, text } = require('../services/sql');
const { parsePagination } = require('../utils/pagination');

const base = `SELECT i.id_insumo AS id,i.nombre AS name,i.unidad_medida AS unit,
  i.precio_unitario AS unitCost,i.cant_unidad AS unitsPerPackage,
  i.tipo_insumo AS type,i.activo AS active,s.id_sucursal AS branchId,
  s.stock_actual AS quantity,s.stock_minimo AS minimumQuantity
  FROM inventario.sucursal_insumo s
  JOIN catalogo.insumo i ON i.id_insumo=s.id_insumo
  WHERE s.id_sucursal=$branch AND i.activo=1`;
const params = req => ({ branch: req.user.branchId });

function stock(value, field) {
  if (value === '' || value == null || typeof value === 'boolean' ||
      !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 99999999999) {
    fail(400, `${field} inválido.`);
  }
  return Math.round(Number(value) * 1000) / 1000;
}

const listarInsumos = async (req, res) =>
  ok(res, await query(`${base} ORDER BY i.nombre,i.id_insumo`, params(req)));

const obtenerInsumo = async (req, res) => {
  const row = await one(`${base} AND i.id_insumo=$id`, {
    ...params(req),
    id: id(req.params.id),
  });
  if (!row) fail(404, 'Insumo no encontrado.');
  return ok(res, row);
};

const alertasStockBajo = async (req, res) =>
  ok(res, await query(`${base} AND s.stock_actual<=s.stock_minimo ORDER BY i.nombre`, params(req)));

async function listarMovimientos(req, res) {
  const pagination = parsePagination(req.query);
  const count = await one(
    'SELECT COUNT(*) AS total FROM inventario.movimiento WHERE id_sucursal=$branch',
    params(req),
  );
  const rows = await query(
    `SELECT id_movimiento AS id,id_insumo AS inventoryItemId,
      cantidad AS quantity,motivo AS reason,referencia AS reference,fecha AS date
     FROM inventario.movimiento
     WHERE id_sucursal=$branch
     ORDER BY fecha DESC,id_movimiento DESC
     OFFSET $offset ROWS FETCH NEXT $limit ROWS ONLY`,
    { ...params(req), offset: pagination.offset, limit: pagination.limit },
  );
  return paged(res, rows, pagination, Number(count?.total ?? 0));
}

async function guardarInsumo(req, res, updating = false) {
  const body = req.body ?? {};
  const branch = req.user.branchId;
  const inventoryId = updating ? id(req.params.id) : null;
  const existing = updating
    ? await one(`${base} AND i.id_insumo=$id`, { branch, id: inventoryId })
    : null;
  if (updating && !existing) fail(404, 'Insumo no encontrado.');

  const name = text(body.name ?? existing?.name, 'Nombre', 150);
  const unit = text(body.unit ?? existing?.unit, 'Unidad', 30);
  const cost = amount(body.cost ?? body.unitCost ?? existing?.unitCost ?? 0, 'Costo');
  const minimum = stock(
    body.minStock ?? body.minimumQuantity ?? existing?.minimumQuantity ?? 0,
    'Stock mínimo',
  );
  const initial = updating
    ? 0
    : stock(body.stock ?? body.quantity ?? 0, 'Stock inicial');
  const active = body.active ?? (existing ? Boolean(existing.active) : true);
  if (typeof active !== 'boolean') fail(400, 'Estado de insumo inválido.');

  const result = await one(
    `EXEC inventario.sp_api_guardar_insumo
      @uid=$uid,@branch=$branch,@insumo=$inventoryId,@nombre=$name,@unidad=$unit,
      @precio=$cost,@stock_minimo=$minimum,@stock_inicial=$initial,@activo=$active`,
    {
      uid: req.user.id,
      branch,
      inventoryId,
      name,
      unit,
      cost,
      minimum,
      initial,
      active: active ? 1 : 0,
    },
  );
  const savedId = result?.id_insumo ?? inventoryId;
  return ok(res, await one(`${base} AND i.id_insumo=$id`, { branch, id: savedId }), updating ? 200 : 201);
}

const crearInsumo = (req, res) => guardarInsumo(req, res);
const actualizarInsumo = (req, res) => guardarInsumo(req, res, true);

async function eliminarInsumo(req, res) {
  const inventoryId = id(req.params.id);
  try {
    await query(
      'EXEC inventario.sp_api_desactivar_insumo @uid=$uid,@branch=$branch,@insumo=$inventoryId',
      { uid: req.user.id, branch: req.user.branchId, inventoryId },
    );
  } catch (error) {
    if ((error.original?.number ?? error.parent?.number) === 57036) {
      fail(409, 'El insumo no está configurado en esta sucursal.');
    }
    throw error;
  }
  return ok(res, { id: inventoryId, active: false });
}

async function ajustarStock(req, res) {
  const body = req.body ?? {};
  const value = body.cantidadReal ?? body.quantity;
  const quantity = stock(value, 'Cantidad real');
  if (body.type && body.type !== 'conteo') {
    fail(400, 'Este endpoint recibe conteos físicos, no entradas o salidas.');
  }
  const row = await one(
    `EXEC inventario.sp_ajustar_stock
      @id_usuario=$uid,@id_sucursal=$branch,@id_insumo=$insumo,
      @cantidad_real=$quantity,@nota=$note`,
    {
      uid: req.user.id,
      branch: req.user.branchId,
      insumo: id(req.params.id),
      quantity,
      note: text(body.nota ?? body.note, 'Nota', 300),
    },
  );
  return ok(res, row);
}

module.exports = {
  listarInsumos,
  obtenerInsumo,
  alertasStockBajo,
  listarMovimientos,
  crearInsumo,
  actualizarInsumo,
  eliminarInsumo,
  ajustarStock,
};
