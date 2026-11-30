const { query, one, id, amount, ok, fail, text } = require('../services/sql');

const suppliers = `SELECT id_proveedor AS id,[compañia] AS name,
  nombre_contacto AS contact,correo AS email,numero_telefonico AS phone,
  direccion AS address,activo AS active
  FROM compras.proveedor`;
const purchases = `SELECT c.id_compra_inventario AS id,c.id_proveedor AS supplierId,
  p.[compañia] AS supplierName,c.id_sucursal AS branchId,
  c.numero_factura AS documentNumber,c.tipo_documento AS documentType,
  c.categoria AS category,CONVERT(varchar(10), c.fecha_compra, 23) AS date,c.subtotal,c.iva,c.total,
  CASE WHEN c.credito=1 THEN 'credito' ELSE 'contado' END AS paymentCondition,
  CASE WHEN f.pagada=1 THEN 'pagada' ELSE 'pendiente' END AS paymentStatus,
  CONVERT(varchar(10), f.fecha_limite, 23) AS dueDate,c.estado AS state,
  CASE WHEN f.id_factura IS NULL THEN NULL
       ELSE compras.fn_saldo_factura_compra(f.id_factura) END AS balanceDue
  FROM compras.compra_inventario c
  JOIN compras.proveedor p ON p.id_proveedor=c.id_proveedor
  LEFT JOIN compras.factura_compra f ON f.id_compra_inventario=c.id_compra_inventario
  WHERE c.id_sucursal=$branch`;
const mappedPurchase = ({ supplierName, ...purchase }) => ({
  ...purchase,
  supplier: { name: supplierName },
});

const listarProveedores = async (req, res) => {
  const active = req.query.active;
  if (active !== undefined && !['true', 'false'].includes(active)) {
    fail(400, 'Filtro active inválido.');
  }
  const rows = await query(
    `${suppliers}${active === undefined ? '' : ' WHERE activo=$active'} ORDER BY [compañia]`,
    active === undefined ? {} : { active: active === 'true' ? 1 : 0 },
  );
  return ok(res, rows);
};

async function guardarProveedor(req, res, updating = false) {
  const body = req.body ?? {};
  const supplierId = updating ? id(req.params.id) : null;
  const active = body.active ?? true;
  if (typeof active !== 'boolean') fail(400, 'Estado de proveedor inválido.');
  const params = {
    uid: req.user.id,
    branch: req.user.branchId,
    supplier: supplierId,
    company: text(body.name, 'Compañía', 50),
    contact: text(body.contact, 'Nombre del contacto', 50),
    email: text(body.email, 'Correo', 50).toLowerCase(),
    phone: body.phone == null || body.phone === ''
      ? null
      : text(body.phone, 'Teléfono', 20),
    address: body.address == null || body.address === ''
      ? null
      : text(body.address, 'Dirección', 100),
    active: active ? 1 : 0,
  };
  const result = await one(
    `EXEC compras.sp_api_guardar_proveedor
      @uid=$uid,@branch=$branch,@supplier=$supplier,@compania=$company,
      @contacto=$contact,@correo=$email,@telefono=$phone,@direccion=$address,@activo=$active`,
    params,
  );
  const savedId = result?.id_proveedor ?? supplierId;
  const supplier = await one(`${suppliers} WHERE id_proveedor=$id`, { id: savedId });
  return ok(res, supplier, updating ? 200 : 201);
}

const crearProveedor = (req, res) => guardarProveedor(req, res);
const actualizarProveedor = (req, res) => guardarProveedor(req, res, true);

function fechaValida(value, name) {
  const parsed = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : null;
  if (!parsed || !Number.isFinite(parsed.getTime()) || parsed.getUTCFullYear() < 1 ||
      parsed.toISOString().slice(0, 10) !== value) {
    fail(400, `${name} no válida.`);
  }
  return value;
}

function prepararItems(value) {
  if (!Array.isArray(value) || value.length === 0) fail(400, 'Agrega al menos un insumo a la compra.');
  const seen = new Set();
  return value.map(item => {
    const inventoryItemId = id(item?.inventoryItemId, 'Insumo');
    const quantityPackages = Number(item?.quantityPackages);
    const unitsPerPackage = Number(item?.unitsPerPackage);
    const packageCost = amount(item?.packageCost, 'Costo del paquete');
    if (!Number.isSafeInteger(quantityPackages) || quantityPackages <= 0 ||
        !Number.isSafeInteger(unitsPerPackage) || unitsPerPackage <= 0 || packageCost <= 0) {
      fail(400, 'Cantidad, unidades y costo del paquete deben ser positivos y válidos.');
    }
    if (seen.has(inventoryItemId)) fail(400, 'No se permiten insumos duplicados.');
    seen.add(inventoryItemId);
    return { inventoryItemId, quantityPackages, unitsPerPackage, packageCost };
  });
}

async function detalleCompra(branch, purchaseId) {
  const row = await one(`${purchases} AND c.id_compra_inventario=$purchaseId`, { branch, purchaseId });
  if (!row) fail(404, 'Compra no encontrada.');
  const items = await query(
    `SELECT id_insumo AS inventoryItemId,cantidad_paquete AS quantityPackages,
      unidades_paquete AS unitsPerPackage,costo_paquete AS packageCost,
      cantidad_paquete*unidades_paquete AS quantity,
      costo_paquete/NULLIF(unidades_paquete,0) AS unitCost,
      cantidad_paquete*costo_paquete AS lineTotal
     FROM compras.detalle_compra WHERE id_compra_inventario=$purchaseId`,
    { purchaseId },
  );
  return { ...mappedPurchase(row), items };
}

