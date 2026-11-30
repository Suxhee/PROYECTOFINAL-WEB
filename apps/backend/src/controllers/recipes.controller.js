const { query, one, id, amount, ok, fail, text } = require('../services/sql');

const products = `SELECT p.id_producto AS id,p.nombre AS name,p.precio AS price,
  p.disponible AS active,p.descripcion AS description,p.categoria AS category,
  p.id_insumo_reventa AS inventoryItemId,COALESCE(si.stock_actual,0) AS stock,
  CASE p.tipo_producto WHEN 'ELABORADO' THEN 'elaborado' ELSE 'reventa' END AS type
  FROM catalogo.producto p
  LEFT JOIN inventario.sucursal_insumo si
    ON si.id_insumo=p.id_insumo_reventa AND si.id_sucursal=$branch`;
const recipes = `SELECT r.id_receta AS id,r.id_producto AS productId,
  d.id_detalle AS detailId,d.id_insumo AS inventoryItemId,
  d.cantidad_insumo AS quantity,i.unidad_medida AS unit
  FROM catalogo.receta r
  JOIN catalogo.producto p ON p.id_producto=r.id_producto
  LEFT JOIN catalogo.detalle_receta d ON d.id_receta=r.id_receta
  LEFT JOIN catalogo.insumo i ON i.id_insumo=d.id_insumo
  WHERE r.receta_disponible=1 AND p.disponible=1 AND p.tipo_producto='ELABORADO'`;
const branchParams = req => ({ branch: req.user.branchId });

function agruparRecetas(rows) {
  const grouped = new Map();
  for (const row of rows) {
    let recipe = grouped.get(row.id);
    if (!recipe) {
      recipe = { id: row.id, productId: row.productId, items: [] };
      grouped.set(row.id, recipe);
    }
    if (row.detailId != null) {
      recipe.items.push({
        id: row.detailId,
        inventoryItemId: row.inventoryItemId,
        quantity: Number(row.quantity),
        unit: row.unit,
      });
    }
  }
  return [...grouped.values()];
}

const listarProductos = async (req, res) =>
  ok(res, await query(`${products} ORDER BY p.nombre`, branchParams(req)));

const obtenerProducto = async (req, res) => {
  const row = await one(`${products} WHERE p.id_producto=$id`, {
    ...branchParams(req),
    id: id(req.params.id),
  });
  if (!row) fail(404, 'Producto no encontrado.');
  return ok(res, row);
};

async function guardarProducto(req, res, updating = false) {
  const body = req.body ?? {};
  const branch = req.user.branchId;
  const productId = updating ? id(req.params.id) : null;
  const existing = updating
    ? await one(`${products} WHERE p.id_producto=$id`, { branch, id: productId })
    : null;
  if (updating && !existing) fail(404, 'Producto no encontrado.');

  const rawType = body.type ?? existing?.type;
  const type = rawType === 'empacado' || rawType === 'reventa'
    ? 'REVENTA'
    : rawType === 'elaborado' ? 'ELABORADO' : null;
  if (!type) fail(400, 'Tipo de producto inválido.');
  const name = text(body.name ?? existing?.name, 'Nombre', 50);
  const category = text(body.category ?? existing?.category, 'Categoría', 50);
  const price = amount(body.price ?? existing?.price, 'Precio');
  const active = body.active ?? (existing ? Boolean(existing.active) : true);
  if (typeof active !== 'boolean') fail(400, 'Estado de producto inválido.');
  const inventoryItemId = type === 'REVENTA'
    ? id(body.inventoryItemId ?? existing?.inventoryItemId, 'Insumo')
    : null;

  const result = await one(
    `EXEC catalogo.sp_api_guardar_producto
      @uid=$uid,@branch=$branch,@product=$productId,@nombre=$name,@precio=$price,
      @tipo=$type,@categoria=$category,@insumo_reventa=$inventoryItemId,@activo=$active`,
    {
      uid: req.user.id,
      branch,
      productId,
      name,
      price,
      type,
      category,
      inventoryItemId,
      active: active ? 1 : 0,
    },
  );
  const savedId = result?.id_producto ?? productId;
  const saved = await one(`${products} WHERE p.id_producto=$id`, { branch, id: savedId });
  return ok(res, saved, updating ? 200 : 201);
}

