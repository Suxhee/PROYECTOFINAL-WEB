const { Op, Transaction } = require('sequelize');
const {
  sequelize,
  Producto,
  Receta,
  DetalleReceta,
  Insumo,
  SucursalInsumo,
} = require('../models/index.model');
const { id, text, amount } = require('../utils/validation');
const { httpError } = require('../middlewares/errorHandler');

const MAX_PRICE = 99999999.99;
const MAX_QUANTITY = 99999999999.999;

function fail(status, message) {
  throw httpError(status, message);
}

function quantity(value, label) {
  if (
    value == null
    || value === ''
    || typeof value === 'boolean'
    || !Number.isFinite(Number(value))
    || Number(value) <= 0
    || Number(value) > MAX_QUANTITY
  ) {
    fail(400, `${label} debe ser positiva y válida.`);
  }
  const parsed = Math.round(Number(value) * 1000) / 1000;
  if (parsed <= 0) fail(400, `${label} debe ser positiva y válida.`);
  return parsed;
}

function mapProduct(product, stock = 0) {
  return {
    id: Number(product.id_producto),
    name: product.nombre,
    price: Number(product.precio),
    active: Boolean(product.disponible),
    description: product.descripcion,
    category: product.categoria,
    inventoryItemId: product.id_insumo_reventa == null
      ? null
      : Number(product.id_insumo_reventa),
    stock: Number(stock),
    type: product.tipo_producto === 'ELABORADO' ? 'elaborado' : 'reventa',
  };
}

async function productsWithStock(products, branchId) {
  const inventoryIds = [...new Set(products
    .map(product => product.id_insumo_reventa)
    .filter(value => value != null)
    .map(Number))];
  const stocks = await SucursalInsumo.findAll({
    attributes: ['id_insumo', 'stock_actual'],
    where: {
      id_sucursal: branchId,
      id_insumo: { [Op.in]: inventoryIds },
    },
  });
  const stockById = new Map(stocks.map(stock => [
    Number(stock.id_insumo),
    Number(stock.stock_actual),
  ]));
  return products.map(product => mapProduct(
    product,
    stockById.get(Number(product.id_insumo_reventa)) ?? 0,
  ));
}

async function listProducts(branchId) {
  const products = await Producto.findAll({ order: [['nombre', 'ASC']] });
  return productsWithStock(products, id(branchId, 'Sucursal'));
}

async function getProduct(branchId, productId) {
  const product = await Producto.findByPk(id(productId, 'Producto'));
  if (!product) fail(404, 'Producto no encontrado.');
  return (await productsWithStock([product], id(branchId, 'Sucursal')))[0];
}

function parseProduct(body = {}, existing) {
  const rawType = body.type ?? (
    existing?.tipo_producto === 'REVENTA' ? 'reventa' : 'elaborado'
  );
  const type = rawType === 'empacado' || rawType === 'reventa'
    ? 'REVENTA'
    : rawType === 'elaborado' ? 'ELABORADO' : null;
  if (!type) fail(400, 'Tipo de producto inválido.');

  const name = text(body.name ?? existing?.nombre, 'Nombre', 50);
  const category = text(body.category ?? existing?.categoria, 'Categoría', 50);
  const price = amount(body.price ?? existing?.precio, 'Precio');
  if (price > MAX_PRICE) fail(400, 'Precio inválido.');
  const active = body.active ?? (existing ? Boolean(existing.disponible) : true);
  if (typeof active !== 'boolean') fail(400, 'Estado de producto inválido.');
  const inventoryItemId = type === 'REVENTA'
    ? id(body.inventoryItemId ?? existing?.id_insumo_reventa, 'Insumo')
    : null;

  return {
    nombre: name,
    precio: price,
    tipo_producto: type,
    categoria: category,
    id_insumo_reventa: inventoryItemId,
    disponible: active,
  };
}

