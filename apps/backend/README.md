# Backend Orígenes SV — integración con SQL Server

API REST construida con Node.js, Express y Sequelize para SQL Server. El backend forma parte de los workspaces npm configurados en la raíz del monorepo.

## Requisitos

- Node.js 22.16 o posterior compatible (recomendado); los workspaces declaran un mínimo de 20.19.0.
- npm y una instancia accesible de SQL Server (local o en Docker).
- Base de datos creada, datos iniciales y una cuenta SQL con los permisos necesarios.

## Instalación

Desde la raíz del repositorio:

```sh
npm install
```

Preparar SQL Server según la [guía de base de datos](../../database/README.md). Para una instalación nueva, ejecutar los scripts 01, 02, 05, 03, 04, 06 y 07 en ese orden. Las correcciones de Caja y RRHH y sus permisos están incorporados. No ejecutar estos scripts sobre una base existente. Si la base ya recibió las migraciones anteriores, no repetirlas; de lo contrario, respaldar y revisar el esquema antes de aplicar las migraciones históricas. Sequelize no crea ni altera las tablas automáticamente.

## Variables de entorno

Crear `apps/backend/.env` a partir de `.env.example` si aún no existe, sin sobrescribir una configuración local existente. Ajustar los valores a la instancia:

```dotenv
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://127.0.0.1:5173
DB_HOST=127.0.0.1
DB_PORT=1434
DB_NAME=OrigenesSV
DB_USER=
DB_PASSWORD=
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=true
JWT_SECRET=
JWT_SESSION_MINUTES=480
```

- Completar `DB_NAME` con el nombre real de la base (por ejemplo, `OrigenesSV_Dev` si se instaló con ese nombre).
- `DB_PORT` es el puerto TCP publicado en el host. En Docker, el mapeo `1434:1433` corresponde al puerto 1434 del host y al 1433 del contenedor. Para una instancia con nombre, comprobar el puerto TCP real.
- Usar una cuenta de servicio asociada a `rol_aplicacion`, según `database/07_security.sql`, en vez de una cuenta administradora en producción. La API valida roles y sucursal; los procedimientos aplican sus propias restricciones. No se concede lectura directa de `password_hash` a ese rol.
- `DB_TRUST_SERVER_CERTIFICATE=true` se reserva para desarrollo local con certificado autofirmado. En producción usar un certificado válido y mantener su verificación (`false`).
- `JWT_SESSION_MINUTES` define la duración de la sesión en minutos (480 equivale a ocho horas). Generar un secreto aleatorio de al menos 32 caracteres con:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Guardar el resultado únicamente en `JWT_SECRET` dentro de `.env`. Nunca publicar los archivos `.env` ni compartir sus secretos.

En Windows se puede editar desde la raíz con `notepad apps\\backend\\.env`; en Linux, con `nano apps/backend/.env`.

En `apps/frontend/.env` (crear a partir de su `.env.example` si no existe), configurar:

```dotenv
VITE_API_URL=/api
VITE_USE_MOCK=false
```

Con `false` el frontend utiliza el backend real; con `true`, el modo de demostración.

## Datos iniciales y primer administrador

La base necesita sucursales, empleados, asignaciones, cajas y usuarios. Si aún no existe ninguna cuenta, desde `apps/backend` configurar temporalmente las variables de entorno `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_BRANCH_ID` y `ADMIN_EMPLOYEE_ID`, y ejecutar:

```sh
node scripts/create-first-admin.js
```

El empleado y la sucursal deben existir y cumplir las restricciones del procedimiento. No se crean datos ni credenciales ficticias automáticamente.

## Ejecutar frontend y backend

Iniciar SQL Server (por ejemplo, mediante Docker Compose si se usa esa configuración). Desde la raíz:

```sh
npm run dev
```

El comando inicia ambas aplicaciones. Con los puertos predeterminados:

- Frontend: http://127.0.0.1:5173
- API: http://127.0.0.1:3000/api
- Comprobación de salud: http://127.0.0.1:3000/api/health

El proxy de Vite comunica `/api` con el backend. Presionar `Ctrl+C` para detener los servidores. El lanzador de la raíz permite configurar `BACKEND_PORT` y `FRONTEND_PORT`; mantener el origen CORS y el proxy coherentes si se cambian.

### Ejecutar únicamente el backend

Desde la raíz:

```sh
npm run dev:backend
```

