const { createHash } = require('node:crypto');
const { query, fail, id } = require('./sql');

// Los procedimientos internos participan en la transacción exterior.
const checkoutSql = `
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @orderId INT, @invoiceId INT, @lockResult INT, @total DECIMAL(14,2);
DECLARE @detail ventas.tt_detalle_pedido;
INSERT INTO @detail (id_producto, cantidad)
SELECT productId, quantity FROM OPENJSON($items)
WITH (productId INT, quantity INT);

BEGIN TRY
  BEGIN TRANSACTION;
  EXEC @lockResult = sys.sp_getapplock
    @Resource=$lockKey, @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000;
  IF @lockResult < 0 THROW 53500, 'No se pudo confirmar la venta.', 1;

  SELECT @invoiceId=f.id_factura_pedido
  FROM ventas.factura_pedido f
  JOIN ventas.pedido p ON p.id_pedido=f.id_pedido
  WHERE f.clave_idempotencia=$key AND f.solicitud_hash=$digest
    AND f.usuario_id=$uid AND p.id_sucursal=$branch AND f.pagada=1
    AND p.estado='ENTREGADO'
    AND EXISTS (SELECT 1 FROM caja.pago_caja pay
      WHERE pay.id_factura_pedido=f.id_factura_pedido AND pay.id_turno=$shift);

  IF @invoiceId IS NULL
  BEGIN
    IF EXISTS (SELECT 1 FROM ventas.factura_pedido WHERE clave_idempotencia=$key)
      THROW 53501, 'Clave de cobro usada en otra solicitud.', 1;
    IF NOT EXISTS (
      SELECT 1 FROM caja.turno_caja t WITH (UPDLOCK, HOLDLOCK)
      JOIN caja.caja c ON c.id_caja=t.id_caja
      WHERE t.id_turno=$shift AND t.id_empleado=$employee
        AND t.fecha_cierre IS NULL AND c.id_sucursal=$branch
    ) THROW 53502, 'El turno propio ya no está abierto.', 1;
    IF EXISTS (SELECT 1 FROM @detail d JOIN catalogo.producto p WITH (HOLDLOCK)
      ON p.id_producto=d.id_producto WHERE p.tipo_producto='REVENTA')
      THROW 53503, 'No existe un vínculo de inventario para el producto de reventa.', 1;
    IF EXISTS (
      SELECT 1 FROM @detail d JOIN catalogo.producto p WITH (HOLDLOCK)
        ON p.id_producto=d.id_producto
      WHERE p.tipo_producto='ELABORADO' AND (
        (SELECT COUNT(*) FROM catalogo.receta r WITH (HOLDLOCK)
          WHERE r.id_producto=p.id_producto AND r.receta_disponible=1) <> 1
        OR NOT EXISTS (SELECT 1 FROM catalogo.receta r WITH (HOLDLOCK)
          JOIN catalogo.detalle_receta dr WITH (HOLDLOCK) ON dr.id_receta=r.id_receta
          WHERE r.id_producto=p.id_producto AND r.receta_disponible=1)
      )
    ) THROW 53505, 'El producto requiere una receta disponible con ingredientes.', 1;

    EXEC ventas.sp_registrar_pedido @id_usuario=$uid, @id_sucursal=$branch,
      @tipo_pedido='LOCAL', @detalle=@detail, @id_pedido=@orderId OUTPUT;
    SELECT @total=total FROM ventas.pedido WHERE id_pedido=@orderId;
    IF @total <> CONVERT(DECIMAL(14,2), $expectedTotal)
      THROW 53504, 'El total ha cambiado.', 1;
    EXEC ventas.sp_facturar_pedido @id_usuario=$uid, @id_pedido=@orderId,
      @tipo_documento=$document, @cliente_json=$customer, @clave_idempotencia=$key,
      @solicitud_hash=$digest, @id_factura_pedido=@invoiceId OUTPUT;
    EXEC ventas.sp_entregar_pedido @id_usuario=$uid, @id_pedido=@orderId;
    EXEC caja.sp_registrar_pago_caja @id_usuario=$uid, @id_turno=$shift,
      @id_factura_pedido=@invoiceId, @metodo_pago=$method, @monto=@total;
  END;
  COMMIT TRANSACTION;

  SELECT f.id_pedido AS saleId, f.id_factura_pedido AS invoiceId, f.correlativo,
         f.sub_total AS subtotal, f.iva, f.total
  FROM ventas.factura_pedido f WHERE f.id_factura_pedido=@invoiceId;
  SELECT d.id_producto AS productoId, d.precio_unitario AS precio,
         d.cantidad, p.nombre
  FROM ventas.detalle_pedido d
  JOIN ventas.factura_pedido f ON f.id_pedido=d.id_pedido
  JOIN catalogo.producto p ON p.id_producto=d.id_producto
  WHERE f.id_factura_pedido=@invoiceId ORDER BY d.id_producto;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;`;

