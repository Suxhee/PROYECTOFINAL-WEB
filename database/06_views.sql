--------------------------VISTAS---------------------------------

USE origenes_sv;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-----------------------------------------------------------
-- INVENTARIO

-- Stock de cada insumo por sucursal, con estado y valor del inventario
CREATE OR ALTER VIEW reportes.vw_stock_por_sucursal
AS
SELECT s.id_sucursal, s.nombre AS sucursal,
       i.id_insumo, i.nombre AS insumo, i.marca, i.unidad_medida,
       si.stock_actual, si.stock_minimo,
       CASE WHEN si.stock_actual = 0 THEN 'AGOTADO'
            WHEN si.stock_actual <= si.stock_minimo THEN 'BAJO'
            ELSE 'OK' END AS estado_stock,
       CAST(si.stock_actual * i.precio_unitario / i.cant_unidad AS DECIMAL(14,2)) AS valor_inventario
FROM inventario.sucursal_insumo AS si
JOIN catalogo.sucursal AS s ON s.id_sucursal = si.id_sucursal
JOIN catalogo.insumo AS i ON i.id_insumo = si.id_insumo;
GO

-- Insumos en o por debajo de su stock minimo
CREATE OR ALTER VIEW reportes.vw_insumos_bajo_minimo
AS
SELECT s.id_sucursal, s.nombre AS sucursal, i.id_insumo, i.nombre AS insumo, i.unidad_medida,
       si.stock_actual, si.stock_minimo,
       si.stock_minimo - si.stock_actual AS faltante
FROM inventario.sucursal_insumo AS si
JOIN catalogo.sucursal AS s ON s.id_sucursal = si.id_sucursal
JOIN catalogo.insumo AS i ON i.id_insumo = si.id_insumo
WHERE si.stock_actual <= si.stock_minimo
  AND i.activo = 1;
GO

-- Mermas con su costo estimado y quien las registro
CREATE OR ALTER VIEW reportes.vw_mermas
AS
SELECT m.id_merma, m.fecha, s.nombre AS sucursal,
       i.nombre AS insumo, i.unidad_medida, m.cantidad, m.motivo, m.nota,
       CAST(m.cantidad * i.precio_unitario / i.cant_unidad AS DECIMAL(14,2)) AS costo_estimado,
       u.correo AS registrado_por
FROM inventario.merma AS m
JOIN catalogo.sucursal AS s ON s.id_sucursal = m.id_sucursal
JOIN catalogo.insumo AS i ON i.id_insumo = m.id_insumo
JOIN seguridad.usuario AS u ON u.id_usuario = m.usuario_id;
GO

-- Historial de movimientos de stock (kardex)
CREATE OR ALTER VIEW reportes.vw_movimientos_inventario
AS
SELECT mv.id_movimiento, mv.fecha, s.nombre AS sucursal,
       i.nombre AS insumo, i.unidad_medida, mv.cantidad,
       CASE WHEN mv.cantidad > 0 THEN 'ENTRADA' ELSE 'SALIDA' END AS tipo,
       mv.motivo, mv.referencia, u.correo AS usuario
FROM inventario.movimiento AS mv
JOIN catalogo.sucursal AS s ON s.id_sucursal = mv.id_sucursal
JOIN catalogo.insumo AS i ON i.id_insumo = mv.id_insumo
JOIN seguridad.usuario AS u ON u.id_usuario = mv.usuario_id;
GO

-----------------------------------------------------------
-- CATALOGO

-- Costo y margen de cada receta. El precio de venta incluye IVA; el margen se
-- calcula sobre el precio sin IVA.
CREATE OR ALTER VIEW reportes.vw_recetas_costo
AS
SELECT pr.id_producto, pr.nombre AS producto, r.id_receta, r.receta_disponible,
       pr.precio,
       x.precio_sin_iva,
       c.costo,
       x.precio_sin_iva - c.costo AS margen,
       CASE WHEN x.precio_sin_iva > 0
            THEN CAST((x.precio_sin_iva - c.costo) * 100.0 / x.precio_sin_iva AS DECIMAL(7,2))
       END AS margen_porcentaje
