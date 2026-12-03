# Backend de Orígenes SV

API REST del ERP/POS de Restaurante Orígenes SV. Gestiona identidad y sucursales, ventas, compras, inventario, caja y nómina. Las operaciones de negocio se ejecutan en SQL Server y se consultan desde el frontend mediante rutas HTTP bajo `/api`.

## 1. Arquitectura y responsabilidades

| Componente | Responsabilidad |
|---|---|
| `server.js` | Carga la configuración, autentica la conexión de Sequelize y abre el puerto HTTP. |
| `src/app.js` | Registra Helmet, CORS, lectura de cuerpos, rutas y manejo de errores. |
| `src/routes/` | Define rutas, métodos y roles autorizados. |
| `src/middlewares/` | Comprueba la sesión, aplica permisos y devuelve errores públicos. |
| `src/controllers/` | Valida solicitudes, enlaza parámetros de SQL y prepara las respuestas. |
| `src/services/` | Centraliza acceso a SQL, lógica de sesión y servicios de negocio. |
| `src/models/` | Declara modelos, tipos y relaciones de Sequelize. |
| `database/` | Contiene el esquema, procedimientos, funciones, triggers, vistas, permisos y datos opcionales de demostración. |

El backend usa Node.js, Express, Sequelize y Tedious para SQL Server. Sequelize abre la conexión y ejecuta lecturas y escrituras mediante modelos. Los controladores delegan en servicios que aplican las reglas de negocio y coordinan las transacciones. El arranque comprueba la conexión y requiere el esquema instalado.

| Flujo HTTP | Acceso a datos y controles |
|---|---|
| Identidad y sucursales | `auth.service.js`, `session.js` y `branches.service.js` consultan usuarios, empleados, sucursales y sesiones mediante modelos. El inicio y la rotación de sesión se guardan en SQL. |
| Compras y pagos a proveedores | `purchases.service.js` usa modelos y transacciones para compra, partidas, recepción, factura y pago. Los triggers validan el estado, el total y el saldo de la factura. |
| Inventario, productos y recetas | `inventory.service.js`, `inventory.repository.js` y `catalog.service.js` coordinan las escrituras mediante modelos. Las restricciones y los triggers validan relaciones y tipos de producto y receta. |
| POS y Caja | `sales.service.js` y `cashRegister.service.js` coordinan el turno, pedido, factura, pagos y existencias mediante modelos y transacciones. El POS ejecuta `SELECT NEXT VALUE FOR ventas.sq_correlativo_factura`. Los triggers protegen la asignación de caja y las reglas de facturación y pagos. |
| RRHH y nómina | `payrollOperations.service.js` usa transacciones de Sequelize para altas, asignaciones, recolocaciones y generación de planillas. Las restricciones y triggers de nómina protegen períodos, estados y detalles. |

`database/03_procedures.sql` mantiene procedimientos para operaciones directas en SQL y compatibilidad con flujos anteriores. La instalación de esos procedimientos no implica que los controladores HTTP los ejecuten. La migración 12 actualiza tres procedimientos de esa capa SQL. El backend vigente conserva sus implementaciones en los servicios.

## 2. Requisitos, entorno y arranque

- Node.js 20.19 o posterior y npm.
- SQL Server accesible por TCP, normalmente en el puerto 1433.
- Base `origenes_sv` preparada y una cuenta SQL de servicio con `rol_aplicacion` y los [permisos específicos para Sequelize](docs/permisos-sequelize.md).
- Una cuenta de aplicación activa y asignada a una sucursal para los flujos autenticados.

Usa [`.env.example`](.env.example) como plantilla para `apps/backend/.env`. Conserva los secretos en el entorno local o en el almacén de secretos del despliegue.

