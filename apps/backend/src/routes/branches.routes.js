const router = require('express').Router();
const controlador = require('../controllers/branches.controller');
const { auth } = require('../middlewares/auth');

router.use(auth);
router.get('/', controlador.listarSucursales);
router.get('/:id', controlador.obtenerSucursal);

module.exports = router;