FROM catalogo.receta AS r
JOIN catalogo.producto AS pr ON pr.id_producto = r.id_producto
CROSS APPLY (SELECT CAST(pr.precio / (1 + ventas.fn_tasa_iva()) AS DECIMAL(14,2)) AS precio_sin_iva) AS x
CROSS APPLY (SELECT CAST(catalogo.fn_costo_receta(r.id_receta) AS DECIMAL(14,4)) AS costo) AS c;
GO

-----------------------------------------------------------
-- VENTAS Y CAJA

-- Pedidos con su factura, lo pagado y el saldo
CREATE OR ALTER VIEW reportes.vw_pedidos_detalle
AS
SELECT p.id_pedido, p.fecha, p.tipo_pedido, p.estado,
       s.nombre AS sucursal, e.nombre AS empleado, p.total,
       f.id_factura_pedido, f.correlativo, f.tipo_documento, f.pagada,
       COALESCE(pg.pagado, 0) AS pagado,
       CASE WHEN p.estado = 'CANCELADO' THEN 0
            ELSE p.total - COALESCE(pg.pagado, 0) END AS saldo
FROM ventas.pedido AS p
JOIN catalogo.sucursal AS s ON s.id_sucursal = p.id_sucursal
JOIN rrhh.empleado AS e ON e.id_empleado = p.id_empleado
LEFT JOIN ventas.factura_pedido AS f ON f.id_pedido = p.id_pedido
OUTER APPLY (SELECT SUM(pc.monto_total) AS pagado
             FROM caja.pago_caja AS pc
             WHERE pc.id_factura_pedido = f.id_factura_pedido) AS pg;
GO

-- Ventas diarias por sucursal (solo pedidos ENTREGADOS)
CREATE OR ALTER VIEW reportes.vw_ventas_diarias
AS
SELECT CAST(p.fecha AS DATE) AS fecha, s.id_sucursal, s.nombre AS sucursal,
       COUNT(*) AS pedidos,
       SUM(p.total) AS total_vendido,
       CAST(AVG(p.total) AS DECIMAL(14,2)) AS ticket_promedio
FROM ventas.pedido AS p
JOIN catalogo.sucursal AS s ON s.id_sucursal = p.id_sucursal
WHERE p.estado = 'ENTREGADO'
GROUP BY CAST(p.fecha AS DATE), s.id_sucursal, s.nombre;
GO

-- Ventas por producto y sucursal (solo pedidos ENTREGADOS)
CREATE OR ALTER VIEW reportes.vw_ventas_por_producto
AS
SELECT s.id_sucursal, s.nombre AS sucursal,
       pr.id_producto, pr.nombre AS producto, pr.tipo_producto,
       SUM(dp.cantidad) AS unidades_vendidas,
       SUM(dp.sub_total) AS total_vendido
FROM ventas.detalle_pedido AS dp
JOIN ventas.pedido AS p ON p.id_pedido = dp.id_pedido
JOIN catalogo.producto AS pr ON pr.id_producto = dp.id_producto
JOIN catalogo.sucursal AS s ON s.id_sucursal = p.id_sucursal
WHERE p.estado = 'ENTREGADO'
GROUP BY s.id_sucursal, s.nombre, pr.id_producto, pr.nombre, pr.tipo_producto;
GO

-- Facturas de pedido con saldo pendiente de cobro
CREATE OR ALTER VIEW reportes.vw_facturas_pendientes_cobro
AS
SELECT f.id_factura_pedido, f.correlativo, f.tipo_documento, f.fecha_emision,
       s.nombre AS sucursal, p.id_pedido, f.total,
       COALESCE(pg.pagado, 0) AS pagado,
       f.total - COALESCE(pg.pagado, 0) AS saldo,
       DATEDIFF(DAY, f.fecha_emision, CAST(SYSDATETIME() AS DATE)) AS dias_emitida