| Variable | Configuración |
|---|---|
| `NODE_ENV` | Entorno del proceso. El valor local habitual es `development`. |
| `PORT` | Puerto HTTP del backend. Predeterminado `3000`. |
| `CORS_ORIGIN` | Orígenes permitidos, separados por comas. El valor local predeterminado es `http://127.0.0.1:5173`. |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | Servidor, puerto y base SQL. El puerto predeterminado es `1433` y la base del proyecto es `origenes_sv`. |
| `DB_USER`, `DB_PASSWORD` | Credenciales de la cuenta SQL de servicio. |
| `DB_ENCRYPT` | Habilita el cifrado salvo que se indique `false`. |
| `DB_TRUST_SERVER_CERTIFICATE` | El ejemplo local permite confiar en un certificado de desarrollo. Para validar la identidad del servidor, usa un certificado confiable y establece `false`. |
| `JWT_SECRET` | Secreto aleatorio de al menos 32 caracteres. |
| `JWT_SESSION_MINUTES` | Vigencia de la sesión, `480` minutos por defecto. |
| `DB_LOGGING` | Opción de diagnóstico de consultas. Manténla desactivada fuera de un entorno controlado. |

Desde la raíz del repositorio:

```sh
npm install
npm run dev:backend
```

`npm run dev` inicia ambos workspaces. `npm run start:backend` inicia el backend sin observación de archivos. La URL local de la API es `http://127.0.0.1:3000/api`. El frontend en modo real usa `VITE_USE_MOCK=false` y puede enviar `/api` por el proxy de Vite. Consulta la [configuración general](../../README.md) y el [despliegue del frontend](../frontend/docs/instalacion-despliegue.md).

## 3. Instalación y actualización de SQL Server

Para una base nueva, aplica los scripts de [`database/`](../../database/) en este orden:

1. `01_tables.sql` crea la base y las tablas.
2. `02_schemas.sql` organiza las tablas en sus esquemas.
3. `05_functions.sql` instala las funciones de cálculo y consulta.
4. `10_invoice_sequence.sql` crea la secuencia de facturación si falta.
5. `03_procedures.sql` instala los procedimientos y tipos usados por los flujos de negocio.
6. `04_triggers.sql` instala los triggers.
7. `06_views.sql` instala las vistas.
8. `07_security.sql` define roles y permisos.

Con `sqlcmd`, usa `-f 65001 -I -b` para leer UTF‑8, habilitar `QUOTED_IDENTIFIER` y detenerte en un error. Para los lotes con columnas calculadas e índices, establece `ANSI_NULLS`, `ANSI_PADDING`, `ANSI_WARNINGS`, `ARITHABORT` y `CONCAT_NULL_YIELDS_NULL` en `ON` y `NUMERIC_ROUNDABORT` en `OFF` en la misma sesión que ejecuta el lote. Ejecuta cada script en la instancia y base previstas. Para una base existente, respalda los objetos que se actualizarán y aplica únicamente los lotes necesarios. La secuencia puede instalarse con solo `10_invoice_sequence.sql` si falta.

Para una base local de demostración ya instalada, `09_demo_users.sql` prepara cuentas, empleados y sucursales. `08_data.sql` agrega catálogo y existencias opcionales después de que existan las cuentas de demostración. `11_demo_menu.sql` agrega un menú ampliado y requiere una sucursal activa y un usuario ADMIN o GERENTE activo. Estos scripts son para desarrollo con datos ficticios.

### Actualización de sucursales y contraseña temporal

1. Crea y verifica un respaldo completo antes de cambiar una base existente. Conserva también las definiciones instaladas de los procedimientos afectados.
2. Aplica [12_recolocacion_sucursales_rrhh.sql](../../database/12_recolocacion_sucursales_rrhh.sql). Actualiza `seguridad.sp_asegurar_permiso`, `seguridad.sp_cambiar_sucursal_sesion` y `rrhh.sp_api_guardar_empleado`.
3. Aplica [13_password_onboarding.sql](../../database/13_password_onboarding.sql). Si falta la columna, agrega `seguridad.usuario.debe_cambiar_password` como `BIT NOT NULL` con valor predeterminado `0`, conservando las cuentas existentes.
4. Comprueba las definiciones, la columna y las membresías efectivas. La preparación de sucursales de demostración y su inventario es una carga independiente.

## 4. Seguridad y contratos HTTP

