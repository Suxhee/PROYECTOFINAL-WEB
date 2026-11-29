# Backend Orígenes SV — integración con SQL Server

API REST de Orígenes SV, construida con Node.js, Express y Sequelize para SQL Server.

## Inicio local

1. Instalar Node.js 22.16 o posterior compatible. En `apps/backend`: `npm ci`.
2. Copiar `.env.example` a `.env` y completar los datos reales de la instancia SQL Server. No subir `.env` a Git. Para una instancia con nombre, usar su host y puerto TCP real (habilitar TCP/IP según administración de SQL Server). No asumir que el puerto es 1433.
3. Preparar SQL Server según [la guía de base de datos](../../database/README.md). Para una instalación nueva, ejecutar 01, 02, 05, 03, 04, 06 y 07 en ese orden. Las tablas, procedimientos y permisos de Caja y RRHH ya están incorporados. Si la base existente recibió las migraciones anteriores, no repetirlas; si no, recuperar las migraciones históricas y revisar el esquema antes de actualizar. No ejecutar los scripts de instalación sobre una base existente. No hay sincronización automática de Sequelize.
4. Usar una cuenta SQL de servicio asociada a `rol_aplicacion`, según `database/07_security.sql`. No usar una cuenta administradora en producción. La API comprueba roles y sucursal; los procedimientos aplican sus propias validaciones. No se otorga lectura de `password_hash` a `rol_aplicacion`.
5. La base debe tener sucursales, empleados, asignaciones, cajas y usuarios reales de prueba. Si no existe ninguna cuenta, crear el primer ADMIN mediante `node scripts/create-first-admin.js` desde `apps/backend`, configurando temporalmente en el entorno `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_BRANCH_ID`, `ADMIN_EMPLOYEE_ID`. No se crean datos ni credenciales ficticias automáticamente. El empleado y la sucursal deben existir y cumplir las restricciones del procedimiento.
6. Generar JWT_SECRET aleatorio (mínimo 32 caracteres) con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Guardarlo solo en `.env`. `DB_TRUST_SERVER_CERTIFICATE=true` es solo para una instancia local de desarrollo con certificado autofirmado; usar certificado válido y false en producción.
7. `npm run dev` desde `apps/backend`. Comprobar `GET http://127.0.0.1:3000/api/health`.
8. En otra terminal desde la raíz, ejecutar `cd apps/frontend` y `npm install`. Crear `.env` a partir de `.env.example` solo si no existe y configurar `VITE_API_URL=/api` y `VITE_USE_MOCK=false`. Ejecutar `npm run dev`. El proxy de Vite conecta `/api` con el backend. No hay `package.json` en la raíz; ejecutar cada aplicación desde su carpeta.

## Alcance y pendientes

- Auth: login bcrypt, JWT, sesión persistida como hash, validación de sesión y roles, perfil, alta de cuenta por admin, logout.
- Caja: cajas disponibles y activas, apertura/cierre por usuario autenticado, historial, resumen por medio de pago, ingresos y retiros de efectivo, movimientos y conciliación. Las operaciones usan SQL Server; falta validar todos los flujos reales.
- Inventario y recetas: consultas, alertas, movimientos, productos y detalles de receta; ajuste físico por procedimiento y nota. CRUD de catálogo/recetas pendiente: hay campos obligatorios y relaciones que los formularios no envían.
- Compras: consultas de proveedores, compras paginadas, detalle y cuentas por pagar. Alta/edición de proveedor, registro y pago pendientes (faltan campos de contacto, factura y medios de pago, y preservar paquete/unidades/costo en el contrato). No se inventa categoría o tipo de documento que no existe en SQL.
- RRHH: alta, consulta, edición y baja lógica de empleados; generación, historial y detalle de planillas quincenales y boletas. Requiere deducciones vigentes configuradas. El cálculo es académico, no valida la renta progresiva ni sirve para pagos reales sin revisión. El pago de planillas sigue pendiente.
- Ventas: consultas de pedidos, detalle y resumen facturado pagado. Registro/anulación pendientes de transacción conjunta pedido, factura, cobro e inventario. El POS real ya bloqueaba ventas; se conserva ese bloqueo. El esquema no vincula productos de reventa a stock; no inventar existencias.
- Los endpoints pendientes contestan HTTP 501 explícitamente. No se considera un backend completo ni listo para producción.
- Caja y RRHH conservan estilos y componentes; se adaptaron formularios, contratos de API y condiciones que ocultaban funciones en modo real. El modo mock sigue disponible con `VITE_USE_MOCK=true`.

## Verificación

Desde la raíz, ejecutar `node --test apps/backend/tests/sql-adapters.test.js` y `node --test apps/frontend/tests/caja-rrhh-contratos.test.js apps/frontend/tests/caja.test.js apps/frontend/tests/rrhh.test.js`. Estas pruebas usan dobles de acceso SQL o mocks; no sustituyen pruebas de integración con SQL Server. No se ha validado una instalación limpia ni todos los flujos en una instancia real. Consultar [contratos de Caja y RRHH](docs/contratos-caja-rrhh.md) para los endpoints, datos necesarios y pruebas funcionales.
