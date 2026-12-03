# Permisos de SQL Server para Sequelize

La instalación oficial conserva los permisos de [07_security.sql](../../../database/07_security.sql), que define `rol_aplicacion` y sus permisos de ejecución y lectura. El backend vigente también consulta y modifica tablas mediante modelos de Sequelize. Los permisos de ejecución de procedimientos no cubren esas operaciones directas.

En la instancia local se creó `rol_sequelize_aplicacion` y se incorporó `origenes_app`, sin retirar su pertenencia a `rol_aplicacion`. **Este rol adicional y sus concesiones no forman parte de la instalación oficial versionada.** La tabla registra exactamente la concesión local por operación y por objeto. El permiso de lectura acotado a columnas complementa las lecturas de `rol_aplicacion`; los permisos de objeto del rol original se mantienen.

| Operación | Objeto | Alcance |
|---|---|---|
| `SELECT` | `seguridad.usuario` | `password_hash`, `debe_cambiar_password` |
| `SELECT` | `seguridad.sesion` | Permiso sobre este objeto |
| `SELECT` | `inventario.merma` | Permiso sobre este objeto |
| `SELECT` | `compras.pago_proveedor` | Permiso sobre este objeto |
| `SELECT` | `rrhh.empleado` | `fecha_nacimiento`, `numero_isss`, `numero_afp` |
| `SELECT` | `nomina.configuracion_deduccion` | Permiso sobre este objeto |
| `SELECT` | `nomina.detalle_deduccion` | Permiso sobre este objeto |
| `INSERT` | `seguridad.usuario` | Permiso sobre este objeto |
| `INSERT` | `seguridad.sesion` | Permiso sobre este objeto |
| `INSERT` | `catalogo.producto` | Permiso sobre este objeto |
| `INSERT` | `catalogo.receta` | Permiso sobre este objeto |
| `INSERT` | `catalogo.detalle_receta` | Permiso sobre este objeto |
| `INSERT` | `catalogo.insumo` | Permiso sobre este objeto |
| `INSERT` | `inventario.sucursal_insumo` | Permiso sobre este objeto |
| `INSERT` | `inventario.movimiento` | Permiso sobre este objeto |
| `INSERT` | `inventario.merma` | Permiso sobre este objeto |
| `INSERT` | `compras.proveedor` | Permiso sobre este objeto |
| `INSERT` | `compras.compra_inventario` | Permiso sobre este objeto |
| `INSERT` | `compras.detalle_compra` | Permiso sobre este objeto |
| `INSERT` | `compras.factura_compra` | Permiso sobre este objeto |
| `INSERT` | `compras.pago_proveedor` | Permiso sobre este objeto |
| `INSERT` | `ventas.pedido` | Permiso sobre este objeto |
| `INSERT` | `ventas.detalle_pedido` | Permiso sobre este objeto |
| `INSERT` | `ventas.factura_pedido` | Permiso sobre este objeto |
| `INSERT` | `caja.pago_caja` | Permiso sobre este objeto |
| `INSERT` | `caja.turno_caja` | Permiso sobre este objeto |
| `INSERT` | `caja.movimiento_efectivo` | Permiso sobre este objeto |
| `INSERT` | `rrhh.cargo_empleado` | Permiso sobre este objeto |
| `INSERT` | `rrhh.empleado` | Permiso sobre este objeto |
| `INSERT` | `rrhh.asignacion_sucursal` | Permiso sobre este objeto |
| `INSERT` | `nomina.periodo_pago` | Permiso sobre este objeto |
| `INSERT` | `nomina.planilla` | Permiso sobre este objeto |
| `INSERT` | `nomina.detalle_planilla` | Permiso sobre este objeto |
| `INSERT` | `nomina.detalle_deduccion` | Permiso sobre este objeto |
| `UPDATE` | `seguridad.usuario` | `password_hash`, `debe_cambiar_password`, `id_sucursal` |
| `UPDATE` | `seguridad.sesion` | `token_hash`, `expira` |
| `UPDATE` | `catalogo.producto` | `nombre`, `precio`, `tipo_producto`, `categoria`, `id_insumo_reventa`, `disponible` |
| `UPDATE` | `catalogo.receta` | `receta_disponible` |
| `UPDATE` | `catalogo.insumo` | `nombre`, `unidad_medida`, `precio_unitario`, `activo` |
| `UPDATE` | `inventario.sucursal_insumo` | `stock_actual`, `stock_minimo` |
| `UPDATE` | `compras.proveedor` | `compañia`, `nombre_contacto`, `correo`, `numero_telefonico`, `direccion`, `activo` |
| `UPDATE` | `compras.compra_inventario` | `estado` |
| `UPDATE` | `compras.factura_compra` | `total` |
| `UPDATE` | `ventas.pedido` | `estado` |
| `UPDATE` | `caja.turno_caja` | `monto_inicial`, `fecha_cierre`, `monto_esperado`, `monto_cierre`, `cierre_json` |
| `UPDATE` | `rrhh.empleado` | `nombre`, `dui`, `correo`, `id_cargo`, `salario_mensual`, `fecha_ingreso`, `activo` |
| `UPDATE` | `rrhh.asignacion_sucursal` | `activa`, `fecha_fin` |
| `UPDATE` | `nomina.periodo_pago` | `estado` |
| `UPDATE` | `nomina.planilla` | `estado`, `total_neto` |
| `UPDATE` | `ventas.sq_correlativo_factura` | Permiso sobre este objeto |
| `DELETE` | `seguridad.sesion` | Permiso sobre este objeto |
| `DELETE` | `catalogo.detalle_receta` | Permiso sobre este objeto |

El permiso `UPDATE` sobre `ventas.sq_correlativo_factura` permite solicitar el siguiente número al registrar una factura. Los `UPDATE` sobre columnas como `compras.factura_compra.total` y `caja.turno_caja.monto_inicial` también respaldan actualizaciones que conservan el valor y adquieren un bloqueo transaccional. El `DELETE` de `seguridad.sesion` retira sesiones y el de `catalogo.detalle_receta` sustituye los ingredientes al editar una receta. Las bajas de insumos, productos, recetas y empleados se realizan por estado.

Para reproducir la configuración local, una cuenta administrativa revisa los permisos ya instalados, concede únicamente las operaciones faltantes en una transacción y comprueba su efecto con `EXECUTE AS USER`, `HAS_PERMS_BY_NAME` y `REVERT`. Usa una cuenta de servicio separada y evita roles administrativos como `sysadmin`, `db_owner`, `db_datareader` o `db_datawriter`. Las consultas de los módulos comparten esta identidad SQL; los roles de los usuarios de la aplicación se autorizan en el backend.

[Arquitectura, instalación y contratos del backend](../README.md)