FROM ventas.factura_pedido AS f
JOIN ventas.pedido AS p ON p.id_pedido = f.id_pedido
JOIN catalogo.sucursal AS s ON s.id_sucursal = p.id_sucursal
OUTER APPLY (SELECT SUM(pc.monto_total) AS pagado
             FROM caja.pago_caja AS pc
             WHERE pc.id_factura_pedido = f.id_factura_pedido) AS pg
WHERE p.estado <> 'CANCELADO'
  AND f.total - COALESCE(pg.pagado, 0) > 0;
GO

-- Turnos de caja con cobros por metodo de pago y diferencia de cierre
CREATE OR ALTER VIEW reportes.vw_turnos_caja
AS
SELECT t.id_turno, s.nombre AS sucursal, c.numero_caja, e.nombre AS cajero,
       t.fecha_inicio, t.fecha_cierre,
       CASE WHEN t.fecha_cierre IS NULL THEN 'ABIERTO' ELSE 'CERRADO' END AS estado,
       t.monto_inicial, t.monto_esperado, t.monto_cierre, t.diferencia,
       COALESCE(pg.efectivo, 0) AS total_efectivo,
       COALESCE(pg.tarjeta, 0)  AS total_tarjeta,
       COALESCE(pg.digital, 0)  AS total_digital,
       COALESCE(pg.efectivo, 0) + COALESCE(pg.tarjeta, 0) + COALESCE(pg.digital, 0) AS total_cobrado,
       (SELECT COUNT(*) FROM caja.cuadre_parcial AS cp WHERE cp.id_turno = t.id_turno) AS cuadres_parciales
FROM caja.turno_caja AS t
JOIN caja.caja AS c ON c.id_caja = t.id_caja
JOIN catalogo.sucursal AS s ON s.id_sucursal = c.id_sucursal
JOIN rrhh.empleado AS e ON e.id_empleado = t.id_empleado
OUTER APPLY (SELECT SUM(CASE WHEN pc.metodo_pago = 'EFECTIVO' THEN pc.monto_total END) AS efectivo,
                    SUM(CASE WHEN pc.metodo_pago = 'TARJETA'  THEN pc.monto_total END) AS tarjeta,
                    SUM(CASE WHEN pc.metodo_pago = 'DIGITAL'  THEN pc.monto_total END) AS digital
             FROM caja.pago_caja AS pc
             WHERE pc.id_turno = t.id_turno) AS pg;
GO

-----------------------------------------------------------
-- COMPRAS
-----------------------------------------------------------

-- Compras con proveedor, factura, pagos y saldo
CREATE OR ALTER VIEW reportes.vw_compras_detalle
AS
SELECT c.id_compra_inventario, c.fecha_compra, c.estado,
       s.nombre AS sucursal, p.[compañia] AS proveedor,
       c.numero_factura, c.credito, c.subtotal, c.iva, c.total,
       f.id_factura, f.fecha_limite, f.pagada,
       COALESCE(pg.pagado, 0) AS pagado,
       CASE WHEN f.id_factura IS NULL THEN NULL
            ELSE f.total - COALESCE(pg.pagado, 0) END AS saldo
FROM compras.compra_inventario AS c
JOIN catalogo.sucursal AS s ON s.id_sucursal = c.id_sucursal
JOIN compras.proveedor AS p ON p.id_proveedor = c.id_proveedor
LEFT JOIN compras.factura_compra AS f ON f.id_compra_inventario = c.id_compra_inventario
OUTER APPLY (SELECT SUM(pp.monto) AS pagado
             FROM compras.pago_proveedor AS pp
             WHERE pp.id_factura = f.id_factura) AS pg;
GO