async function saveProduct(body, branchId, productId) {
  const branch = id(branchId, 'Sucursal');
  const updating = productId != null;
  const productKey = updating ? id(productId, 'Producto') : null;

  return sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const existing = updating
        ? await Producto.findByPk(productKey, { transaction })
        : null;
      if (updating && !existing) fail(404, 'Producto no encontrado.');

      const values = parseProduct(body, existing);
      if (values.tipo_producto === 'REVENTA') {
        const ingredient = await Insumo.findOne({
          attributes: ['id_insumo'],
          where: { id_insumo: values.id_insumo_reventa, activo: true },
          transaction,
        });
        const branchStock = ingredient && await SucursalInsumo.findOne({
          attributes: ['id_sucursal_insumo'],
          where: { id_insumo: values.id_insumo_reventa, id_sucursal: branch },
          transaction,
        });
        if (!ingredient || !branchStock) {
          fail(400, 'Selecciona un insumo activo configurado en esta sucursal para el producto empacado.');
        }
      }

      if (
        existing
        && existing.tipo_producto !== values.tipo_producto
        && values.tipo_producto === 'REVENTA'
        && await Receta.findOne({
          attributes: ['id_receta'],
          where: { id_producto: productKey },
          transaction,
        })
      ) {
        fail(409, 'No se puede cambiar a reventa un producto que tiene receta.');
      }

      if (existing) {
        await existing.update(values, { transaction });
        return Number(existing.id_producto);
      }
      const created = await Producto.create(values, { transaction });
      return Number(created.id_producto);
    },
  ).then(savedId => getProduct(branch, savedId));
}

async function deactivateProduct(productId) {
  const key = id(productId, 'Producto');
  const [updated] = await Producto.update(
    { disponible: false },
    { where: { id_producto: key } },
  );
  if (updated !== 1) fail(404, 'Producto no encontrado.');
  return { id: key, active: false };
}

async function loadRecipes(recipeRows) {
  if (recipeRows.length === 0) return [];
  const productIds = [...new Set(recipeRows.map(recipe => Number(recipe.id_producto)))];
  const products = await Producto.findAll({
    attributes: ['id_producto'],
    where: {
      id_producto: { [Op.in]: productIds },
      disponible: true,
      tipo_producto: 'ELABORADO',
    },
  });
  const availableProducts = new Set(products.map(product => Number(product.id_producto)));
  const availableRecipes = recipeRows.filter(recipe => availableProducts.has(Number(recipe.id_producto)));
  if (availableRecipes.length === 0) return [];

  const recipeIds = availableRecipes.map(recipe => Number(recipe.id_receta));
  const details = await DetalleReceta.findAll({
    attributes: ['id_detalle', 'cantidad_insumo', 'id_receta', 'id_insumo'],
    where: { id_receta: { [Op.in]: recipeIds } },
    order: [['id_receta', 'ASC'], ['id_detalle', 'ASC']],
  });
  const ingredientIds = [...new Set(details.map(detail => Number(detail.id_insumo)))];
  const ingredients = ingredientIds.length === 0
    ? []
    : await Insumo.findAll({
      attributes: ['id_insumo', 'unidad_medida'],
      where: { id_insumo: { [Op.in]: ingredientIds } },
    });
  const unitById = new Map(ingredients.map(ingredient => [
    Number(ingredient.id_insumo),
    ingredient.unidad_medida,
  ]));
  const detailsByRecipe = new Map();
  for (const detail of details) {
    const recipeId = Number(detail.id_receta);
    const items = detailsByRecipe.get(recipeId) ?? [];
    items.push({
      id: Number(detail.id_detalle),
      inventoryItemId: Number(detail.id_insumo),
      quantity: Number(detail.cantidad_insumo),
      unit: unitById.get(Number(detail.id_insumo)) ?? null,
    });
    detailsByRecipe.set(recipeId, items);
  }

  return availableRecipes.map(recipe => ({
    id: Number(recipe.id_receta),
    productId: Number(recipe.id_producto),
    items: detailsByRecipe.get(Number(recipe.id_receta)) ?? [],
  }));
}

