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

El backend usa Node.js, Express, Sequelize y Tedious para SQL Server. Sequelize abre la conexión y ejecuta las consultas parametrizadas. Las operaciones que modifican varios registros relacionados, como ventas, compras y cierres, se coordinan mediante procedimientos y transacciones. El arranque comprueba la conexión y requiere el esquema instalado.

## 2. Requisitos, entorno y arranque

- Node.js 20.19 o posterior y npm.
- SQL Server accesible por TCP, normalmente en el puerto 1433.
- Base `origenes_sv` preparada y un usuario de servicio de SQL asociado a `rol_aplicacion`.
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

## 4. Seguridad y contratos HTTP

`GET /api/health` permite consultar la disponibilidad HTTP. Los módulos de negocio requieren una sesión. El cliente envía el JWT en `Authorization: Bearer <token>`. El servidor verifica la firma y la vigencia, comprueba la sesión en SQL y resuelve el rol y la sucursal consultada. La autenticación de usuarios de la aplicación es independiente de la cuenta SQL usada para conectar Sequelize.

Las consultas pasan parámetros con `bind`. La cuenta SQL de servicio debe operar con los permisos de `rol_aplicacion`. Reserva la instalación del esquema para una cuenta administrativa. Las respuestas de éxito usan `{ success: true, data }` en los flujos de negocio, con metadatos adicionales cuando el contrato los incluye. Los errores usan `{ success: false, message }`, con mensajes públicos para reglas conocidas y texto genérico para fallos internos.

### Autenticación y sucursales

| Rutas bajo `/api` | Contrato |
|---|---|
| `POST /auth/login` | Recibe correo y contraseña. Devuelve el usuario y el JWT si las credenciales son válidas. |
| `GET /auth/me`, `POST /auth/logout` | Consultan el perfil o cierran la sesión. |
| `POST /auth/register` | Alta de cuenta con rol ADMIN. Vincula una sucursal y un empleado. |
| `POST /auth/switch-branch` | Cambia la sucursal consultada cuando el usuario tiene permiso. Devuelve una sesión actualizada. |
| `GET /branches`, `GET /branches/:id` | Consultan las sucursales visibles según el contexto del usuario. |

### POS y ventas

`/api/sales` está disponible para ADMIN, GERENTE y CAJERO. La anulación requiere ADMIN o GERENTE.

- `GET /`, `GET /:id` y `GET /summary/daily` consultan ventas, detalle y resumen diario en el contexto de sucursal.
- `POST /` recibe el pedido, comprobante y datos del cobro. El registro valida el turno, las cantidades y las existencias, y guarda el pedido, la factura, el pago y los movimientos asociados. `ventas.sq_correlativo_factura` genera el número del comprobante.
- `PATCH /:id/void` solicita la anulación de una venta.
- Los medios admitidos son efectivo, tarjeta y digital. Tarjeta y digital registran una referencia. El sistema conserva el cobro indicado y su conciliación en Caja. Los comprobantes de demostración carecen de validez fiscal y los registros de tarjeta o digital no acreditan procesamiento externo.

### Inventario, Productos y Recetas

| Prefijo | Operaciones |
|---|---|
| `/api/inventory` | `GET /`, `/:id`, `/alerts/low-stock` y `/movements` consultan insumos, alertas y movimientos. `POST /`, `PUT /:id` y `DELETE /:id` administran insumos. `POST /:id/adjust` registra el conteo físico y su motivo. |
| `/api/products` y `/api/recipes/products` | Lectura de catálogo y detalle para sesiones autenticadas. Alta, edición y baja lógica para ADMIN y GERENTE. |
| `/api/recipes` | Lista, detalle y consulta por producto. ADMIN y GERENTE administran las recetas y sus ingredientes. |

Inventario permite lecturas a ADMIN, GERENTE, CAJERO, BODEGA y COMPRAS. La administración de insumos corresponde a ADMIN y GERENTE, y el ajuste de existencias también admite BODEGA. Las compras generan entradas y las ventas generan salidas para la sucursal. Los productos elaborados dependen de sus ingredientes y los empacados se vinculan a un insumo de reventa.

### Compras y Proveedores

Prefijo `/api/purchases`, roles ADMIN, GERENTE y COMPRAS.

| Método y ruta relativa | Responsabilidad |
|---|---|
| `GET /suppliers`, `POST /suppliers`, `PUT /suppliers/:id` | Listado con filtro opcional `active`, alta y edición de proveedor, incluido el estado activo. |
| `GET /`, `GET /:id` | Historial paginado de la sucursal y detalle. |
| `POST /` | Registro de compra. Recibe proveedor, fecha, documento, categoría, condición de pago y partidas con paquetes, unidades por paquete y costo por paquete. |
| `GET /payables`, `PATCH /:id/pay` | Consulta de saldos pendientes y registro de pago de proveedor. |