-- Facturas de compra con saldo pendiente
CREATE OR ALTER VIEW reportes.vw_cuentas_por_pagar
AS
SELECT f.id_factura, p.id_proveedor, p.[compañia] AS proveedor, c.numero_factura,
       f.fecha_emision, f.fecha_limite, f.total,
       f.total - COALESCE(pg.pagado, 0) AS saldo,
       CASE WHEN f.fecha_limite < CAST(SYSDATETIME() AS DATE)
            THEN DATEDIFF(DAY, f.fecha_limite, CAST(SYSDATETIME() AS DATE)) ELSE 0 END AS dias_vencida
FROM compras.factura_compra AS f
JOIN compras.compra_inventario AS c ON c.id_compra_inventario = f.id_compra_inventario
JOIN compras.proveedor AS p ON p.id_proveedor = c.id_proveedor
OUTER APPLY (SELECT SUM(pp.monto) AS pagado
             FROM compras.pago_proveedor AS pp
             WHERE pp.id_factura = f.id_factura) AS pg
WHERE f.total - COALESCE(pg.pagado, 0) > 0;
GO

-----------------------------------------------------------
-- RRHH Y NOMINA (datos sensibles: salarios)
-----------------------------------------------------------

-- Empleados activos con cargo, salario y sucursal asignada actualmente
CREATE OR ALTER VIEW reportes.vw_empleados_activos
AS
SELECT e.id_empleado, e.nombre, e.dui, e.correo, e.telefono,
       cg.nombre_cargo AS cargo, e.fecha_ingreso,
       DATEDIFF(YEAR, e.fecha_ingreso, SYSDATETIME()) AS anios_servicio,
       e.salario_mensual, sa.nombre AS sucursal_actual
FROM rrhh.empleado AS e
JOIN rrhh.cargo_empleado AS cg ON cg.id_cargo = e.id_cargo
OUTER APPLY (SELECT TOP (1) s2.nombre
             FROM rrhh.asignacion_sucursal AS a
             JOIN catalogo.sucursal AS s2 ON s2.id_sucursal = a.id_sucursal
             WHERE a.id_empleado = e.id_empleado AND a.activa = 1
             ORDER BY a.fecha_asignacion DESC) AS sa
WHERE e.activo = 1;
GO

-- Detalle de planilla por empleado, con el desglose de deducciones
CREATE OR ALTER VIEW reportes.vw_planilla_detalle
AS
SELECT pl.id_planilla, pl.estado AS estado_planilla,
       per.fecha_inicio, per.fecha_fin, per.fecha_pago,
       COALESCE(s.nombre, 'GENERAL') AS sucursal,
       dp.id_detalle_planilla, e.id_empleado,
       COALESCE(dp.nombre_snapshot, e.nombre) AS empleado,
       cg.nombre_cargo AS cargo,
       dp.salario_bruto, dp.isss, dp.afp, dp.renta,
       dp.total_deducciones, dp.salario_neto
FROM nomina.detalle_planilla AS dp
JOIN nomina.planilla AS pl ON pl.id_planilla = dp.id_planilla
JOIN nomina.periodo_pago AS per ON per.id_periodo = pl.id_periodo
JOIN rrhh.empleado AS e ON e.id_empleado = dp.id_empleado
JOIN rrhh.cargo_empleado AS cg ON cg.id_cargo = e.id_cargo
LEFT JOIN catalogo.sucursal AS s ON s.id_sucursal = pl.sucursal_id;
GO

-----------------------------------------------------------
-- SEGURIDAD

-- Usuarios del sistema SIN el hash de la contrasena
CREATE OR ALTER VIEW reportes.vw_usuarios
AS
SELECT u.id_usuario, u.correo, u.rol, u.activo,
       s.nombre AS sucursal, e.id_empleado, e.nombre AS empleado
FROM seguridad.usuario AS u
JOIN catalogo.sucursal AS s ON s.id_sucursal = u.id_sucursal
JOIN rrhh.empleado AS e ON e.id_empleado = u.id_empleado;
GO
