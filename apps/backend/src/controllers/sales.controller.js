
const { Op } = require('sequelize');
const { Sale, SaleItem, Product, CashRegisterSession, User } = require('../models/index.model');
const servicioVentas = require('../services/sales.service');
const { round2 } = require('../utils/taxCalculations');

const TIPOS_DOCUMENTO = ['factura', 'ccf'];// documento permitidos: factura (consumidor final) o CCF (crédito fiscal).

const METODOS_PAGO = ['efectivo', 'tarjeta', 'bitcoin', 'chivo'];// Formas de pago que acepta el restaurante.


//==============================================
//            FUNCIONES AUXILIARES
//==============================================

const leerPaginacion = (query) => { // calcula cuantos registros saltar.
  const page = Math.max(parseInt(query.page, 10) || 1, 1); // page MIN: 1
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100); //  1-100 por page
  return { page, limit, offset: (page - 1) * limit };
};

const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());// Revisa que un texto sea una fecha valida con formato AAAA-MM-DD.

const fechaHoy = () => {  // Devuelve la fecha de hoy como texto AAAA-MM-DD.
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0'); // los meses empiezan en 0, por eso +1
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

const incluirVenta = [
  { model: SaleItem, as: 'items', include: [{ model: Product, as: 'product' }] }, 
  { model: User, as: 'user', attributes: ['id', 'name', 'role'] }, 
];

//==============================================
//                 CONTROLLERS
//==============================================

/*POST /api/sales
REGISTRA UNA VENTA NUEVA*/ 
const crearVenta = async (req, res, next) => {
  try {

    const { items, docType = 'factura', paymentMethod, customer = {}, notes } = req.body;    // Datos que manda el frontend.

    if (!Array.isArray(items) || items.length === 0) {   // La venta necesita al menos un producto.
      return res.status(400).json({ success: false, message: 'La venta debe incluir al menos un producto' });
    }
   
    for (const articulo of items) {   // Cada producto debe traer su id y una cantidad entera mayor a 0.
      const cantidad = Number(articulo.quantity);
      if (!articulo.productId || !Number.isInteger(cantidad) || cantidad <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Cada ítem requiere productId y quantity (entero mayor a 0)',
        });
      }
    }
   
    if (!TIPOS_DOCUMENTO.includes(docType)) {
      return res.status(400).json({ success: false, message: `docType debe ser: ${TIPOS_DOCUMENTO.join(', ')}` });
    }
    if (!METODOS_PAGO.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: `paymentMethod debe ser: ${METODOS_PAGO.join(', ')}` });
    }
   
    if (docType === 'ccf' && (!customer.name || !customer.nit || !customer.nrc)) {
      return res.status(400).json({
        success: false,
        message: 'El Comprobante de Crédito Fiscal requiere customer.name, customer.nit y customer.nrc',
      });
    }

  
    const sesion = await CashRegisterSession.findOne({
      where: { userId: req.user.id, status: 'abierta' },
    });
    if (!sesion) {
      return res.status(400).json({ success: false, message: 'Debes abrir caja antes de registrar ventas' });
    }

    const venta = await servicioVentas.createSale({   // totales, IVA, correlativo y descuento de inventario.
      items: items.map((i) => ({ productId: Number(i.productId), quantity: Number(i.quantity) })),
      docType,
      paymentMethod,
      customer,
      notes,
      userId: req.user.id,
      cashSessionId: sesion.id,
    });

    return res.status(201).json({ success: true, data: venta });
  } catch (error) {
    next(error); // pasa el error al manejador global
  }
};