El procedimiento de la API realiza el registro, la recepción y la factura en una transacción. La compra de contado registra el pago en la misma operación. La de crédito conserva el saldo y su vencimiento. La combinación de proveedor y número de factura se verifica dentro de la transacción y devuelve un conflicto si ya existe. Las fechas de compra y vencimiento se exponen como `YYYY-MM-DD`. El flujo de Compras acepta efectivo, transferencia, tarjeta y cheque. El nombre del contacto es obligatorio en el registro simulado y en el real. El backend lo recibe en `contact` al crear o editar el proveedor.

La API admite `PATCH /purchases/:id/pay`, donde `id` identifica la compra al crédito de la sucursal consultada. El cuerpo requiere `paymentMethod` (`efectivo`, `transferencia`, `tarjeta` o `cheque`) y admite `amount` como importe positivo que no exceda el saldo. Si se omite `amount`, se registra el saldo completo. La respuesta devuelve el detalle actualizado de la compra con `{ success: true, data }`. La interfaz envía el saldo completo en modo real. El registro del pago no realiza transferencias externas. [Integración de Compras del frontend](../frontend/docs/integracion-backend-compras.md)

### Caja

Prefijo `/api/cash-register`, roles ADMIN, GERENTE y CAJERO. La caja física debe estar habilitada en la sucursal y el responsable debe tener una asignación activa. La apertura usa el empleado autenticado. ADMIN y GERENTE pueden consultar los turnos de la sucursal y cada cajero consulta sus turnos. La apertura, cierre y movimientos de la interfaz operan sobre el turno propio.

| Método y ruta relativa | Entrada o respuesta principal |
|---|---|
| `GET /available` | Cajas físicas disponibles, con `id` y `numero`. |
| `GET /status` | `abierta`, `caja` y `ultimoCierre`. |
| `POST /open` | `cajaId`, `montoInicial` y, si se envía, `cajeroId` propio. Devuelve el estado actualizado. |
| `GET /current`, `GET /summary` | Turno con `efectivoEsperado`, `tarjetaEsperada` y `digitalEsperado`. |
| `GET /`, `GET /:id`, `GET /active`, `GET /history` | Turnos, detalle, turnos abiertos e historial de cierres. |
| `GET /:id/activity` | Actividad del turno, incluidos cobros y movimientos manuales. |
| `GET /movements`, `POST /movements` | Lista de movimientos o registro con `turnoId`, `tipo`, `monto` y `concepto`. |
| `POST /close` | `turnoId`, `efectivoContado`, `tarjetaContada`, `digitalContado` y `observacion`. |

El efectivo esperado suma fondo inicial, cobros en efectivo e ingresos manuales, y resta retiros. Tarjeta y digital se concilian por separado. Los movimientos manuales quedan asociados al turno. El procedimiento comprueba propietario, importe y saldo. El cierre recalcula los montos bajo bloqueo y exige observación ante diferencias. Para diagnosticar disponibilidad local, revisa los identificadores de caja y sucursal en `caja.caja`, y la vigencia de la asignación en `rrhh.asignacion_sucursal`.

### Recursos Humanos y Nómina

Prefijo `/api/payroll`, roles ADMIN y RRHH.

| Método y ruta relativa | Entrada o respuesta principal |
|---|---|
| `GET /employees`, `GET /employees/:id` | Empleados de la sucursal y su detalle. |
| `POST /employees`, `PUT /employees/:id` | Nombre, DUI, correo, cargo, salario mensual, fecha de ingreso y estado según operación. |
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

El alta de empleado lo asigna a la sucursal consultada. La cuenta para iniciar sesión se administra por separado. El catálogo de cargos admite los valores del formulario y el procedimiento crea los cargos previstos si faltan. La baja conserva los datos históricos y protege la propia cuenta y a empleados con turno abierto.

La planilla quincenal genera o reutiliza un período exacto. El bruto corresponde al salario mensual dividido entre dos. Requiere configuraciones vigentes de ISSS, AFP y renta, y rechaza quincenas futuras, duplicadas o con asignaciones parciales que requieren otro cálculo. El período utiliza el fin de la quincena como fecha de pago inicial. La deducción de renta se calcula sobre el bruto menos ISSS y AFP, según las tasas y topes configurados. Los registros mensuales previos quedan fuera del historial quincenal de esta integración. Marcar una planilla pagada registra su estado administrativo y no acredita una transferencia. Las reglas quincenales son académicas y requieren validación antes de usarse para nómina real.
