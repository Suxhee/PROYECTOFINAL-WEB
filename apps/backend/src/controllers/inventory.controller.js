const { Op } = require('sequelize');
const { InventoryItem, InventoryMovement, User } = require('../models'); //*S* 
const servicioInventario = require('../services/inventory.service'); //*D* 

const TIPOS_AJUSTE = ['entrada', 'salida', 'merma', 'conteo'];// Tipos de ajuste de stock permitidos.

//==============================================
//            FUNCIONES AUXILIARES
//==============================================

const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());// Revisa que un texto sea una fecha valida.

const leerPaginacion = (query) => { // calcula cuAntos registros saltar
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 50, 1), 200);
  return { page, limit, offset: (page - 1) * limit };
};

const agregarBanderasStock = (insumo) => { // Convierte un insumo a objeto simple, pasa los decimal a numero y agrega la bandera "lowStock".
  const datos = typeof insumo.toJSON === 'function' ? insumo.toJSON() : insumo;
  const stock = Number(datos.stock);
  const minStock = Number(datos.minStock);
  return { ...datos, stock, minStock, cost: Number(datos.cost), lowStock: stock <= minStock };
};


//==============================================
//                  CONTROLLERS
//==============================================

/*GET /api/inventory?q=&category=&active=&lowStock=true
LISTA DE INSUMOS CON FILTROS*/  
const listarInsumos = async (req, res, next) => {
  try {
    const { q, category, active, lowStock } = req.query; // filtros opcionales de la URL
    const where = {}; // condiciones del filtro
    if (q) where.name = { [Op.iLike]: `%${q}%` }; //*D* 
    if (category) where.category = category;
    where.active = active === 'false' ? false : true; 

    let insumos = (await InventoryItem.findAll({ where, order: [['name', 'ASC']] })).map(agregarBanderasStock);
    if (lowStock === 'true') insumos = insumos.filter((i) => i.lowStock); // solo los que estan en el mInimo o debajo

    return res.json({ success: true, data: insumos });
  } catch (error) {
    next(error);
  }
};

/*GET /api/inventory/:id
UN INSUMO POR SU ID*/   
const obtenerInsumo = async (req, res, next) => {
  try {
    const insumo = await InventoryItem.findByPk(req.params.id); 
    if (!insumo) {
      return res.status(404).json({ success: false, message: 'Insumo no encontrado' });
    }
    return res.json({ success: true, data: agregarBanderasStock(insumo) });
  } catch (error) {
    next(error);
  }
};

/*POST /api/inventory
CREA UN INSUMO NUEVO*/ 
const crearInsumo = async (req, res, next) => {
  try {
    const { name, sku, category, unit, stock = 0, minStock = 0, cost = 0 } = req.body;

    if (!name || !unit) {
      return res.status(400).json({ success: false, message: 'name y unit son obligatorios' });
    }
    if ([stock, minStock, cost].some((n) => Number.isNaN(Number(n)) || Number(n) < 0)) {
      return res.status(400).json({ success: false, message: 'stock, minStock y cost deben ser números >= 0' });
    }

    const insumo = await InventoryItem.create({
      name: name.trim(), // trim() quita espacios de mas al inicio y al final
      sku,
      category,
      unit,
      stock: Number(stock),
      minStock: Number(minStock),
      cost: Number(cost),
    });

    if (Number(stock) > 0) {
      await InventoryMovement.create({
        inventoryItemId: insumo.id,
        type: 'entrada',
        quantity: Number(stock),
        stockBefore: 0,
        stockAfter: Number(stock),
        reason: 'Inventario inicial',
        userId: req.user.id, // *D* 
      });
    }

    return res.status(201).json({ success: true, data: agregarBanderasStock(insumo) });
  } catch (error) {
    next(error); // *D*
  }
};

/*PUT /api/inventory/:id
EDITA DATOS DEL INSUMO (NO EL STOCK)*/   
const actualizarInsumo = async (req, res, next) => {
  try {
    const insumo = await InventoryItem.findByPk(req.params.id);
    if (!insumo) {
      return res.status(404).json({ success: false, message: 'Insumo no encontrado' });
    }

    const permitidos = ['name', 'sku', 'category', 'unit', 'minStock', 'cost', 'active'];
    const cambios = {};
    for (const campo of permitidos) {
      if (req.body[campo] !== undefined) cambios[campo] = req.body[campo];
    }

    for (const numerico of ['minStock', 'cost']) {
      if (cambios[numerico] !== undefined && (Number.isNaN(Number(cambios[numerico])) || Number(cambios[numerico]) < 0)) {
        return res.status(400).json({ success: false, message: `${numerico} debe ser un número >= 0` });
      }
    }

    await insumo.update(cambios); // guarda solo lo que cambio
    return res.json({ success: true, data: agregarBanderasStock(insumo) });
  } catch (error) {
    next(error);
  }
};