async function listarCompras(req, res) {
  const page = Math.max(1, Math.min(100000, parseInt(req.query.page, 10) || 1));
  const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
  const branch = req.user.branchId;
  const { total } = await one(
    'SELECT COUNT(*) AS total FROM compras.compra_inventario WHERE id_sucursal=$branch',
    { branch },
  );
  const rows = await query(
    `${purchases} ORDER BY c.id_compra_inventario DESC OFFSET $offset ROWS FETCH NEXT $limit ROWS ONLY`,
    { branch, offset: (page - 1) * limit, limit },
  );
  const count = Number(total);
  return res.json({
    success: true,
    data: rows.map(mappedPurchase),
    pagination: { page, limit, total: count, pages: Math.ceil(count / limit) },
  });
}

const obtenerCompra = async (req, res) =>
  ok(res, await detalleCompra(req.user.branchId, id(req.params.id)));

const cuentasPorPagar = async (req, res) => {
  const rows = await query(
    `${purchases} AND c.credito=1 AND f.pagada=0 ORDER BY f.fecha_limite`,
    { branch: req.user.branchId },
  );
  return ok(res, rows.map(mappedPurchase));
};

async function crearCompra(req, res) {
  const body = req.body ?? {};
  const supplierId = id(body.supplierId, 'Proveedor');
  const date = fechaValida(body.date, 'Fecha de compra');
  const documentNumber = text(body.documentNumber, 'Número de factura', 50);
  const documentType = body.documentType;
  const category = body.category;
  const paymentCondition = body.paymentCondition;
  if (!['factura', 'ccf'].includes(documentType) || !['costo', 'gasto'].includes(category)) {
    fail(400, 'El tipo o categoría de compra no es válido.');
  }
  if (!['credito', 'contado'].includes(paymentCondition)) fail(400, 'Condición de pago inválida.');
  const creditDays = paymentCondition === 'credito' ? Number(body.creditDays) : 0;
  if (!Number.isSafeInteger(creditDays) || creditDays < 0 || creditDays > 3650) {
    fail(400, 'Los días de crédito no son válidos.');
  }
  let dueDate = null;
  if (paymentCondition === 'credito') {
    const dueDateValue = new Date(Date.parse(`${date}T00:00:00Z`) + creditDays * 86400000);
    if (!Number.isFinite(dueDateValue.getTime()) || dueDateValue.getUTCFullYear() > 9999) {
      fail(400, 'La fecha límite de pago no es válida.');
    }
    dueDate = dueDateValue.toISOString().slice(0, 10);
  }
  const paymentMethods = {
    efectivo: 'EFECTIVO',
    transferencia: 'TRANSFERENCIA',
    tarjeta: 'TARJETA',
    cheque: 'CHEQUE',
  };
  const paymentMethod = paymentCondition === 'contado'
    ? paymentMethods[body.paymentMethod]
    : null;
  if (paymentCondition === 'contado' && !paymentMethod) fail(400, 'Medio de pago de contado inválido.');
  const items = prepararItems(body.items);

  const result = await one(
    `EXEC compras.sp_api_registrar_compra
      @uid=$uid,@branch=$branch,@supplier=$supplier,@fecha=$date,
      @numero_factura=$documentNumber,@tipo_documento=$documentType,
      @categoria=$category,@credito=$credit,@detalle_json=$items,
      @fecha_limite=$dueDate,@metodo_pago=$paymentMethod`,
    {
      uid: req.user.id,
      branch: req.user.branchId,
      supplier: supplierId,
      date,
      documentNumber,
      documentType,
      category,
      credit: paymentCondition === 'credito' ? 1 : 0,
      items: JSON.stringify(items),
      dueDate,
      paymentMethod,
    },
  );
  const savedId = result?.id_compra_inventario;
  if (!savedId) fail(500, 'No se obtuvo el identificador de la compra registrada.');
  return ok(res, await detalleCompra(req.user.branchId, savedId), 201);
}

async function pagarCompra(req, res) {
  const body = req.body ?? {};
  const purchaseId = id(req.params.id);
  const branch = req.user.branchId;
  const invoice = await one(
    `SELECT f.id_factura AS id,compras.fn_saldo_factura_compra(f.id_factura) AS saldo
     FROM compras.factura_compra f
     JOIN compras.compra_inventario c ON c.id_compra_inventario=f.id_compra_inventario
     WHERE c.id_compra_inventario=$purchaseId AND c.id_sucursal=$branch AND c.credito=1`,
    { purchaseId, branch },
  );
  if (!invoice) fail(404, 'Factura de crédito no encontrada.');
  const method = {
    efectivo: 'EFECTIVO',
    transferencia: 'TRANSFERENCIA',
    tarjeta: 'TARJETA',
    cheque: 'CHEQUE',
  }[body.paymentMethod];
  if (!method) fail(400, 'Medio de pago inválido.');
  const payment = amount(body.amount ?? invoice.saldo, 'Monto del pago');
  if (payment <= 0) fail(400, 'El monto del pago debe ser mayor que cero.');
  await query(
    `EXEC compras.sp_registrar_pago_proveedor
      @id_usuario=$uid,@id_factura=$invoice,@monto=$payment,@metodo_pago=$method`,
    { uid: req.user.id, invoice: invoice.id, payment, method },
  );
  return ok(res, await detalleCompra(branch, purchaseId));
}

module.exports = {
  listarProveedores,
  crearProveedor,
  actualizarProveedor,
  listarCompras,
  obtenerCompra,
  cuentasPorPagar,
  crearCompra,
  pagarCompra,
};
