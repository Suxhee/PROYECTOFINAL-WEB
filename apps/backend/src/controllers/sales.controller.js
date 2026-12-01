const { query, one, id, amount, ok, paged, fail, text } = require('../services/sql');
const { parsePagination } = require('../utils/pagination');

const sales = `SELECT p.id_pedido AS id,p.fecha AS date,p.total,p.estado AS status,
  p.id_sucursal AS branchId,f.id_factura_pedido AS invoiceId,f.correlativo,
  f.sub_total AS subtotal,f.iva,f.total AS invoiceTotal,
  f.tipo_documento AS documentType,f.pagada AS paid
  FROM ventas.pedido p
  LEFT JOIN ventas.factura_pedido f ON f.id_pedido=p.id_pedido
  WHERE p.id_sucursal=$branch`;

async function listarVentas(req, res) {
  const pagination = parsePagination(req.query);
  const params = {
    branch: req.user.branchId,
    offset: pagination.offset,
    limit: pagination.limit,
  };
  const count = await one(
    'SELECT COUNT(*) AS total FROM ventas.pedido WHERE id_sucursal=$branch',
    { branch: req.user.branchId },
  );
  const rows = await query(
    `${sales} ORDER BY p.fecha DESC,p.id_pedido DESC
     OFFSET $offset ROWS FETCH NEXT $limit ROWS ONLY`,
    params,
  );
  return paged(res, rows, pagination, Number(count?.total ?? 0));
}

const obtenerVenta = async (req, res) => {
  const saleId = id(req.params.id);
  const row = await one(`${sales} AND p.id_pedido=$saleId`, {
    branch: req.user.branchId,
    saleId,
  });
  if (!row) fail(404, 'Venta no encontrada.');
  const items = await query(
    `SELECT dp.id_producto AS productId,p.nombre AS name,
      dp.cantidad AS quantity,dp.precio_unitario AS unitPrice
     FROM ventas.detalle_pedido dp
     JOIN catalogo.producto p ON p.id_producto=dp.id_producto
     WHERE dp.id_pedido=$saleId`,
    { saleId },
  );
  return ok(res, { ...row, items });
};

const resumenDiario = async (req, res) =>
  ok(res, await one(
    `SELECT COUNT(*) AS count,COALESCE(SUM(f.total),0) AS total
     FROM ventas.factura_pedido f
     JOIN ventas.pedido p ON p.id_pedido=f.id_pedido
     WHERE p.id_sucursal=$branch AND f.pagada=1
       AND CONVERT(date,f.fecha_emision)=CONVERT(date,SYSDATETIME())`,
    { branch: req.user.branchId },
  ));

function prepararDetalle(value) {
  if (!Array.isArray(value) || value.length === 0) fail(400, 'La venta debe incluir al menos un producto.');
  return value.map(item => ({
    productId: id(item?.productId ?? item?.productoId, 'Producto'),
    quantity: (() => {
      const quantity = Number(item?.quantity ?? item?.cantidad);
      if (!Number.isSafeInteger(quantity) || quantity <= 0) {
        fail(400, 'La cantidad de productos debe ser un entero positivo.');
      }
      return quantity;
    })(),
  }));
}

function prepararCliente(tipoDocumento, cliente) {
  if (tipoDocumento !== 'CCF' && tipoDocumento !== 'FCF') fail(400, 'Tipo de comprobante inválido.');
  if (cliente == null) {
    if (tipoDocumento === 'CCF') fail(400, 'El crédito fiscal requiere datos del cliente.');
    return null;
  }
  if (typeof cliente !== 'object' || Array.isArray(cliente)) fail(400, 'Los datos del cliente no son válidos.');
  const clean = {
    razonSocial: text(cliente.razonSocial, 'Razón social', 120),
  };
  if (tipoDocumento === 'CCF') {
    clean.nit = text(cliente.nit, 'NIT', 20);
    clean.nrc = text(cliente.nrc, 'NRC', 20);
    clean.giro = text(cliente.giro, 'Giro', 100);
    clean.direccion = text(cliente.direccion, 'Dirección', 200);
  }
  const serialized = JSON.stringify(clean);
  if (serialized.length > 1000) fail(400, 'Los datos del cliente exceden el límite permitido.');
  return { clean, serialized };
}

