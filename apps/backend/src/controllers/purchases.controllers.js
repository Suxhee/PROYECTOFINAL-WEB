const { Op } = require('sequelize');
const { sequelize, Supplier, Purchase, PurchaseItem, InventoryItem } = require('../models'); //*S*
const servicioInventario = require('../services/inventory.service'); //*D*
const { calculateIVA, round2 } = require('../utils/taxCalculations'); //*D*

// Valores permitidos para validar lo que manda el frontend.
const TIPOS_DOCUMENTO = ['factura', 'ccf'];
const CONDICIONES = ['contado', 'credito'];
const CATEGORIAS = ['costo', 'gasto'];


//==============================================
//            FUNCIONES AUXILIARES
//==============================================

const rellenar = (n) => String(n).padStart(2, '0');// Pone un 0 enfrente si el numero tiene 1 solo digito 

const formatearFecha = (d) => `${d.getFullYear()}-${rellenar(d.getMonth() + 1)}-${rellenar(d.getDate())}`;// Convierte un objeto Date en texto AAAA-MM-DD.

const fechaHoy = () => formatearFecha(new Date());// Fecha de hoy como texto AAAA-MM-DD.

const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime()); // Revisa que un texto sea una fecha valida con formato AAAA-MM-DD.

const sumarDias = (fechaTexto, dias) => {// Suma dias a una fecha.
  const d = new Date(`${fechaTexto}T00:00:00`);
  d.setDate(d.getDate() + dias);
  return formatearFecha(d);
};

const leerPaginacion = (query) => {//calcula cuantos registros saltar
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, offset: (page - 1) * limit };
};

const incluirCompra = [ // Al traer una compra, incluye su proveedor y los insumos comprados.
  { model: Supplier, as: 'supplier' }, //*S*
  { model: PurchaseItem, as: 'items', include: [{ model: InventoryItem, as: 'inventoryItem', attributes: ['id', 'name', 'unit'] }] }, // *S* 
];


//==============================================
//                  CONTROLLERS
//==============================================

//---------------- PROVEEDORES -----------------

/*GET /api/purchases/suppliers
LISTA DE PROVEEDORES*/ 
const listarProveedores = async (req, res, next) => {
  try {
    const where = { active: req.query.active === 'false' ? false : true }; // por defecto solo los activos
    if (req.query.q) where.name = { [Op.iLike]: `%${req.query.q}%` }; 
    const proveedores = await Supplier.findAll({ where, order: [['name', 'ASC']] });
    return res.json({ success: true, data: proveedores });
  } catch (error) {
    next(error);
  }
};

/*POST /api/purchases/suppliers
CREA UN PROVEEDOR*/ 
const crearProveedor = async (req, res, next) => {
  try {
    const { name, nit, nrc, phone, email, address } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'El nombre del proveedor es obligatorio' });
    }
    const proveedor = await Supplier.create({ name: name.trim(), nit, nrc, phone, email, address });
    return res.status(201).json({ success: true, data: proveedor });
  } catch (error) {
    next(error);
  }
};

/*PUT /api/purchases/suppliers/:id
EDITA UN PROVEEDOR*/ 
const actualizarProveedor = async (req, res, next) => {
  try {
    const proveedor = await Supplier.findByPk(req.params.id);
    if (!proveedor) {
      return res.status(404).json({ success: false, message: 'Proveedor no encontrado' });
    }
    
    const permitidos = ['name', 'nit', 'nrc', 'phone', 'email', 'address', 'active'];// Lista blanca: solo estos campos se pueden editar.
    const cambios = {};
    for (const campo of permitidos) {
      if (req.body[campo] !== undefined) cambios[campo] = req.body[campo];
    }
    await proveedor.update(cambios);
    return res.json({ success: true, data: proveedor });
  } catch (error) {
    next(error);
  }
};

// ------------------ COMPRAS ----------------------

