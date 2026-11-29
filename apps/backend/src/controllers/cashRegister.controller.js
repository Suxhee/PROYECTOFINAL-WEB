const { Op } = require('sequelize'); 
const { CashRegisterSession, Sale, User } = require('../models'); // //*S*
const { round2 } = require('../utils/taxCalculations'); //*D*

const METODOS = ['efectivo', 'tarjeta', 'bitcoin', 'chivo']; //formas de pago
const ROLES_GERENCIA = ['admin', 'gerente']; //roles que pueden ver y cerrar cajas de otros usuarios *D*

//==============================================
//            FUNCIONES AUXILIARES
//==============================================

const leerPaginacion = (query) => { //calcula cuantos registros saltar
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, offset: (page - 1) * limit };
};

const calcularTotales = async (cashSessionId) => { // Suma ventas completadas de un turno de caja,por metodo de pago.*S*
  const ventas = await Sale.findAll({
    where: { cashSessionId, status: 'completada' }, 
    attributes: ['paymentMethod', 'total'],
    raw: true,
  });
 
  const totales = Object.fromEntries(METODOS.map((m) => [m, 0])); 
  for (const s of ventas) {
    if (totales[s.paymentMethod] !== undefined) totales[s.paymentMethod] += Number(s.total);
  }
  METODOS.forEach((m) => (totales[m] = round2(totales[m])));
  return { totales, salesCount: ventas.length, grandTotal: round2(METODOS.reduce((a, m) => a + totales[m], 0)) };
};

const armarVistaEnVivo = async (sesion) => { //hace la vista IRL de una caja abierta
  const { totales, salesCount, grandTotal } = await calcularTotales(sesion.id);
  const openingAmount = Number(sesion.openingAmount);
  return {
    ...sesion.toJSON(),
    live: {
      salesCount,
      salesByMethod: totales,
      grandTotal,
      expectedCash: round2(openingAmount + totales.efectivo), 
    },
  };
};

//==============================================
//                  CONTROLLERS
//==============================================

/*POST /api/cash-register/open  
ABRE LA CAJA CON EL FONDO INICIAL*/
const abrirCaja = async (req, res, next) => {
  try {
    const openingAmount = Number(req.body.openingAmount);
    if (Number.isNaN(openingAmount) || openingAmount < 0) {
      return res.status(400).json({ success: false, message: 'openingAmount debe ser un número >= 0' });
    }

    const existente = await CashRegisterSession.findOne({ where: { userId: req.user.id, status: 'abierta' } }); //un usuario no puede tener 2cajas abiertas a la vez *D*
    if (existente) {
      return res.status(409).json({ success: false, message: 'Ya tienes una caja abierta, ciérrala primero' });
    }

    const sesion = await CashRegisterSession.create({
      userId: req.user.id,
      openingAmount: round2(openingAmount),
      openedAt: new Date(),
      status: 'abierta',
    });
    return res.status(201).json({ success: true, data: sesion });
  } catch (error) {
    next(error);
  }
};

/* GET /api/cash-register/current
LA CAJA ABIERTA DEL USUARIO CON SUS TOTALES IRL*/
const cajaActual = async (req, res, next) => {
  try {
    const sesion = await CashRegisterSession.findOne({ where: { userId: req.user.id, status: 'abierta' } });
    if (!sesion) {
      return res.status(404).json({ success: false, message: 'No tienes una caja abierta' });
    }
    return res.json({ success: true, data: await armarVistaEnVivo(sesion) });
  } catch (error) {
    next(error);
  }
};

