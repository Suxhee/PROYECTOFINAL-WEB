-------------TRIGGERS------------------

USE origenes_sv;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-----------------------------------------------------------
-- VENTAS

-- Mantiene pedido.total = suma de los detalles. Ademas impide modificar el detalle de un
-- pedido que no esta PENDIENTE o que ya tiene factura.
CREATE OR ALTER TRIGGER ventas.tr_detalle_pedido_total
ON ventas.detalle_pedido
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  DECLARE @ids TABLE (id_pedido INT PRIMARY KEY);
  INSERT INTO @ids (id_pedido)
  SELECT id_pedido FROM inserted
  UNION
  SELECT id_pedido FROM deleted;

  IF EXISTS (SELECT 1 FROM ventas.pedido AS p JOIN @ids AS i ON i.id_pedido = p.id_pedido
             WHERE p.estado <> 'PENDIENTE')
     OR EXISTS (SELECT 1 FROM ventas.factura_pedido AS f JOIN @ids AS i ON i.id_pedido = f.id_pedido)
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60001, 'No se puede modificar el detalle de un pedido que no esta pendiente o que ya fue facturado.', 1;
  END

  UPDATE p
  SET p.total = COALESCE(t.total, 0)
  FROM ventas.pedido AS p
  JOIN @ids AS i ON i.id_pedido = p.id_pedido
  OUTER APPLY (SELECT CAST(SUM(d.sub_total) AS NUMERIC(10,2)) AS total
               FROM ventas.detalle_pedido AS d
               WHERE d.id_pedido = p.id_pedido) AS t;
END
GO

-- Un pedido ENTREGADO o CANCELADO no se modifica ni se elimina
CREATE OR ALTER TRIGGER ventas.tr_pedido_inmutable
ON ventas.pedido
AFTER UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1 FROM deleted WHERE estado IN ('ENTREGADO', 'CANCELADO'))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60002, 'Un pedido entregado o cancelado no se puede modificar ni eliminar.', 1;
  END
END
GO

-- La factura debe cuadrar con el pedido (precios con IVA incluido) y no se altera una vez cobrada
CREATE OR ALTER TRIGGER ventas.tr_factura_pedido_control
ON ventas.factura_pedido
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1
             FROM inserted AS i
             JOIN ventas.pedido AS p ON p.id_pedido = i.id_pedido
             WHERE i.total <> p.total OR p.estado = 'CANCELADO')
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60003, 'El total de la factura debe coincidir con el total del pedido y el pedido no puede estar cancelado.', 1;
  END

  IF (UPDATE(sub_total) OR UPDATE(iva) OR UPDATE(id_pedido) OR UPDATE(correlativo) OR UPDATE(tipo_documento))
     AND EXISTS (SELECT 1
                 FROM deleted AS d
                 WHERE d.pagada = 1
                    OR EXISTS (SELECT 1 FROM caja.pago_caja AS pc
                               WHERE pc.id_factura_pedido = d.id_factura_pedido))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60004, 'Una factura con pagos no se puede modificar.', 1;
  END
END
GO


-----------------------------------------------------------
-- 9.2 CAJA
-----------------------------------------------------------

-- Pagos de caja: solo en turnos abiertos, sin exceder el total de la factura, y mantiene
-- factura_pedido.pagada segun el saldo.
CREATE OR ALTER TRIGGER caja.tr_pago_caja_saldo
ON caja.pago_caja
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  DECLARE @facturas TABLE (id_factura_pedido INT PRIMARY KEY);
  INSERT INTO @facturas (id_factura_pedido)
  SELECT id_factura_pedido FROM inserted
  UNION
  SELECT id_factura_pedido FROM deleted;

  -- Pagos nuevos solo en turnos abiertos
  IF EXISTS (SELECT 1
             FROM inserted AS i
             JOIN caja.turno_caja AS t ON t.id_turno = i.id_turno
             WHERE t.fecha_cierre IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM deleted AS d WHERE d.id_pago = i.id_pago))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60010, 'No se pueden registrar pagos en un turno cerrado.', 1;
  END

  -- Sin pagar de mas
  IF EXISTS (SELECT 1
             FROM ventas.factura_pedido AS f
             JOIN @facturas AS x ON x.id_factura_pedido = f.id_factura_pedido
             WHERE (SELECT COALESCE(SUM(pc.monto_total), 0)
                    FROM caja.pago_caja AS pc
                    WHERE pc.id_factura_pedido = f.id_factura_pedido) > f.total)
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60011, 'Los pagos exceden el total de la factura.', 1;
  END

  UPDATE f
  SET f.pagada = CASE WHEN COALESCE(s.pagado, 0) >= f.total THEN 1 ELSE 0 END
  FROM ventas.factura_pedido AS f
  JOIN @facturas AS x ON x.id_factura_pedido = f.id_factura_pedido
  OUTER APPLY (SELECT SUM(pc.monto_total) AS pagado
               FROM caja.pago_caja AS pc
               WHERE pc.id_factura_pedido = f.id_factura_pedido) AS s;