/*POST /api/purchases 
CREA COMPRA CON LOS DATOS NECESARIOS */ 
const crearCompra = async (req, res, next) => {
  try {
    const { // Datos del frontend; los que llevan "=" tienen un valor por defecto si no los mandan.
      supplierId,
      documentType = 'ccf',
      documentNumber,
      date = fechaHoy(),
      category = 'costo',
      paymentCondition = 'contado',
      items,
    } = req.body;

    const creditDays = paymentCondition === 'credito' ? Number(req.body.creditDays ?? 30) : 0;

    // ----- Validaciones -----
    if (!supplierId || !documentNumber || !documentNumber.trim()) {
      return res.status(400).json({ success: false, message: 'supplierId y documentNumber son obligatorios' });
    }
    if (!TIPOS_DOCUMENTO.includes(documentType) || !CONDICIONES.includes(paymentCondition) || !CATEGORIAS.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `documentType: ${TIPOS_DOCUMENTO.join('|')}, paymentCondition: ${CONDICIONES.join('|')}, category: ${CATEGORIAS.join('|')}`,
      });
    }
    if (!esFecha(date)) {
      return res.status(400).json({ success: false, message: 'date inválida, usa formato YYYY-MM-DD' });
    }
    if (Number.isNaN(creditDays) || creditDays < 0) {
      return res.status(400).json({ success: false, message: 'creditDays inválido' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'La compra debe tener al menos un insumo' });
    }
   
    for (const it of items) {
      if (!it.inventoryItemId || !(Number(it.quantity) > 0) || Number.isNaN(Number(it.unitCost)) || Number(it.unitCost) < 0) {
        return res.status(400).json({
          success: false,
          message: 'Cada ítem requiere inventoryItemId, quantity > 0 y unitCost >= 0',
        });
      }
    }

    // ----- Verificaciones contra la base de datos -----
    const proveedor = await Supplier.findByPk(supplierId);
    if (!proveedor) {
      return res.status(404).json({ success: false, message: 'Proveedor no encontrado' });
    }
   
    const duplicada = await Purchase.findOne({ where: { supplierId, documentNumber: documentNumber.trim() } }); // Evita registrar dos veces el mismo documento del mismo proveedor.
    if (duplicada) {
      return res.status(409).json({ success: false, message: 'Ya existe una compra con ese número de documento para el proveedor' });
    }
    
    const ids = [...new Set(items.map((i) => Number(i.inventoryItemId)))];// Todos los insumos deben existir (new Set quita repetidos para contar bien).
    if ((await InventoryItem.count({ where: { id: ids } })) !== ids.length) {
      return res.status(404).json({ success: false, message: 'Uno o más insumos no existen' });
    }

    // ----- Cálculo de totales -----
    
    const lineas = items.map((it) => ({// Cada linea: total = cantidad x costo unitario.
      inventoryItemId: Number(it.inventoryItemId),
      quantity: Number(it.quantity),
      unitCost: Number(it.unitCost),
      lineTotal: round2(Number(it.quantity) * Number(it.unitCost)),
    }));
    const subtotal = round2(lineas.reduce((acc, l) => acc + l.lineTotal, 0)); // suma de todas las lineas
    const iva = calculateIVA(subtotal);
    const total = round2(subtotal + iva);
    const esCredito = paymentCondition === 'credito';

    // todo se guarda junto o no se guarda nada
    const purchaseId = await sequelize.transaction(async (t) => {
      const compra = await Purchase.create(
        {
          supplierId,
          documentType,
          documentNumber: documentNumber.trim(),
          date,
          category,
          paymentCondition,
          creditDays,
          dueDate: esCredito ? sumarDias(date, creditDays) : date, // fecha limite de pago
          paymentStatus: esCredito ? 'pendiente' : 'pagada', // al contado ya queda pagada
          paidAt: esCredito ? null : new Date(),
          subtotal,
          iva,
          total,
          userId: req.user.id,
        },
        { transaction: t }
      );

      await PurchaseItem.bulkCreate(
        lineas.map((l) => ({ ...l, purchaseId: compra.id })),
        { transaction: t }
      );

      for (const l of lineas) {
        await servicioInventario.increaseStock({
          inventoryItemId: l.inventoryItemId,
          quantity: l.quantity,
          unitCost: l.unitCost,
          reason: `Compra ${documentNumber.trim()}`,
          referenceType: 'purchase',
          referenceId: compra.id,
          userId: req.user.id,
          transaction: t, 
        });
      }
      return compra.id;
    });

    const creada = await Purchase.findByPk(purchaseId, { include: incluirCompra });   // Se vuelve a consultar para devolver la compra completa con proveedor e insumos.
    return res.status(201).json({ success: true, data: creada });
  } catch (error) {
    next(error);
  }
};