También se puede ejecutar `npm run dev` desde `apps/backend`; en ese caso se utiliza `PORT` del `.env` o el valor predeterminado 3000. Para ejecutar solo el frontend desde la raíz, usar `npm run dev:frontend`.

El backend comprueba la conexión a SQL Server antes de arrancar. La base especificada en `DB_NAME` debe existir.

## Alcance y pendientes

- Auth: login bcrypt, JWT, sesión persistida como hash, validación de sesión y roles, perfil, alta de cuenta por admin, logout.
- Caja: cajas disponibles y activas, apertura/cierre por usuario autenticado, historial, resumen por medio de pago, ingresos y retiros de efectivo, movimientos y conciliación. Las operaciones usan SQL Server; falta validar todos los flujos reales.
- Inventario y recetas: consultas, alertas, movimientos, productos y detalles de receta; ajuste físico por procedimiento y nota. CRUD de catálogo/recetas pendiente: hay campos obligatorios y relaciones que los formularios no envían.
- Compras: consultas de proveedores, compras paginadas, detalle y cuentas por pagar. Alta/edición de proveedor, registro y pago pendientes (faltan campos de contacto, factura y medios de pago, y preservar paquete/unidades/costo en el contrato). No se inventa categoría o tipo de documento que no existe en SQL.
- RRHH: alta, consulta, edición y baja lógica de empleados; generación, historial y detalle de planillas quincenales y boletas. Requiere deducciones vigentes configuradas. El cálculo es académico, no valida la renta progresiva ni sirve para pagos reales sin revisión. El pago de planillas sigue pendiente.
- Ventas: consultas de pedidos, detalle y resumen facturado pagado. Registro/anulación pendientes de transacción conjunta pedido, factura, cobro e inventario. El POS real ya bloqueaba ventas; se conserva ese bloqueo. El esquema no vincula productos de reventa a stock; no inventar existencias.
- Los endpoints pendientes contestan HTTP 501 explícitamente. No se considera un backend completo ni listo para producción.
- Caja y RRHH conservan estilos y componentes; se adaptaron formularios, contratos de API y condiciones que ocultaban funciones en modo real. El modo mock sigue disponible con `VITE_USE_MOCK=true`.

La aplicación valida la conexión a SQL Server al iniciar. La base especificada
en `DB_NAME` debe existir; Sequelize no crea ni migra el esquema
automáticamente.

## Estado de integración frontend/backend

El proxy del frontend y los adaptadores de rutas/campos no sustituyen la
implementación pendiente de la capa de datos. En el backend actual,
`models/index.model.js` exporta modelos con nombres del esquema SQL, como
`Producto`, `Pedido`, `TurnoCaja` y `Empleado`, mientras algunos controladores
usan nombres distintos, por ejemplo `Product`, `Sale`, `CashRegisterSession` y
`Employee`. Esas rutas requieren alinear primero los modelos y controladores.

La venta POS real sigue deshabilitada: `sales.service.js` exporta
`registerSale(saleData, repository)`, pero no hay un repositorio conectado y el
controlador aún llama a `createSale()`. La capa de planillas también está
pendiente de alineación: el controlador invoca `calculateEmployeePayroll`,
mientras el servicio exporta `calculatePayroll` y requiere un repositorio.
Además, el formulario de productos todavía no selecciona el `inventoryItemId`
necesario para registrar productos de reventa.

El frontend adapta contratos que sí están definidos (por ejemplo, las fechas de
planilla y los montos de cierre Bitcoin/Chivo). Sin embargo, inventario por
sucursal, altas de productos de reventa y los módulos que dependen de los
modelos anteriores no se consideran operativos hasta completar esa alineación.
La pantalla de inicio de sesión también está pendiente; las rutas protegidas
siguen requiriendo un token válido.
## Verificación

Desde la raíz, ejecutar `node --test apps/backend/tests/sql-adapters.test.js` y `node --test apps/frontend/tests/caja-rrhh-contratos.test.js apps/frontend/tests/caja.test.js apps/frontend/tests/rrhh.test.js`. Estas pruebas usan dobles de acceso SQL o mocks; no sustituyen pruebas de integración con SQL Server. No se ha validado una instalación limpia ni todos los flujos en una instancia real. Consultar [contratos de Caja y RRHH](docs/contratos-caja-rrhh.md) para los endpoints, datos necesarios y pruebas funcionales.