END
GO

-- El empleado que abre un turno debe tener una asignacion activa en la sucursal de la caja.
-- (Requiere filas en rrhh.asignacion_sucursal con estado = 1.)
CREATE OR ALTER TRIGGER caja.tr_turno_caja_asignacion
ON caja.turno_caja
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;

  -- Al cerrar el turno no se cambia caja ni empleado: no hay nada que revisar
  IF NOT (UPDATE(id_caja) OR UPDATE(id_empleado)) RETURN;

  IF EXISTS (SELECT 1
             FROM inserted AS i
             JOIN caja.caja AS c ON c.id_caja = i.id_caja
             WHERE NOT EXISTS (SELECT 1
                               FROM rrhh.asignacion_sucursal AS a
                               WHERE a.id_empleado = i.id_empleado
                                 AND a.id_sucursal = c.id_sucursal
                                 AND a.activa = 1
                                 AND a.fecha_asignacion <= CAST(i.fecha_inicio AS DATE)
                                 AND (a.fecha_fin IS NULL OR a.fecha_fin >= CAST(i.fecha_inicio AS DATE))))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60012, 'El empleado no tiene una asignacion activa en la sucursal de esta caja.', 1;
  END
END
GO


-----------------------------------------------------------
---- COMPRAS

-- Los detalles de una compra solo se tocan mientras esta PENDIENTE
CREATE OR ALTER TRIGGER compras.tr_detalle_compra_estado
ON compras.detalle_compra
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1
             FROM compras.compra_inventario AS c
             WHERE c.estado <> 'PENDIENTE'
               AND c.id_compra_inventario IN (SELECT id_compra_inventario FROM inserted
                                              UNION
                                              SELECT id_compra_inventario FROM deleted))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60020, 'No se puede modificar el detalle de una compra ya registrada.', 1;
  END
END
GO

-- El total de la factura debe ser el total de su compra
CREATE OR ALTER TRIGGER compras.tr_factura_compra_total
ON compras.factura_compra
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1
             FROM inserted AS i
             JOIN compras.compra_inventario AS c ON c.id_compra_inventario = i.id_compra_inventario
             WHERE i.total <> c.total)
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60021, 'El total de la factura debe coincidir con el total de la compra.', 1;
  END
END
GO

-- Pagos a proveedores: sin exceder el total de la factura; mantiene factura_compra.pagada
CREATE OR ALTER TRIGGER compras.tr_pago_proveedor_saldo
ON compras.pago_proveedor
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  DECLARE @facturas TABLE (id_factura INT PRIMARY KEY);
  INSERT INTO @facturas (id_factura)
  SELECT id_factura FROM inserted
  UNION
  SELECT id_factura FROM deleted;

  IF EXISTS (SELECT 1
             FROM compras.factura_compra AS f
             JOIN @facturas AS x ON x.id_factura = f.id_factura
             WHERE (SELECT COALESCE(SUM(pp.monto), 0)
                    FROM compras.pago_proveedor AS pp
                    WHERE pp.id_factura = f.id_factura) > f.total)
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60022, 'Los pagos exceden el total de la factura.', 1;
  END

  UPDATE f
  SET f.pagada = CASE WHEN COALESCE(s.pagado, 0) >= f.total THEN 1 ELSE 0 END
  FROM compras.factura_compra AS f
  JOIN @facturas AS x ON x.id_factura = f.id_factura
  OUTER APPLY (SELECT SUM(pp.monto) AS pagado
               FROM compras.pago_proveedor AS pp
               WHERE pp.id_factura = f.id_factura) AS s;
