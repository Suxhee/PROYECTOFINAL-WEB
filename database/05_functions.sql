--------------------------FUNCIONES---------------------------------

USE origenes_sv;
GO

-- Tasa de IVA (un solo lugar para cambiarla)
CREATE OR ALTER FUNCTION ventas.fn_tasa_iva()
RETURNS DECIMAL(5,4)
AS
BEGIN
  RETURN 0.1300;
END
GO

-- Desglosa un total con IVA incluido en sub_total + iva (suman exactamente el total)
CREATE OR ALTER FUNCTION ventas.fn_desglose_iva (@total DECIMAL(14,2))
RETURNS TABLE
AS
RETURN
(
  SELECT
    CAST(ROUND(@total / (1 + ventas.fn_tasa_iva()), 2) AS DECIMAL(14,2)) AS sub_total,
    CAST(@total - ROUND(@total / (1 + ventas.fn_tasa_iva()), 2) AS DECIMAL(14,2)) AS iva
);
GO

-- Convierte "unidades compradas" a la unidad base del insumo (g, ml, unidad...)
CREATE OR ALTER FUNCTION catalogo.fn_unidades_a_base (@id_insumo INT, @unidades NUMERIC(14,3))
RETURNS NUMERIC(14,3)
AS
BEGIN
  DECLARE @resultado NUMERIC(14,3);
  SELECT @resultado = CAST(@unidades * i.cant_unidad AS NUMERIC(14,3))
  FROM catalogo.insumo AS i
  WHERE i.id_insumo = @id_insumo;
  RETURN @resultado;
END
GO

-- Costo de producir una receta (precio_unitario es por unidad de cant_unidad)
CREATE OR ALTER FUNCTION catalogo.fn_costo_receta (@id_receta INT)
RETURNS DECIMAL(14,4)
AS
BEGIN
  DECLARE @costo DECIMAL(14,4);
  SELECT @costo = SUM(dr.cantidad_insumo * i.precio_unitario / i.cant_unidad)
  FROM catalogo.detalle_receta AS dr
  JOIN catalogo.insumo AS i ON i.id_insumo = dr.id_insumo
  WHERE dr.id_receta = @id_receta;
  RETURN COALESCE(@costo, 0);
END
GO

-- Stock actual de un insumo en una sucursal (0 si no hay registro)
CREATE OR ALTER FUNCTION inventario.fn_stock_disponible (@id_sucursal INT, @id_insumo INT)
RETURNS NUMERIC(14,3)
AS
BEGIN
  RETURN COALESCE(
    (SELECT si.stock_actual
     FROM inventario.sucursal_insumo AS si
     WHERE si.id_sucursal = @id_sucursal AND si.id_insumo = @id_insumo), 0);
END
GO

-- 1 si el stock de la sucursal alcanza para preparar @cantidad unidades del producto
CREATE OR ALTER FUNCTION catalogo.fn_puede_producir (@id_producto INT, @id_sucursal INT, @cantidad INT)
RETURNS BIT
AS
BEGIN
  DECLARE @tipo VARCHAR(15), @id_receta INT;
  SELECT @tipo = tipo_producto FROM catalogo.producto WHERE id_producto = @id_producto;

  IF @tipo IS NULL RETURN 0;
  IF @tipo = 'REVENTA' RETURN 1;  -- sin vinculo con insumos: no se controla

  SELECT @id_receta = id_receta
  FROM catalogo.receta
  WHERE id_producto = @id_producto AND receta_disponible = 1;

  IF @id_receta IS NULL RETURN 0;

  IF EXISTS (SELECT 1
             FROM catalogo.detalle_receta AS dr
             WHERE dr.id_receta = @id_receta
               AND inventario.fn_stock_disponible(@id_sucursal, dr.id_insumo) < dr.cantidad_insumo * @cantidad)
    RETURN 0;

  RETURN 1;
END
GO

-- Saldo pendiente de una factura de pedido (NULL si la factura no existe)
CREATE OR ALTER FUNCTION ventas.fn_saldo_factura_pedido (@id_factura_pedido INT)
RETURNS DECIMAL(14,2)
AS
BEGIN
  DECLARE @saldo DECIMAL(14,2);
  SELECT @saldo = f.total - COALESCE(
           (SELECT SUM(pc.monto_total)
            FROM caja.pago_caja AS pc
            WHERE pc.id_factura_pedido = f.id_factura_pedido), 0)
  FROM ventas.factura_pedido AS f
  WHERE f.id_factura_pedido = @id_factura_pedido;
  RETURN @saldo;
END
GO

-- Saldo pendiente de una factura de compra (NULL si la factura no existe)
CREATE OR ALTER FUNCTION compras.fn_saldo_factura_compra (@id_factura INT)
RETURNS DECIMAL(14,2)
AS
BEGIN
  DECLARE @saldo DECIMAL(14,2);
  SELECT @saldo = f.total - COALESCE(
           (SELECT SUM(pp.monto)
            FROM compras.pago_proveedor AS pp
            WHERE pp.id_factura = f.id_factura), 0)
  FROM compras.factura_compra AS f
  WHERE f.id_factura = @id_factura;
  RETURN @saldo;
END
GO

-- Monto de una deduccion sobre una base (respeta limite_base como tope; 0 = sin tope)
CREATE OR ALTER FUNCTION nomina.fn_calcular_deduccion (@base DECIMAL(12,2), @id_configuracion INT)
RETURNS DECIMAL(12,2)
AS
BEGIN
  DECLARE @porcentaje NUMERIC(5,2), @limite NUMERIC(12,2), @base_aplicada DECIMAL(12,2);

  SELECT @porcentaje = porcentaje, @limite = limite_base
  FROM nomina.configuracion_deduccion
  WHERE id_configuracion = @id_configuracion;

  IF @porcentaje IS NULL RETURN 0;

  SET @base_aplicada = CASE WHEN @limite > 0 AND @base > @limite THEN @limite ELSE @base END;
  RETURN ROUND(@base_aplicada * @porcentaje / 100, 2);
END
GO