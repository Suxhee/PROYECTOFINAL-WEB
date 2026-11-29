# Backend Orígenes SV — integración con SQL Server

Base: `develop` del archivo `Proyecto-develop-actualizado.zip` (commit afd6b58 según la consola compartida).

## Inicio local

1. Instalar Node.js 22.16 o posterior compatible. En `apps/backend`: `npm ci`.
2. Copiar `.env.example` a `.env` y completar los datos reales de la instancia SQL Server. No subir `.env` a Git. Para una instancia con nombre, usar su host y puerto TCP real (habilitar TCP/IP según administración de SQL Server). No asumir que el puerto es 1433.
3. La base existente debe tener el esquema de los scripts del equipo. Si es nueva, el administrador debe revisar y ejecutar `01_tables.sql`, `02_schemas.sql`, `05_functions.sql`, `03_procedures.sql`, `04_triggers.sql`, `06_views.sql`, `07_security.sql`, y finalmente `08_api_read_permissions.sql`. Se antepone 05 porque 03 utiliza sus funciones. No volver a ejecutar 01/02 sobre una base existente: crean tablas/esquemas. No hay sincronización automática ni borrado de datos.
4. Usar una cuenta SQL de servicio asociada a `rol_aplicacion`. El script 08 añade solo permisos de consulta para esta integración. No se otorga lectura de `password_hash` ni privilegios de administrador. La aplicación verifica roles y sucursal; los procedimientos verifican permisos para escrituras.
5. La base debe tener sucursales, empleados, asignaciones, cajas y usuarios reales de prueba. Si no existe ninguna cuenta, crear el primer ADMIN mediante `node scripts/create-first-admin.js` desde `apps/backend`, configurando temporalmente en el entorno `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_BRANCH_ID`, `ADMIN_EMPLOYEE_ID`. No se crean datos ni credenciales ficticias automáticamente. El empleado y la sucursal deben existir y cumplir las restricciones del procedimiento.
6. Generar JWT_SECRET aleatorio (mínimo 32 caracteres) con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Guardarlo solo en `.env`. `DB_TRUST_SERVER_CERTIFICATE=true` es solo para una instancia local de desarrollo con certificado autofirmado; usar certificado válido y false en producción.
7. `npm run dev` desde `apps/backend`. Comprobar `GET http://127.0.0.1:3000/api/health`.
8. En otra terminal, `cd apps/frontend`, `npm install`, copiar `.env.example` a `.env` y `npm run dev`. El proxy Vite utiliza `/api`. No se restaura el package.json raíz eliminado en develop. También se puede usar `node scripts/dev.mjs` desde raíz tras instalar ambas dependencias.

## Alcance y pendientes

- Auth: login bcrypt, JWT, sesión persistida como hash, validación de sesión y roles, perfil, alta de cuenta por admin, logout.
- Caja: cajas disponibles, apertura/cierre por usuario autenticado, resumen por medio de pago, último cierre e historial propio. No se implementan ingresos/retiros manuales: el esquema no contiene una tabla de movimientos de efectivo independiente.
- Inventario y recetas: consultas, alertas, movimientos, productos y detalles de receta; ajuste físico por procedimiento y nota. CRUD de catálogo/recetas pendiente: hay campos obligatorios y relaciones que los formularios no envían.
- Compras: consultas de proveedores, compras paginadas, detalle y cuentas por pagar. Alta/edición de proveedor, registro y pago pendientes (faltan campos de contacto, factura y medios de pago, y preservar paquete/unidades/costo en el contrato). No se inventa categoría o tipo de documento que no existe en SQL.
- RRHH: consultas de empleados asignados a sucursal, planillas y boletas; generación solo con período PENDIENTE previamente configurado y reglas SQL existentes, anulación por procedimiento. CRUD de empleados y pago de planillas pendientes. No se calculan deducciones ficticias.
- Ventas: consultas de pedidos, detalle y resumen facturado pagado. Registro/anulación pendientes de transacción conjunta pedido, factura, cobro e inventario. El POS real ya bloqueaba ventas; se conserva ese bloqueo. El esquema no vincula productos de reventa a stock; no inventar existencias.
- Los endpoints pendientes contestan HTTP 501 explícitamente. No se considera un backend completo ni listo para producción.
- No se modifica el diseño visual existente, salvo pantalla mínima de login y selector de caja física, necesarios para autenticación y operación real. El modo mock sigue disponible con VITE_USE_MOCK=true.

## Verificación

Ejecutar `node --test tests/*.test.js` dentro del backend para las pruebas unitarias de adaptación (sin SQL). Dentro de frontend ejecutar `node --experimental-test-module-mocks --test tests/*.test.js` con Node 22 compatible. Confirmar además instalación, arranque, autenticación, roles y casos de negocio con SQL Server real antes de aprobar el PR. No se ha probado contra una instancia SQL Server desde el entorno de entrega.