/*GET /api/sales?page=&limit=&from=&to=&docType=&status=&paymentMethod=
LISTA VENTAS CON FILTROS*/ 
const listarVentas = async (req, res, next) => {
  try {
    const { from, to, docType, status, paymentMethod } = req.query; // filtros opcionales de la URL
    const { page, limit, offset } = leerPaginacion(req.query);
    const where = {}; // condiciones del filtro

    if ((from && !esFecha(from)) || (to && !esFecha(to))) {
      return res.status(400).json({ success: false, message: 'Fechas inválidas, usa formato YYYY-MM-DD' });
    }
   
    if (from || to) {   // Filtro por rango de fechas
      where.createdAt = {};
      if (from) where.createdAt[Op.gte] = new Date(`${from}T00:00:00`); // gte = mayor o igual
      if (to) where.createdAt[Op.lte] = new Date(`${to}T23:59:59.999`); // lte = menor o igual
    }
    if (docType) where.docType = docType;
    if (status) where.status = status;
    if (paymentMethod) where.paymentMethod = paymentMethod;
   
    if (req.user.role === 'cajero') where.userId = req.user.id; // Un cajero solo ve sus propias ventas. admin y gerente ven todas.

    const { rows, count } = await Sale.findAndCountAll({
      where,
      include: [{ model: User, as: 'user', attributes: ['id', 'name'] }], 
      order: [['createdAt', 'DESC']], // las mas recientes primero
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

/*GET /api/sales/:id
DETALLE DE UNA VENTA*/ 
const obtenerVenta = async (req, res, next) => {
  try {
    const venta = await Sale.findByPk(req.params.id, { include: incluirVenta });
    if (!venta) {
      return res.status(404).json({ success: false, message: 'Venta no encontrada' });
    }

    if (req.user.role === 'cajero' && venta.userId !== req.user.id) {     // Un cajero no puede ver ventas de otro cajero.
      return res.status(403).json({ success: false, message: 'No tienes acceso a esta venta' });
    }
    return res.json({ success: true, data: venta });
  } catch (error) {
    next(error);
  }
};

/*PATCH /api/sales/:id/void
ANULA UNA VENTA (SOLO ADMIN/GERENTE)*/ 
const anularVenta = async (req, res, next) => {
  try {
    const { reason } = req.body; // motivo de la anulacion
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'Debes indicar el motivo de la anulación' });
    }

    const venta = await Sale.findByPk(req.params.id);
    if (!venta) {
      return res.status(404).json({ success: false, message: 'Venta no encontrada' });
    }
    if (venta.status === 'anulada') {
      return res.status(409).json({ success: false, message: 'La venta ya está anulada' });
    }

    const anulada = await servicioVentas.voidSale(venta.id, { userId: req.user.id, reason: reason.trim() });  // El service devuelve el stock al inventario y marca la venta como anulada.
    return res.json({ success: true, data: anulada });
  } catch (error) {
    next(error);
  }
};

/*GET /api/sales/summary/daily?date=YYYY-MM-DD
TOTALES DE VENTA DE UN DIA*/   
const resumenDiario = async (req, res, next) => {
  try {
    const date = req.query.date || fechaHoy(); // si no mandan fecha, usamos hoy
    if (!esFecha(date)) {
      return res.status(400).json({ success: false, message: 'Fecha inválida, usa formato YYYY-MM-DD' });
    }

    const where = {   // Solo cuentan las ventas completadas (no anuladas) de ese dia.
      status: 'completada',
      createdAt: { [Op.between]: [new Date(`${date}T00:00:00`), new Date(`${date}T23:59:59.999`)] },
    };
    if (req.user.role === 'cajero') where.userId = req.user.id; // el cajero solo ve lo suyo

    const ventas = await Sale.findAll({
      where,
      attributes: ['id', 'docType', 'paymentMethod', 'subtotal', 'iva', 'total'],
      raw: true,  // lo hace mas rapido.
    });

    const resumen = { date, salesCount: ventas.length, subtotal: 0, iva: 0, total: 0, byPaymentMethod: {}, byDocType: {} }; // Estructura del resumen que se devuelve al frontend.
    const sumar = (obj, key, amount) => {  // Suma un monto dentro de un grupo.
      obj[key] = (obj[key] || 0) + amount;
    };

    for (const s of ventas) { // Recorremos cada venta acumulando totales generales y por grupo.
      resumen.subtotal += Number(s.subtotal);
      resumen.iva += Number(s.iva);
      resumen.total += Number(s.total);
      sumar(resumen.byPaymentMethod, s.paymentMethod, Number(s.total));
      sumar(resumen.byDocType, s.docType, Number(s.total));
    }

    resumen.subtotal = round2(resumen.subtotal);  // Redondeamos todo a 2 decimales al final.
    resumen.iva = round2(resumen.iva);
    resumen.total = round2(resumen.total);
    Object.keys(resumen.byPaymentMethod).forEach((k) => (resumen.byPaymentMethod[k] = round2(resumen.byPaymentMethod[k])));
    Object.keys(resumen.byDocType).forEach((k) => (resumen.byDocType[k] = round2(resumen.byDocType[k])));

    return res.json({ success: true, data: resumen });
  } catch (error) {
    next(error);
  }
};


module.exports = { crearVenta, listarVentas, obtenerVenta, anularVenta, resumenDiario };