`GET /api/health` permite consultar la disponibilidad HTTP. Los módulos de negocio requieren una sesión. El cliente envía el JWT en `Authorization: Bearer <token>`. El servidor verifica la firma y la vigencia, comprueba la sesión en SQL y resuelve el rol y la sucursal consultada. La autenticación de usuarios de la aplicación es independiente de la cuenta SQL usada para conectar Sequelize.

Las consultas de modelos usan las condiciones y los parámetros que genera Sequelize. Las operaciones SQL directas deben parametrizar cualquier valor variable. Mantén la cuenta de servicio con mínimo privilegio y usa una cuenta administrativa separada para el esquema. Las respuestas de negocio usan `{ success: true, data }` y, cuando aplica, `pagination`. Los errores usan `{ success: false, message }`, con mensajes públicos y sin detalles SQL internos.

### Autenticación y sucursales

| Rutas bajo `/api` | Contrato |
|---|---|
| `POST /auth/login` | Recibe correo y contraseña. Devuelve el usuario y el JWT si las credenciales son válidas. |
| `GET /auth/me`, `POST /auth/logout` | Consultan el perfil o cierran la sesión. |
| `POST /auth/register` | ADMIN registra una cuenta vinculada a empleado y sucursal. |
| `POST /auth/change-password` | Recibe `currentPassword` y `newPassword`. Al actualizar la clave revoca las sesiones del usuario. |
| `POST /auth/employees/:employeeId/password` | ADMIN asigna una contraseña temporal a un empleado elegible. Recibe `temporaryPassword`. |
| `POST /auth/switch-branch` | Solo ADMIN con cambio habilitado. Recibe `branchId`, rota el token y devuelve la sesión actualizada. |
| `GET /branches`, `GET /branches/:id` | ADMIN y RRHH consultan sucursales activas. Los demás roles solo consultan su sucursal asignada. |

Las altas desde RRHH y los restablecimientos administrativos activan `mustChangePassword` en la respuesta de sesión. Mientras la marca está activa, el acceso a los módulos se rechaza con HTTP 403 y el frontend dirige a `/cambiar-password`. La sesión conserva por separado `assignedBranchId` y `branchId`. Cambiar el segundo no modifica la asignación laboral.

### POS y ventas

`/api/sales` está disponible para ADMIN, GERENTE y CAJERO. La anulación requiere ADMIN o GERENTE.

- `GET /`, `GET /:id` y `GET /summary/daily` consultan ventas, detalle y resumen diario en el contexto de sucursal.
- `POST /` recibe el pedido, comprobante y datos del cobro. El registro valida el turno, las cantidades y las existencias, y guarda el pedido, la factura, el pago y los movimientos asociados. `ventas.sq_correlativo_factura` genera el número del comprobante.
- `PATCH /:id/void` solicita la anulación de una venta.
- Los medios admitidos son efectivo, tarjeta y digital. Tarjeta y digital registran una referencia. El sistema conserva el cobro indicado y su conciliación en Caja. Los comprobantes de demostración carecen de validez fiscal y los registros de tarjeta o digital no acreditan procesamiento externo.

El cuerpo de la venta incluye `turnoId`, `tipoComprobante`, `metodoPago`, partidas en `items` (`productId`, `quantity`) e `idempotencyKey`. Efectivo requiere `montoRecibido`. Tarjeta y digital requieren `referencia`. La respuesta devuelve el correlativo, las partidas, subtotal, IVA, total y datos del pago.

### Inventario, Productos y Recetas

| Prefijo | Operaciones |
|---|---|
| `/api/inventory` | `GET /`, `/:id`, `/alerts/low-stock` y `/movements` consultan insumos, alertas y movimientos. `POST /`, `PUT /:id` y `DELETE /:id` administran insumos. `POST /:id/adjust` registra el conteo físico y su motivo. |
| `/api/products` y `/api/recipes/products` | Lectura de catálogo y detalle para sesiones autenticadas. Alta, edición y baja lógica para ADMIN y GERENTE. |
| `/api/recipes` | Lista, detalle y consulta por producto. ADMIN y GERENTE administran las recetas y sus ingredientes. |

