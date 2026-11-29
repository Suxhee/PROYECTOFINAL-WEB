-- Ejecutar después de 07_security.sql, solo por el administrador de SQL Server.
USE OrigenesSV;
GO
GRANT SELECT ON OBJECT::seguridad.usuario (id_usuario, correo, rol, id_sucursal, id_empleado, activo) TO rol_aplicacion;
GRANT SELECT ON OBJECT::rrhh.empleado (id_empleado,nombre,dui,correo,telefono,salario_mensual,fecha_ingreso,activo,id_cargo) TO rol_aplicacion;
GRANT SELECT ON OBJECT::rrhh.cargo_empleado TO rol_aplicacion;
GRANT SELECT ON OBJECT::rrhh.asignacion_sucursal TO rol_aplicacion;
GRANT SELECT ON OBJECT::catalogo.insumo TO rol_aplicacion;
GRANT SELECT ON OBJECT::catalogo.producto TO rol_aplicacion;
GRANT SELECT ON OBJECT::catalogo.receta TO rol_aplicacion;
GRANT SELECT ON OBJECT::catalogo.detalle_receta TO rol_aplicacion;
GRANT SELECT ON OBJECT::inventario.sucursal_insumo TO rol_aplicacion;
GRANT SELECT ON OBJECT::inventario.movimiento TO rol_aplicacion;
GRANT SELECT ON OBJECT::caja.caja TO rol_aplicacion;
GRANT SELECT ON OBJECT::caja.turno_caja TO rol_aplicacion;
GRANT SELECT ON OBJECT::caja.pago_caja TO rol_aplicacion;
GRANT SELECT ON OBJECT::compras.proveedor TO rol_aplicacion;
GRANT SELECT ON OBJECT::compras.compra_inventario TO rol_aplicacion;
GRANT SELECT ON OBJECT::compras.factura_compra TO rol_aplicacion;
GRANT SELECT ON OBJECT::compras.detalle_compra TO rol_aplicacion;
GRANT SELECT ON OBJECT::ventas.pedido TO rol_aplicacion;
GRANT SELECT ON OBJECT::ventas.detalle_pedido TO rol_aplicacion;
GRANT SELECT ON OBJECT::ventas.factura_pedido TO rol_aplicacion;
GRANT SELECT ON OBJECT::nomina.planilla TO rol_aplicacion;
GRANT SELECT ON OBJECT::nomina.periodo_pago TO rol_aplicacion;
GRANT SELECT ON OBJECT::nomina.detalle_planilla TO rol_aplicacion;
GO