/*GET /api/purchases?supplierId=&paymentStatus=&category=&from=&to=&page=&limit=
LISTA DE COMPRAS CON FILTROS*/ 
const listarCompras = async (req, res, next) => {
  try {
    const { supplierId, paymentStatus, category, from, to } = req.query;
    const { page, limit, offset } = leerPaginacion(req.query);
    const where = {};

    if (supplierId) where.supplierId = supplierId;
    if (paymentStatus) where.paymentStatus = paymentStatus;
    if (category) where.category = category;
    if ((from && !esFecha(from)) || (to && !esFecha(to))) {
      return res.status(400).json({ success: false, message: 'Fechas inválidas, usa formato YYYY-MM-DD' });
    }
   
    if (from || to) {
      where.date = {};
      if (from) where.date[Op.gte] = from;
      if (to) where.date[Op.lte] = to;
    }

    const { rows, count } = await Purchase.findAndCountAll({
      where,
      include: [{ model: Supplier, as: 'supplier', attributes: ['id', 'name'] }], 
      order: [['date', 'DESC'], ['id', 'DESC']], // mas recientes primero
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

/*GET /api/purchases/:id
DETALLE DE UNA COMPRA*/ 
const obtenerCompra = async (req, res, next) => {
  try {
    const compra = await Purchase.findByPk(req.params.id, { include: incluirCompra });
    if (!compra) {
      return res.status(404).json({ success: false, message: 'Compra no encontrada' });
    }
    return res.json({ success: true, data: compra });
  } catch (error) {
    next(error);
  }
};

/*GET /api/purchases/payables
CUENTAS POR PAGAR*/ 
const cuentasPorPagar = async (req, res, next) => {
  try {
    const pendientes = await Purchase.findAll({
      where: { paymentStatus: 'pendiente' },
      include: [{ model: Supplier, as: 'supplier', attributes: ['id', 'name', 'phone'] }],
      order: [['dueDate', 'ASC']], // las que vencen primero, arriba
    });

    const hoy = fechaHoy();
    let totalPendiente = 0;
    let totalVencido = 0;

    const data = pendientes.map((p) => {
      const datos = p.toJSON();
      const overdue = datos.dueDate < hoy; // vencida si su fecha limite ya paso
      totalPendiente += Number(datos.total);
      if (overdue) totalVencido += Number(datos.total);
      return { ...datos, overdue };
    });

    return res.json({
      success: true,
      summary: { count: data.length, totalPending: round2(totalPendiente), totalOverdue: round2(totalVencido) },
      data,
    });
  } catch (error) {
    next(error);
  }
};

/*PATCH /api/purchases/:id/pay
MARCA UNA CUENTA COMO PAGADA*/  
const pagarCompra = async (req, res, next) => {
  try {
    const compra = await Purchase.findByPk(req.params.id);
    if (!compra) {
      return res.status(404).json({ success: false, message: 'Compra no encontrada' });
    }
    if (compra.paymentStatus === 'pagada') {
      return res.status(409).json({ success: false, message: 'Esta cuenta ya está pagada' });
    }
    await compra.update({
      paymentStatus: 'pagada',
      paidAt: new Date(), // fecha y hora del pago
      paymentMethod: req.body.paymentMethod || null,
    });
    return res.json({ success: true, data: compra });
  } catch (error) {
    next(error);
  }
};



module.exports = {
  listarProveedores,
  crearProveedor,
  actualizarProveedor,
  crearCompra,
  listarCompras,
  obtenerCompra,
  cuentasPorPagar,
  pagarCompra,
};