La API de Inventario permite lecturas a ADMIN, GERENTE, CAJERO, BODEGA, COMPRAS y RRHH. La navegación del frontend no ofrece Inventario a RRHH. La administración de insumos corresponde a ADMIN y GERENTE, y el ajuste de existencias también admite BODEGA. Las compras generan entradas y las ventas generan salidas para la sucursal. Los productos elaborados dependen de sus ingredientes y los empacados se vinculan a un insumo de reventa.

### Compras y Proveedores

Prefijo `/api/purchases`, roles ADMIN, GERENTE y COMPRAS.

| Método y ruta relativa | Responsabilidad |
|---|---|
| `GET /suppliers`, `POST /suppliers`, `PUT /suppliers/:id` | Listado con filtro opcional `active`, alta y edición de proveedor, incluido el estado activo. |
| `GET /`, `GET /:id` | Historial paginado de la sucursal y detalle. |
| `POST /` | Registro de compra. Recibe proveedor, fecha, documento, categoría, condición de pago y partidas con paquetes, unidades por paquete y costo por paquete. |
| `GET /payables`, `PATCH /:id/pay` | Consulta de saldos pendientes y registro de pago de proveedor. |

El servicio de Compras registra, recibe y factura mediante modelos de Sequelize en una transacción. La compra de contado registra el pago en la misma operación. La de crédito conserva el saldo y su vencimiento. La combinación de proveedor y número de factura se verifica dentro de la transacción y devuelve un conflicto si ya existe. Las fechas de compra y vencimiento se exponen como `YYYY-MM-DD`. El flujo de Compras acepta efectivo, transferencia, tarjeta y cheque. El nombre del contacto es obligatorio en el registro simulado y en el real. El backend lo recibe en `contact` al crear o editar el proveedor.

La API admite `PATCH /purchases/:id/pay`, donde `id` identifica la compra al crédito de la sucursal consultada. El cuerpo requiere `paymentMethod` (`efectivo`, `transferencia`, `tarjeta` o `cheque`) y admite `amount` como importe positivo que no exceda el saldo. Si se omite `amount`, se registra el saldo completo. La respuesta devuelve el detalle actualizado de la compra con `{ success: true, data }`. La interfaz envía el saldo completo en modo real. El registro del pago no realiza transferencias externas. [Integración de Compras del frontend](../frontend/docs/integracion-backend-compras.md)

### Caja

Prefijo `/api/cash-register`, roles ADMIN, GERENTE y CAJERO. La caja física debe estar habilitada en la sucursal y el responsable debe tener una asignación activa. La apertura usa el empleado autenticado. ADMIN y GERENTE pueden consultar los turnos de la sucursal y cada cajero consulta sus turnos. La apertura, cierre y movimientos de la interfaz operan sobre el turno propio.

| Método y ruta relativa | Entrada o respuesta principal |
|---|---|
| `GET /available` | Cajas físicas disponibles, con `id` y `numero`. |
| `GET /status` | `abierta`, `caja` y `ultimoCierre`. |
| `POST /open` | `cajaId`, `montoInicial` y, si se envía, `cajeroId` propio. Devuelve el estado actualizado. |
| `GET /current`, `GET /summary` | Turno con `efectivoEsperado`, `tarjetaEsperada` y `digitalEsperado`. |
| `GET /`, `GET /:id`, `GET /active`, `GET /history` | Listado de cajas físicas, detalle de caja, turnos abiertos e historial de cierres. |
| `GET /:id/activity` | Actividad del turno, incluidos cobros y movimientos manuales. |
| `GET /movements`, `POST /movements` | Lista de movimientos o registro con `turnoId`, `tipo`, `monto` y `concepto`. |
| `POST /close` | `turnoId`, `efectivoContado`, `tarjetaContada`, `digitalContado` y `observacion`. |

El efectivo esperado suma fondo inicial, cobros en efectivo e ingresos manuales, y resta retiros. Tarjeta y digital se concilian por separado. Los movimientos manuales quedan asociados al turno. El servicio comprueba propietario, importe y saldo. El trigger de turnos exige una asignación activa en la sucursal de la caja. El cierre recalcula los montos bajo bloqueo y exige observación ante diferencias. Para diagnosticar disponibilidad local, revisa los identificadores de caja y sucursal en `caja.caja`, y la vigencia de la asignación en `rrhh.asignacion_sucursal`.