/*DELETE /api/inventory/:id
BAJA LOGICA (SE MARCA INACTIVO, NO SE BORRA, PORQUE RECETAS Y COMPRAS LO USAN)*/
const eliminarInsumo = async (req, res, next) => {
  try {
    const insumo = await InventoryItem.findByPk(req.params.id);
    if (!insumo) {
      return res.status(404).json({ success: false, message: 'Insumo no encontrado' });
    }
    await insumo.update({ active: false });
    return res.json({ success: true, message: 'Insumo desactivado' });
  } catch (error) {
    next(error);
  }
};

/*POST /api/inventory/:id/adjust
ENTRADA, SALIDA, MERMA O CONTEO FISICO*/
const ajustarStock = async (req, res, next) => {
  try {
    const { type, quantity, reason } = req.body;

    if (!TIPOS_AJUSTE.includes(type)) {
      return res.status(400).json({ success: false, message: `type debe ser: ${TIPOS_AJUSTE.join(', ')}` });
    }
    const cantidad = Number(quantity);

    if (Number.isNaN(cantidad) || cantidad < 0 || (type !== 'conteo' && cantidad === 0)) {// La cantidad no puede ser negativa, solo en conteo se permite 0.
      return res.status(400).json({ success: false, message: 'quantity inválida' });
    }
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'Debes indicar el motivo del ajuste' });
    }

    const insumo = await InventoryItem.findByPk(req.params.id);
    if (!insumo) {
      return res.status(404).json({ success: false, message: 'Insumo no encontrado' });
    }

    const actualizado = await servicioInventario.adjustStock({  // El service cambia el stock y registra el movimiento.
      inventoryItemId: insumo.id,
      type,
      quantity: cantidad,
      reason: reason.trim(),
      userId: req.user.id,
    }); // *D* 

    return res.json({ success: true, data: agregarBanderasStock(actualizado) });
  } catch (error) {
    next(error); 
  }
};

/*GET /api/inventory/alerts/low-stock
INSUMOS AGOTADOS O POR DEBAJO DEL MINIMO*/   
const alertasStockBajo = async (req, res, next) => {
  try {
    const insumos = await InventoryItem.findAll({ where: { active: true } });

    const alertas = insumos
      .map(agregarBanderasStock)
      .filter((i) => i.lowStock)
      .map((i) => ({
        id: i.id,
        name: i.name,
        unit: i.unit,
        stock: i.stock,
        minStock: i.minStock,
        deficit: Math.max(i.minStock - i.stock, 0), // cuanto falta para llegar al minimo
        level: i.stock <= 0 ? 'agotado' : 'bajo',
      }))
      .sort((a, b) => a.stock - b.stock); // los mas criticos primero

    return res.json({ success: true, count: alertas.length, data: alertas });
  } catch (error) {
    next(error);
  }
};

/*GET /api/inventory/movements?inventoryItemId=&type=&from=&to=&page=&limit=
DA EL HISTORIAL (kardex)*/ 
const listarMovimientos = async (req, res, next) => {
  try {
    const { inventoryItemId, type, from, to } = req.query;
    const { page, limit, offset } = leerPaginacion(req.query);
    const where = {};

    if (inventoryItemId) where.inventoryItemId = inventoryItemId;
    if (type) where.type = type;
    if ((from && !esFecha(from)) || (to && !esFecha(to))) {
      return res.status(400).json({ success: false, message: 'Fechas inválidas, usa formato YYYY-MM-DD' });
    }
    // Filtro por rango de fechas.
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt[Op.gte] = new Date(`${from}T00:00:00`);
      if (to) where.createdAt[Op.lte] = new Date(`${to}T23:59:59.999`);
    }

    const { rows, count } = await InventoryMovement.findAndCountAll({
      where,
      include: [
        { model: InventoryItem, as: 'inventoryItem', attributes: ['id', 'name', 'unit'] }, // *S* 
        { model: User, as: 'user', attributes: ['id', 'name'] },
      ],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });

    return res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total: count, pages: Math.ceil(count / limit) },
    });
  } catch (error) {
    next(error);
  }
};


module.exports = {
  listarInsumos,
  obtenerInsumo,
  crearInsumo,
  actualizarInsumo,
  eliminarInsumo,
  ajustarStock,
  alertasStockBajo,
  listarMovimientos,
};