async function crearVenta(req, res) {
  const body = req.body ?? {};
  const methods = { efectivo: 'EFECTIVO', tarjeta: 'TARJETA', digital: 'DIGITAL' };
  const paymentMethod = methods[body.metodoPago ?? body.paymentMethod];
  if (!paymentMethod) fail(400, 'Método de pago inválido.');
  const documentType = (body.tipoComprobante ?? body.documentType) === 'CF'
    ? 'FCF'
    : body.tipoComprobante ?? body.documentType;
  const cliente = prepararCliente(documentType, body.cliente ?? body.customer);
  const turnId = id(body.turnoId ?? body.turnId, 'Turno');
  const items = prepararDetalle(body.items ?? body.productos);
  const idempotencyKey = text(body.idempotencyKey, 'Clave de venta', 64);
  const reference = paymentMethod === 'EFECTIVO'
    ? null
    : text(body.referencia ?? body.reference, 'Referencia', 100);
  const received = paymentMethod === 'EFECTIVO'
    ? amount(body.montoRecibido ?? body.amountReceived, 'Efectivo recibido')
    : null;
  if (paymentMethod === 'EFECTIVO' && received <= 0) fail(400, 'El efectivo recibido debe ser mayor que cero.');
  const orderType = body.tipoPedido ?? 'LOCAL';
  if (!['LOCAL', 'DOMICILIO', 'LLEVAR'].includes(orderType)) fail(400, 'Tipo de pedido inválido.');

  const requestPayload = {
    branchId: req.user.branchId,
    turnId,
    orderType,
    documentType,
    customer: cliente?.clean ?? null,
    paymentMethod,
    reference,
    amountReceived: received,
    items,
  };
  const row = await one(
    `EXEC ventas.sp_api_registrar_venta
      @id_usuario=$uid,@id_sucursal=$branch,@id_turno=$turnId,
      @tipo_pedido=$orderType,@tipo_documento=$documentType,
      @cliente_json=$customer,@metodo_pago=$paymentMethod,
      @referencia=$reference,@clave_idempotencia=$idempotencyKey,
      @detalle_json=$items,@solicitud_json=$requestPayload,
      @monto_recibido=$received`,
    {
      uid: req.user.id,
      branch: req.user.branchId,
      turnId,
      orderType,
      documentType,
      customer: cliente?.serialized ?? null,
      paymentMethod,
      reference,
      idempotencyKey,
      items: JSON.stringify(items),
      requestPayload: JSON.stringify(requestPayload),
      received,
    },
  );
  if (!row?.id_factura_pedido) fail(500, 'No se obtuvo la factura registrada.');

  const details = await query(
    `SELECT dp.id_producto AS productId,p.nombre AS name,
      dp.cantidad AS quantity,dp.precio_unitario AS price
     FROM ventas.detalle_pedido dp
     JOIN catalogo.producto p ON p.id_producto=dp.id_producto
     WHERE dp.id_pedido=$saleId`,
    { saleId: row.id_pedido },
  );
  let customer = null;
  if (row.clienteJson) customer = JSON.parse(row.clienteJson);
  return ok(res, {
    id: row.id_factura_pedido,
    orderId: row.id_pedido,
    correlativo: row.correlativo,
    fecha: row.fecha,
    productos: details.map(item => ({
      productoId: item.productId,
      nombre: item.name,
      cantidad: Number(item.quantity),
      precio: Number(item.price),
    })),
    subtotal: Number(row.subtotal),
    iva: Number(row.iva),
    total: Number(row.total),
    pago: {
      tipoComprobante: row.tipoDocumento === 'CCF' ? 'CCF' : 'CF',
      metodoPago: String(row.metodoPago).toLowerCase(),
      cliente: customer,
      montoRecibido: Number(row.montoRecibido ?? row.montoPagado),
      cambio: Number(row.cambio ?? 0),
      referencia: row.referencia,
    },
  }, 201);
}

async function anularVenta(req, res) {
  const saleId = id(req.params.id);
  const row = await one(`${sales} AND p.id_pedido=$saleId`, {
    branch: req.user.branchId,
    saleId,
  });
  if (!row) fail(404, 'Venta no encontrada.');
  if (row.status !== 'PENDIENTE') {
    fail(409, 'Solo se pueden anular pedidos pendientes sin factura.');
  }
  try {
    await query('EXEC ventas.sp_cancelar_pedido @id_usuario=$uid,@id_pedido=$saleId', {
      uid: req.user.id,
      saleId,
    });
  } catch (error) {
    const number = error.original?.number ?? error.parent?.number;
    if (number === 53011 || number === 53012) fail(409, 'El pedido ya no se puede anular.');
    throw error;
  }
  return ok(res, { id: saleId, status: 'CANCELADO' });
}

module.exports = {
  listarVentas,
  obtenerVenta,
  resumenDiario,
  crearVenta,
  anularVenta,
};
