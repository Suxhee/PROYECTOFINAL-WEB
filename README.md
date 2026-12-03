# Restaurante Orígenes SV

Monorepo ERP/POS con React, Vite, Express y SQL Server.

## Requisitos

- Node.js 20.19 o posterior y npm.
- SQL Server accesible desde el equipo.
- Una base `origenes_sv` ya preparada y un usuario SQL con los permisos de la aplicación.

La aplicación no crea ni cambia la base de datos al iniciar. El backend usa
`apps/backend/.env`; si aún no existe, copia los archivos de ejemplo sin
sobrescribir configuraciones locales:

```sh
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
```

En `apps/backend/.env`, configura `DB_HOST`, `DB_PORT`, `DB_USER`,
`DB_PASSWORD` y un `JWT_SECRET` aleatorio de al menos 32 caracteres. Conserva
`DB_NAME=origenes_sv`. El usuario SQL debe tener acceso a esa base y pertenecer
a `rol_aplicacion` y disponer de los [permisos específicos de acceso mediante Sequelize](apps/backend/docs/permisos-sequelize.md). No publiques archivos `.env` ni secretos.

Si la base todavía no tiene el esquema, la instalación SQL se realiza una sola
vez con los scripts de `database/`, en este orden:

1. `01_tables.sql`
2. `02_schemas.sql`
3. `05_functions.sql`
4. `10_invoice_sequence.sql`
5. `03_procedures.sql`
6. `04_triggers.sql`
7. `06_views.sql`
8. `07_security.sql`

Estos scripts no son parte del arranque de npm y no se deben volver a ejecutar
sobre una base que ya tiene el esquema. `10_invoice_sequence.sql` es idempotente;
en una base existente con la secuencia faltante, ejecuta solo ese script.
`01_tables.sql` usa el nombre fijo
`origenes_sv` y solo crea la base si todavía no existe.

Después de instalar el esquema, aplica [12_recolocacion_sucursales_rrhh.sql](database/12_recolocacion_sucursales_rrhh.sql) y [13_password_onboarding.sql](database/13_password_onboarding.sql), en ese orden. Para actualizar una base existente, respáldala primero y aplica solo las migraciones pendientes. Las cuentas nuevas de empleados y las restablecidas deben cambiar su contraseña antes de acceder a los módulos.

Para crear cuentas locales de prueba, ejecuta `database/09_demo_users.sql`
después de instalar el esquema. Crea un usuario para cada rol y sus registros
de empleado/sucursal necesarios. Las cuentas usan la contraseña `123` y el
script restablece esa contraseña para esas seis cuentas al volver a ejecutarse.
Es solo para desarrollo local; no lo ejecutes en producción. Si también quieres
cargar el catálogo de demostración, ejecuta `database/08_data.sql` después del
09. Ese script también crea, si aún no existen, tres sucursales de muestra:
Multiplaza, Metrocentro y Galerías. A cada una le agrega dos cajas y el
inventario inicial de demostración: 5000 g de café, 20000 ml de leche y 30
galletas; al volver a ejecutarlo no reinicia las existencias existentes.

La [documentación técnica del backend](apps/backend/README.md) y la [arquitectura del frontend](apps/frontend/docs/arquitectura.md) describen la configuración y los contratos vigentes.

## Instalar y ejecutar

Desde la raíz del proyecto:

```sh
npm install
npm run dev
```

El primer comando instala las dependencias de ambos workspaces. El segundo
inicia frontend y backend; no ejecuta instaladores ni crea bases de datos.

- Frontend: http://127.0.0.1:5173
- API: http://127.0.0.1:3000/api
- Salud de la API: http://127.0.0.1:3000/api/health

Presiona `Ctrl+C` para detener ambos procesos. Para iniciar sesión, usa una
cuenta existente en `seguridad.usuario`. Las cuentas de prueba creadas por el
script 09 son `admin@origenes.test`, `gerente@origenes.test`,
`cajero@origenes.test`, `bodega@origenes.test`, `compras@origenes.test` y
`rrhh@origenes.test`; todas usan `123`. `database/08_data.sql` es opcional y
solo carga datos de catálogo. Los usuarios adicionales se registran mediante
`POST /api/auth/register` con una sesión ADMIN; la contraseña se elige al
registrarlos y debe tener entre 12 y 72 bytes. Las contraseñas del SQL 09 son
solo para esas cuentas locales de prueba.
