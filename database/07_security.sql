----------------------ROLES DE BASE DE LA DATOS-----------------------------

USE origenes_sv;
GO

-----------------------------------------------------------
-- CREAR ROLES

IF DATABASE_PRINCIPAL_ID('rol_aplicacion') IS NULL CREATE ROLE rol_aplicacion;  -- cuenta de servicio de la aplicacion
IF DATABASE_PRINCIPAL_ID('rol_admin')      IS NULL CREATE ROLE rol_admin;
IF DATABASE_PRINCIPAL_ID('rol_gerente')    IS NULL CREATE ROLE rol_gerente;
IF DATABASE_PRINCIPAL_ID('rol_cajero')     IS NULL CREATE ROLE rol_cajero;
IF DATABASE_PRINCIPAL_ID('rol_bodega')     IS NULL CREATE ROLE rol_bodega;
IF DATABASE_PRINCIPAL_ID('rol_compras')    IS NULL CREATE ROLE rol_compras;
IF DATABASE_PRINCIPAL_ID('rol_rrhh')       IS NULL CREATE ROLE rol_rrhh;
GO

-----------------------------------------------------------
-- rol_aplicacion

-- La aplicacion se conecta con una cuenta y valida a las personas con
-- seguridad.usuario. Necesita ejecutar todo, incluidos login y sesiones.

GRANT EXECUTE ON SCHEMA::seguridad  TO rol_aplicacion;
GRANT EXECUTE ON SCHEMA::ventas     TO rol_aplicacion;
GRANT EXECUTE ON SCHEMA::caja       TO rol_aplicacion;
GRANT EXECUTE ON SCHEMA::compras    TO rol_aplicacion;
GRANT EXECUTE ON SCHEMA::inventario TO rol_aplicacion;
GRANT EXECUTE ON SCHEMA::nomina     TO rol_aplicacion;
GRANT EXECUTE ON SCHEMA::reportes   TO rol_aplicacion;

-- Para enviar los detalles (pedido y compra) como parametro de tabla
GRANT EXECUTE ON TYPE::ventas.tt_detalle_pedido  TO rol_aplicacion;
GRANT EXECUTE ON TYPE::compras.tt_detalle_compra TO rol_aplicacion;

GRANT SELECT ON OBJECT::reportes.vw_insumos_bajo_minimo TO rol_aplicacion;
GRANT SELECT ON OBJECT::reportes.vw_cuentas_por_pagar   TO rol_aplicacion;
GO

-----------------------------------------------------------
-- rol_admin: todo el sistema (incluye seguridad y nomina)

GRANT EXECUTE ON SCHEMA::seguridad  TO rol_admin;
GRANT EXECUTE ON SCHEMA::ventas     TO rol_admin;
GRANT EXECUTE ON SCHEMA::caja       TO rol_admin;
GRANT EXECUTE ON SCHEMA::compras    TO rol_admin;
GRANT EXECUTE ON SCHEMA::inventario TO rol_admin;
GRANT EXECUTE ON SCHEMA::nomina     TO rol_admin;
GRANT EXECUTE ON SCHEMA::reportes   TO rol_admin;

GRANT EXECUTE ON TYPE::ventas.tt_detalle_pedido  TO rol_admin;
GRANT EXECUTE ON TYPE::compras.tt_detalle_compra TO rol_admin;


GRANT SELECT ON OBJECT::reportes.vw_insumos_bajo_minimo TO rol_admin;
GRANT SELECT ON OBJECT::reportes.vw_cuentas_por_pagar   TO rol_admin;
GO

-----------------------------------------------------------
-- rol_gerente: operacion de la sucursal y reportes (sin nomina ni seguridad)

GRANT EXECUTE ON SCHEMA::ventas     TO rol_gerente;
GRANT EXECUTE ON SCHEMA::caja       TO rol_gerente;
GRANT EXECUTE ON SCHEMA::compras    TO rol_gerente;
GRANT EXECUTE ON SCHEMA::inventario TO rol_gerente;
GRANT EXECUTE ON SCHEMA::reportes   TO rol_gerente;

GRANT EXECUTE ON TYPE::ventas.tt_detalle_pedido  TO rol_gerente;
GRANT EXECUTE ON TYPE::compras.tt_detalle_compra TO rol_gerente;


GRANT SELECT ON OBJECT::reportes.vw_insumos_bajo_minimo TO rol_admin;
GRANT SELECT ON OBJECT::reportes.vw_cuentas_por_pagar   TO rol_admin;
GO

-----------------------------------------------------------
-- rol_cajero: turnos, pedidos, facturas y cobros