/*POST /api/cash-register/close
SOLO LO PUEDE USAR ADMIN/GERENTE PARA CERRAR LA CAJA DE OTRO USUARIO, USUARIOS SOLO LA PROPIA*/ 
const cerrarCaja = async (req, res, next) => {
  try {
    const { countedCash, countedCard = 0, countedBitcoin = 0, countedChivo = 0, notes, sessionId } = req.body;

    const contado = {
      efectivo: Number(countedCash),
      tarjeta: Number(countedCard),
      bitcoin: Number(countedBitcoin),
      chivo: Number(countedChivo),
    };
   
    if (countedCash === undefined || Object.values(contado).some((n) => Number.isNaN(n) || n < 0)) { //La plata debe ser contado y no quedar en negativo
      return res.status(400).json({
        success: false,
        message: 'countedCash es obligatorio y los montos contados deben ser números >= 0',
      });
    }

    let sesion;
    if (sessionId && ROLES_GERENCIA.includes(req.user.role)) {
      sesion = await CashRegisterSession.findByPk(sessionId);
    } else {
      sesion = await CashRegisterSession.findOne({ where: { userId: req.user.id, status: 'abierta' } });
    }
    if (!sesion) {
      return res.status(404).json({ success: false, message: 'No se encontró una caja abierta para cerrar' });
    }
    if (sesion.status !== 'abierta') {
      return res.status(409).json({ success: false, message: 'Esta caja ya fue cerrada' });
    }

    const { totales, salesCount, grandTotal } = await calcularTotales(sesion.id);//Lo que el sistema dice que debe hacer segun las ventas del turno
    const esperado = {
      efectivo: round2(Number(sesion.openingAmount) + totales.efectivo), // el efectivo incluye el fondo inicial
      tarjeta: totales.tarjeta,
      bitcoin: totales.bitcoin,
      chivo: totales.chivo,
    };

    const diferencias = {};// metodo = contado - esperado.
    let diferenciaTotal = 0;
    for (const m of METODOS) {
      diferencias[m] = round2(contado[m] - esperado[m]); // positivo = sobrante, negativo = faltante
      diferenciaTotal += diferencias[m];
    }
    diferenciaTotal = round2(diferenciaTotal);

     const closingSummary = {  // Resumen del cierre que se guarda en la BD y se devuelve al frontend.
      openingAmount: Number(sesion.openingAmount),
      salesCount,
      salesByMethod: totales,
      grandTotal,
      esperado,
      contado,
      diferencias,
    };

    await sesion.update({ //*S*
      status: 'cerrada',
      closedAt: new Date(),
      difference: diferenciaTotal,
      closingSummary, 
      notes,
    });

    return res.json({
      success: true,
      data: {
        id: sesion.id,
        balanced: Math.abs(diferenciaTotal) < 0.005, // true si queda (se tolera medio centavo por redondeo)
        diferenciaTotal,
        ...closingSummary,
      },
    });
  } catch (error) {
    next(error);
  }
};

/*GET /api/cash-register?status=&userId=&from=&to=&page=&limit=
HISTORIAL DE CAJAS*/   
const listarCajas = async (req, res, next) => {
  try {
    const { status, userId, from, to } = req.query;
    const { page, limit, offset } = leerPaginacion(req.query);
    const where = {};

    if (status) where.status = status;
    if (!ROLES_GERENCIA.includes(req.user.role)) where.userId = req.user.id;
    else if (userId) where.userId = userId;

    if (from || to) {
      where.openedAt = {};
      if (from) where.openedAt[Op.gte] = new Date(`${from}T00:00:00`);
      if (to) where.openedAt[Op.lte] = new Date(`${to}T23:59:59.999`);
    }

    const { rows, count } = await CashRegisterSession.findAndCountAll({
      where,
      include: [{ model: User, as: 'user', attributes: ['id', 'name'] }], //*S* 
      order: [['openedAt', 'DESC']],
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

/*GET /api/cash-register/:id
DETALLE DE UNA CAJA (ESTA ABIERTA Y SE VEN DETALLES IRL)*/  
const obtenerCaja = async (req, res, next) => {
  try {
    const sesion = await CashRegisterSession.findByPk(req.params.id, {
      include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
    });
    if (!sesion) {
      return res.status(404).json({ success: false, message: 'Caja no encontrada' });
    }
    
    if (!ROLES_GERENCIA.includes(req.user.role) && sesion.userId !== req.user.id) {// Un cajero no puede ver la caja de otro.
      return res.status(403).json({ success: false, message: 'No tienes acceso a esta caja' });
    }

    const data = sesion.status === 'abierta' ? await armarVistaEnVivo(sesion) : sesion;
    return res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

/*GET /api/cash-register/status 
AVISA SI EL USUARIO TIENE CAJA ABIERTA*/  
const estadoCaja = async (req, res, next) => {
  try {
    const sesion = await CashRegisterSession.findOne({ where: { userId: req.user.id, status: 'abierta' } });
    if (!sesion) {
      return res.json({ success: true, data: { isOpen: false, session: null } }); // sin caja abierta
    }
    return res.json({ success: true, data: { isOpen: true, session: await armarVistaEnVivo(sesion) } });
  } catch (error) {
    next(error);
  }
};


module.exports = { abrirCaja, cajaActual, estadoCaja, cerrarCaja, listarCajas, obtenerCaja };