### Recursos Humanos y Nómina

Prefijo `/api/payroll`, roles ADMIN y RRHH.

| Método y ruta relativa | Entrada o respuesta principal |
|---|---|
| `GET /employees`, `GET /employees/:id` | Empleados de la sucursal y su detalle. |
| `POST /employees`, `PUT /employees/:id` | `nombre`, `dui`, `correo`, `cargo`, `salarioMensual`, `fechaIngreso` y estado según operación. El alta recibe `accessRole` y `temporaryPassword`. En edición, `branchId` permite solicitar un traslado. |
| `DELETE /employees/:id` | Baja lógica con conservación del historial. |
| `POST /periods`, `POST /generate` | Año, mes y quincena para generar planilla. |
| `GET /`, `GET /periods` | Historial de planillas quincenales de la sucursal consultada. |
| `GET /:id`, `GET /periods/:id` | Detalle de una planilla, con empleados e importes guardados. |
| `GET /:id/payslip/:employeeId` | Detalle de la boleta para el empleado del período. |
| `PATCH /periods/:id/pay`, `PATCH /:id/pay`, `DELETE /:id` | Cambio de estado a pagada o anulación según el estado del registro. |

**`GET /api/payroll`** y **`GET /api/payroll/:id`** requieren un token Bearer y rol ADMIN o RRHH. La sucursal se toma de la sesión.

- **Listado.** No recibe parámetros de ruta ni filtros de consulta. Devuelve `200` con `{ success: true, data: [...] }`, ordenado por fecha de inicio del período descendente. La lista puede estar vacía. Cada registro contiene `id`, `periodo`, `fechaGeneracion`, `totalLiquido`, `totalBruto`, `totalDeducciones` y `estado`. `periodo` tiene el formato `YYYY-MM-DD al YYYY-MM-DD` y `fechaGeneracion` usa `YYYY-MM-DD`.
- **Detalle.** `id` es el identificador entero positivo de la planilla. Devuelve `200` con `{ success: true, data: { ... } }`. `data` incluye los campos del listado, el indicador `calculoAcademico` y `empleados`. Cada fila de `empleados` incluye `id`, `nombre`, `cargo`, `regla_version`, `salarioQuincenal`, `isss`, `afp`, `renta`, `totalDeducciones` y `liquidoPagar`. Devuelve `400` si el identificador es inválido y `404` si la planilla no existe o queda fuera del historial quincenal visible de la sucursal.
- Ambas rutas devuelven `401` si no hay una sesión válida y `403` si el rol no está autorizado. Las rutas bajo `/periods` son equivalentes para estas lecturas.

El alta crea el empleado, la asignación y su cuenta con rol y contraseña temporal en una misma transacción. La recolocación finaliza la asignación anterior, registra la nueva, sincroniza la sucursal de la cuenta y revoca las sesiones afectadas. Se rechaza el traslado si hay un turno abierto del empleado en la sucursal de origen. La baja conserva el historial. Las planillas admiten el registro del estado de pago y la anulación de planillas elegibles.

La planilla quincenal genera o reutiliza un período exacto. El bruto corresponde al salario mensual dividido entre dos. Requiere configuraciones vigentes de ISSS, AFP y renta, y rechaza quincenas futuras, duplicadas o con asignaciones parciales que requieren otro cálculo. El período utiliza el fin de la quincena como fecha de pago inicial. La deducción de renta se calcula sobre el bruto menos ISSS y AFP, según las tasas y topes configurados. Los registros mensuales previos quedan fuera del historial quincenal de esta integración. Marcar una planilla pagada registra su estado administrativo y no acredita una transferencia. Las reglas quincenales son académicas y requieren validación antes de usarse para nómina real.

## 5. Limitaciones y documentación relacionada

Consulta las [limitaciones vigentes](../frontend/docs/documentacion-tecnica.md#limitaciones-vigentes), el [contrato HTTP del frontend](../frontend/docs/api.md) y los [permisos por objeto y columna](docs/permisos-sequelize.md).