GRANT EXECUTE ON OBJECT::caja.sp_abrir_turno               TO rol_cajero;
GRANT EXECUTE ON OBJECT::caja.sp_cerrar_turno              TO rol_cajero;
GRANT EXECUTE ON OBJECT::caja.sp_registrar_cuadre_parcial  TO rol_cajero;
GRANT EXECUTE ON OBJECT::caja.sp_registrar_pago_caja       TO rol_cajero;

GRANT EXECUTE ON OBJECT::ventas.sp_registrar_pedido        TO rol_cajero;
GRANT EXECUTE ON OBJECT::ventas.sp_cancelar_pedido         TO rol_cajero;
GRANT EXECUTE ON OBJECT::ventas.sp_facturar_pedido         TO rol_cajero;
GRANT EXECUTE ON OBJECT::ventas.sp_entregar_pedido         TO rol_cajero;

GRANT EXECUTE ON TYPE::ventas.tt_detalle_pedido            TO rol_cajero;
GO

-----------------------------------------------------------
-- rol_bodega: inventario y recepcion de compras
-----------------------------------------------------------
GRANT EXECUTE ON OBJECT::inventario.sp_configurar_insumo_sucursal TO rol_bodega;
GRANT EXECUTE ON OBJECT::inventario.sp_registrar_merma            TO rol_bodega;
GRANT EXECUTE ON OBJECT::inventario.sp_ajustar_stock              TO rol_bodega;
GRANT EXECUTE ON OBJECT::compras.sp_recibir_compra                TO rol_bodega;

GRANT SELECT ON OBJECT::reportes.vw_insumos_bajo_minimo           TO rol_bodega;
GO

-----------------------------------------------------------
-- rol_compras: compras, facturas y pagos a proveedores

GRANT EXECUTE ON OBJECT::compras.sp_registrar_compra          TO rol_compras;
GRANT EXECUTE ON OBJECT::compras.sp_registrar_factura_compra  TO rol_compras;
GRANT EXECUTE ON OBJECT::compras.sp_recibir_compra            TO rol_compras;
GRANT EXECUTE ON OBJECT::compras.sp_registrar_pago_proveedor  TO rol_compras;

GRANT EXECUTE ON TYPE::compras.tt_detalle_compra              TO rol_compras;

GRANT SELECT ON OBJECT::reportes.vw_cuentas_por_pagar         TO rol_compras;
GRANT SELECT ON OBJECT::reportes.vw_insumos_bajo_minimo       TO rol_compras;
GO

-----------------------------------------------------------
-- rol_rrhh: periodos y planillas

GRANT EXECUTE ON OBJECT::nomina.sp_crear_periodo_pago TO rol_rrhh;
GRANT EXECUTE ON OBJECT::nomina.sp_generar_planilla   TO rol_rrhh;
GRANT EXECUTE ON OBJECT::nomina.sp_anular_planilla    TO rol_rrhh;
GO


-----------------------------------------------------------
-- Permisos de lectura para los contratos API y ejecucion de Caja/RRHH

GRANT SELECT ON OBJECT::seguridad.usuario (id_usuario, correo, rol, id_sucursal, id_empleado, activo) TO rol_aplicacion;
GRANT SELECT ON OBJECT::catalogo.sucursal TO rol_aplicacion;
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
GRANT SELECT ON OBJECT::caja.movimiento_efectivo TO rol_aplicacion;
GRANT EXECUTE ON OBJECT::rrhh.sp_api_guardar_empleado TO rol_aplicacion;
GRANT EXECUTE ON OBJECT::catalogo.sp_api_guardar_producto TO rol_aplicacion;
GRANT EXECUTE ON OBJECT::catalogo.sp_api_desactivar_producto TO rol_aplicacion;
GRANT EXECUTE ON OBJECT::catalogo.sp_api_guardar_receta TO rol_aplicacion;
GRANT EXECUTE ON OBJECT::catalogo.sp_api_desactivar_receta TO rol_aplicacion;
GRANT EXECUTE ON OBJECT::caja.sp_api_movimiento TO rol_cajero;
GO

-----------------------------------------------------------
-- VERIFICACION

-- Permisos que tiene cada rol (procedimientos, esquemas, vistas y tipos)
SELECT r.name AS rol,
       p.permission_name,
       p.state_desc,
       p.class_desc,
       CASE p.class
         WHEN 1 THEN OBJECT_SCHEMA_NAME(p.major_id) + '.' + OBJECT_NAME(p.major_id)
         WHEN 3 THEN SCHEMA_NAME(p.major_id)
         WHEN 6 THEN (SELECT SCHEMA_NAME(t.schema_id) + '.' + t.name
                      FROM sys.types AS t WHERE t.user_type_id = p.major_id)
       END AS objeto
FROM sys.database_permissions AS p
JOIN sys.database_principals AS r ON r.principal_id = p.grantee_principal_id
WHERE r.name LIKE 'rol[_]%'
ORDER BY r.name, p.class, objeto;