END
GO

-----------------------------------------------------------
-- CATALOGO

-- Solo los productos ELABORADOS tienen receta
CREATE OR ALTER TRIGGER catalogo.tr_receta_elaborado
ON catalogo.receta
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1
             FROM inserted AS i
             JOIN catalogo.producto AS p ON p.id_producto = i.id_producto
             WHERE p.tipo_producto <> 'ELABORADO')
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60030, 'Solo los productos ELABORADOS pueden tener receta.', 1;
  END
END
GO

-- Un producto con receta no puede pasar a REVENTA
CREATE OR ALTER TRIGGER catalogo.tr_producto_tipo
ON catalogo.producto
AFTER UPDATE
AS
BEGIN
  SET NOCOUNT ON;
  IF NOT UPDATE(tipo_producto) RETURN;

  IF EXISTS (SELECT 1
             FROM inserted AS i
             WHERE i.tipo_producto <> 'ELABORADO'
               AND EXISTS (SELECT 1 FROM catalogo.receta AS r WHERE r.id_producto = i.id_producto))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60031, 'No se puede cambiar a REVENTA un producto que tiene receta.', 1;
  END
END
GO

-----------------------------------------------------------
---- NOMINA

-- Los periodos de pago no se traslapan (los CANCELADOS no cuentan)
CREATE OR ALTER TRIGGER nomina.tr_periodo_pago_traslape
ON nomina.periodo_pago
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1
             FROM inserted AS i
             JOIN nomina.periodo_pago AS p
               ON p.id_periodo <> i.id_periodo
              AND p.estado <> 'CANCELADO'
              AND i.fecha_inicio <= p.fecha_fin
              AND i.fecha_fin >= p.fecha_inicio
             WHERE i.estado <> 'CANCELADO')
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60040, 'El periodo se traslapa con otro periodo de pago.', 1;
  END
END
GO

-- Una planilla pagada no vuelve atras y una anulada no se reactiva
CREATE OR ALTER TRIGGER nomina.tr_planilla_estado
ON nomina.planilla
AFTER UPDATE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1
             FROM inserted AS i
             JOIN deleted AS d ON d.id_planilla = i.id_planilla
             WHERE (d.estado = 'PAGADA' AND i.estado <> 'PAGADA')
                OR (d.estado = 'ANULADA' AND i.estado <> 'ANULADA'))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60041, 'Una planilla pagada o anulada no puede cambiar de estado.', 1;
  END
END
GO

-- No se tocan los detalles de una planilla PAGADA o ANULADA
CREATE OR ALTER TRIGGER nomina.tr_detalle_planilla_estado
ON nomina.detalle_planilla
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM nomina.planilla AS p
        WHERE p.estado IN ('PAGADA', 'ANULADA')
          AND p.id_planilla IN (
              SELECT id_planilla FROM inserted
              UNION
              SELECT id_planilla FROM deleted
          )
    )
    BEGIN
        THROW 60042,
            'No se puede modificar el detalle de una planilla pagada o anulada.',
            1;
    END
END;
GO

CREATE OR ALTER TRIGGER nomina.tr_detalle_deduccion_estado
ON nomina.detalle_deduccion
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;

  IF EXISTS (SELECT 1
             FROM nomina.detalle_planilla AS dp
             JOIN nomina.planilla AS p ON p.id_planilla = dp.id_planilla
             WHERE p.estado IN ('PAGADA', 'ANULADA')
               AND dp.id_detalle_planilla IN (SELECT id_detalle_planilla FROM inserted
                                              UNION
                                              SELECT id_detalle_planilla FROM deleted))
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 60043, 'No se pueden modificar las deducciones de una planilla pagada o anulada.', 1;
  END
END
GO