async function listRecipes() {
  const recipes = await Receta.findAll({
    where: { receta_disponible: true },
    order: [['id_producto', 'ASC'], ['id_receta', 'ASC']],
  });
  return loadRecipes(recipes);
}

async function getRecipe(recipeId) {
  const recipe = await Receta.findOne({
    where: { id_receta: id(recipeId, 'Receta'), receta_disponible: true },
  });
  const recipes = recipe ? await loadRecipes([recipe]) : [];
  if (recipes.length === 0) {
    fail(404, 'Receta no encontrada.');
  }
  return recipes[0];
}

async function getRecipesByProduct(productId) {
  const productKey = id(productId, 'Producto');
  const recipes = await Receta.findAll({
    where: { id_producto: productKey, receta_disponible: true },
    order: [['id_receta', 'ASC']],
  });
  return loadRecipes(recipes);
}

function prepareItems(value) {
  if (!Array.isArray(value) || value.length === 0) {
    fail(400, 'Agrega al menos un ingrediente a la receta.');
  }
  const seen = new Set();
  return value.map(item => {
    const inventoryItemId = id(item?.inventoryItemId, 'Insumo');
    if (seen.has(inventoryItemId)) fail(400, 'No se permiten ingredientes duplicados.');
    seen.add(inventoryItemId);
    return {
      inventoryItemId,
      quantity: quantity(item?.quantity, 'La cantidad de ingrediente'),
    };
  });
}

async function saveRecipe(body = {}, recipeId) {
  const updating = recipeId != null;
  const recipeKey = updating ? id(recipeId, 'Receta') : null;
  const items = prepareItems(body.items);
  const requestedProductId = updating ? null : id(body.productId, 'Producto');

  const savedId = await sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async transaction => {
      const existing = updating
        ? await Receta.findOne({
          where: { id_receta: recipeKey, receta_disponible: true },
          transaction,
        })
        : null;
      if (updating && !existing) fail(404, 'Receta no encontrada.');

      const productId = updating ? Number(existing.id_producto) : requestedProductId;
      const product = await Producto.findByPk(productId, { transaction });
      if (!product || !product.disponible || product.tipo_producto !== 'ELABORADO') {
        fail(400, 'La receta debe pertenecer a un producto elaborado activo.');
      }

      const ingredientIds = items.map(item => item.inventoryItemId);
      const activeIngredients = await Insumo.findAll({
        attributes: ['id_insumo'],
        where: { id_insumo: { [Op.in]: ingredientIds }, activo: true },
        transaction,
      });
      if (activeIngredients.length !== ingredientIds.length) {
        fail(400, 'La receta contiene insumos inexistentes o inactivos.');
      }

      let target = existing;
      if (!target) {
        target = await Receta.findOne({
          where: { id_producto: productId },
          order: [['id_receta', 'ASC']],
          transaction,
        });
      }
      if (target) {
        await target.update({ receta_disponible: true }, { transaction });
      } else {
        target = await Receta.create({
          id_producto: productId,
          receta_disponible: true,
        }, { transaction });
      }

      await DetalleReceta.destroy({
        where: { id_receta: target.id_receta },
        transaction,
      });
      await DetalleReceta.bulkCreate(items.map(item => ({
        id_receta: target.id_receta,
        id_insumo: item.inventoryItemId,
        cantidad_insumo: item.quantity,
      })), { transaction });
      return Number(target.id_receta);
    },
  );

  return getRecipe(savedId);
}

async function deactivateRecipe(recipeId) {
  const key = id(recipeId, 'Receta');
  const [updated] = await Receta.update(
    { receta_disponible: false },
    { where: { id_receta: key } },
  );
  if (updated !== 1) fail(404, 'Receta no encontrada.');
  return { id: key, active: false };
}

module.exports = {
  listProducts,
  getProduct,
  saveProduct,
  deactivateProduct,
  listRecipes,
  getRecipe,
  getRecipesByProduct,
  saveRecipe,
  deactivateRecipe,
};