async function checkout(body, user) {
  const shift = id(body.turnoId, 'Turno');
  if (typeof body.clave !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.clave)) {
    fail(400, 'Clave de cobro inválida.');
  }
  if (!Array.isArray(body.productos) || body.productos.length < 1 || body.productos.length > 100) {
    fail(400, 'Incluye entre 1 y 100 productos en la venta.');
  }
  const items = body.productos.map(item => ({
    productId: id(item?.id, 'Producto'),
    quantity: id(item?.cantidad, 'Cantidad'),
  })).sort((a, b) => a.productId - b.productId);
  if (items.some(item => item.quantity > 1000) || new Set(items.map(item => item.productId)).size !== items.length) {
    fail(400, 'Las cantidades deben ser de hasta 1000 unidades y cada producto debe aparecer una sola vez.');
  }
  const payment = body.pago;
  const document = { CF: 'FCF', CCF: 'CCF' }[payment?.tipoComprobante];
  const method = { efectivo: 'EFECTIVO', tarjeta: 'TARJETA', digital: 'DIGITAL' }[payment?.metodoPago];
  const total = payment?.total;
  if (typeof document !== 'string' || typeof method !== 'string' ||
      !Number.isFinite(total) || total <= 0 || total >= 1e12 || Number(total.toFixed(2)) !== total) {
    fail(400, 'Revisa el tipo de comprobante, método de pago y total.');
  }
  if (method === 'EFECTIVO' && (!Number.isFinite(payment.montoRecibido) || payment.montoRecibido < total)) {
    fail(400, 'El efectivo recibido es insuficiente.');
  }
  if (method !== 'EFECTIVO' && (typeof payment.referencia !== 'string' ||
      !payment.referencia.trim() || payment.referencia.length > 100)) {
    fail(400, 'Ingresa una referencia de pago válida.');
  }
  const customer = payment.cliente;
  const fields = document === 'CCF' ? ['razonSocial', 'nit', 'nrc', 'giro', 'direccion'] : ['razonSocial'];
  if (document === 'CCF' && !fields.every(field => typeof customer?.[field] === 'string' && customer[field].trim())) {
    fail(400, 'Completa los datos del crédito fiscal.');
  }
  const customerJson = fields.every(field => typeof customer?.[field] === 'string' && customer[field].trim())
    ? JSON.stringify(Object.fromEntries(fields.map(field => [field, customer[field].trim()])))
    : null;
  if (customerJson?.length > 1000) fail(400, 'Los datos del cliente superan la longitud permitida.');

  const key = body.clave.toLowerCase();
  const digest = createHash('sha256').update(JSON.stringify({
    shift, items, document, method, total, customerJson,
    recibido: payment.montoRecibido, referencia: payment.referencia,
  })).digest('hex');
  let rows;
  try {
    rows = await query(checkoutSql, {
      uid: user.id, branch: user.branchId, employee: user.employeeId,
      key, lockKey: `pos:${key}`, digest, shift,
      items: JSON.stringify(items), document, method, customer: customerJson,
      expectedTotal: total.toFixed(2),
    });
  } catch (error) {
    const number = error.original?.number ?? error.parent?.number;
    if (number === 53500) fail(503, 'El cobro sigue en proceso. Reintenta la confirmación.');
    const messages = {
      53501: 'Este intento ya se usó con otros datos. Revisa el cobro antes de repetirlo.',
      53502: 'El turno propio ya no está abierto.',
      53503: 'El producto de reventa no tiene vínculo con el inventario.',
      53504: 'El total cambió. Actualiza el pedido antes de cobrar.',
      53505: 'Cada producto elaborado debe tener una sola receta disponible con ingredientes.',
      55004: 'Hay productos sin receta disponible.',
      55005: 'Las existencias son insuficientes para completar la venta.',
    };
    if (messages[number]) fail(409, messages[number]);
    throw error;
  }
  const receipt = rows.find(row => row.saleId != null);
  const productos = rows.filter(row => row.productoId != null);
  if (!receipt || !productos.length) fail(500, 'No se pudo leer el comprobante del cobro.');
  return { ...receipt, productos };
}

module.exports = { checkout };