const crearProducto = (req, res) => guardarProducto(req, res);
const actualizarProducto = (req, res) => guardarProducto(req, res, true);

async function eliminarProducto(req, res) {
  const productId = id(req.params.id);
  await query(
    'EXEC catalogo.sp_api_desactivar_producto @uid=$uid,@branch=$branch,@product=$productId',
    { uid: req.user.id, branch: req.user.branchId, productId },
  );
  return ok(res, { id: productId, active: false });
}

const listarRecetas = async (req, res) =>
  ok(res, agruparRecetas(await query(`${recipes} ORDER BY r.id_producto,d.id_detalle`, branchParams(req))));

const obtenerReceta = async (req, res) => {
  const rows = await query(`${recipes} AND r.id_receta=$recipe ORDER BY d.id_detalle`, {
    ...branchParams(req),
    recipe: id(req.params.id),
  });
  const [recipe] = agruparRecetas(rows);
  if (!recipe) fail(404, 'Receta no encontrada.');
  return ok(res, recipe);
};

const obtenerRecetaPorProducto = async (req, res) => {
  const rows = await query(`${recipes} AND r.id_producto=$product ORDER BY d.id_detalle`, {
    ...branchParams(req),
    product: id(req.params.productId),
  });
  return ok(res, agruparRecetas(rows));
};

function prepararItems(value) {
  if (!Array.isArray(value) || value.length === 0) fail(400, 'Agrega al menos un ingrediente a la receta.');
  const seen = new Set();
  return value.map(item => {
    const inventoryItemId = id(item?.inventoryItemId, 'Insumo');
    const quantity = Number(item?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 99999999999) {
      fail(400, 'La cantidad de ingrediente debe ser positiva y válida.');
    }
    if (seen.has(inventoryItemId)) fail(400, 'No se permiten ingredientes duplicados.');
    seen.add(inventoryItemId);
    return { inventoryItemId, quantity };
  });
}

async function guardarReceta(req, res, updating = false) {
  const body = req.body ?? {};
  const branch = req.user.branchId;
  const recipeId = updating ? id(req.params.id) : null;
  let productId = body.productId;
  if (updating) {
    const existing = await one(
      `${recipes} AND r.id_receta=$recipe`,
      { branch, recipe: recipeId },
    );
    if (!existing) fail(404, 'Receta no encontrada.');
    productId = existing.productId;
  }
  productId = id(productId, 'Producto');
  const items = prepararItems(body.items);
  const result = await one(
    `EXEC catalogo.sp_api_guardar_receta
      @uid=$uid,@branch=$branch,@recipe=$recipe,@product=$product,@items_json=$items`,
    {
      uid: req.user.id,
      branch,
      recipe: recipeId,
      product: productId,
      items: JSON.stringify(items),
    },
  );
  const savedId = result?.id_receta ?? recipeId;
  const rows = await query(`${recipes} AND r.id_receta=$recipe ORDER BY d.id_detalle`, {
    branch,
    recipe: savedId,
  });
  const [saved] = agruparRecetas(rows);
  return ok(res, saved, updating ? 200 : 201);
}

const crearReceta = (req, res) => guardarReceta(req, res);
const actualizarReceta = (req, res) => guardarReceta(req, res, true);

async function eliminarReceta(req, res) {
  const recipeId = id(req.params.id);
  await query(
    'EXEC catalogo.sp_api_desactivar_receta @uid=$uid,@branch=$branch,@recipe=$recipe',
    { uid: req.user.id, branch: req.user.branchId, recipe: recipeId },
  );
  return ok(res, { id: recipeId, active: false });
}

module.exports = {
  listarProductos,
  obtenerProducto,
  crearProducto,
  actualizarProducto,
  eliminarProducto,
  listarRecetas,
  obtenerReceta,
  obtenerRecetaPorProducto,
  crearReceta,
  actualizarReceta,
  eliminarReceta,
};
