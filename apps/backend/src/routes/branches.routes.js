const router = require('express').Router();
const controlador = require('../controllers/branches.controller');
const { auth, requirePasswordChangeComplete } = require('../middlewares/auth');

router.use(auth, requirePasswordChangeComplete);
router.get('/', controlador.listarSucursales);
router.get('/:id', controlador.obtenerSucursal);

module.exports = router;
