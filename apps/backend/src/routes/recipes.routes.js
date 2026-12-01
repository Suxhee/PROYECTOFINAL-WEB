const router = require('express').Router(); // Router agrupa las rutas de este recurso
const controlador = require('../controllers/recipes.controller');  // Funciones que atienden cada ruta.
const { auth: authenticate, requirePasswordChangeComplete } = require('../middlewares/auth');
const { roles: authorize } = require('../middlewares/roles');

router.use(authenticate, requirePasswordChangeComplete); // Todas las rutas requieren una sesión con contraseña actualizada.

// --- Productos / menu ---
router.get('/products', controlador.listarProductos); // ver menu (cualquier usuario con sesion)
router.get('/products/:id', controlador.obtenerProducto); // ver un producto
router.post('/products', authorize('admin', 'gerente'), controlador.crearProducto); // crear (solo admin/gerente)
router.put('/products/:id', authorize('admin', 'gerente'), controlador.actualizarProducto); // editar
router.delete('/products/:id', authorize('admin', 'gerente'), controlador.eliminarProducto); // desactivar

// --- Recetas ---
router.get('/product/:productId', controlador.obtenerRecetaPorProducto); // receta de un producto
router.get('/', controlador.listarRecetas); // todas las recetas
router.get('/:id', controlador.obtenerReceta); // una receta por id
router.post('/', authorize('admin', 'gerente'), controlador.crearReceta); // crear receta
router.put('/:id', authorize('admin', 'gerente'), controlador.actualizarReceta); // editar receta
router.delete('/:id', authorize('admin', 'gerente'), controlador.eliminarReceta); // eliminar receta

module.exports = router;