const catalogService = require('../services/catalog.service');
const { success } = require('../utils/httpResponse');

const listarProductos = async (req, res) =>
  success(res, await catalogService.listProducts(req.user.branchId));

const obtenerProducto = async (req, res) =>
  success(res, await catalogService.getProduct(req.user.branchId, req.params.id));

const crearProducto = async (req, res) =>
  success(res, await catalogService.saveProduct(req.body, req.user.branchId), 201);

const actualizarProducto = async (req, res) =>
  success(
    res,
    await catalogService.saveProduct(req.body, req.user.branchId, req.params.id),
  );

const eliminarProducto = async (req, res) =>
  success(res, await catalogService.deactivateProduct(req.params.id));

const listarRecetas = async (req, res) =>
  success(res, await catalogService.listRecipes());

const obtenerReceta = async (req, res) =>
  success(res, await catalogService.getRecipe(req.params.id));

const obtenerRecetaPorProducto = async (req, res) =>
  success(res, await catalogService.getRecipesByProduct(req.params.productId));

const crearReceta = async (req, res) =>
  success(res, await catalogService.saveRecipe(req.body), 201);

const actualizarReceta = async (req, res) =>
  success(res, await catalogService.saveRecipe(req.body, req.params.id));

const eliminarReceta = async (req, res) =>
  success(res, await catalogService.deactivateRecipe(req.params.id));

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
