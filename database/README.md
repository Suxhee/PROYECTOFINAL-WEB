# Base de datos — Orígenes SV

## Instalación nueva

Para una instalación local nueva, sigue [scripts/README-setup.md](../scripts/README-setup.md) o ejecuta manualmente los siete scripts en este orden:

1. `01_tables.sql`
2. `02_schemas.sql`
3. `05_functions.sql`
4. `03_procedures.sql`
5. `04_triggers.sql`
6. `06_views.sql`
7. `07_security.sql`

`01_tables.sql` crea `origenes_sv`. Si necesitas usar otra base, revisa y cambia coherentemente el nombre en los scripts, `DB_NAME` y las restricciones del instalador antes de ejecutarlos. No corras los scripts de instalación sobre una base existente: no reemplazan una migración revisada ni hacen respaldo.

El backend no crea ni modifica tablas automáticamente. Configura la cuenta SQL de servicio y sus permisos según la guía del [backend](../apps/backend/README.md).

## Datos de demostración locales

Después de una instalación con `npm run setup`, puedes cargar datos de ejemplo ejecutando `08_data.sql` en SSMS sobre la base local seleccionada. Agrega insumos, existencias, productos, una receta, un proveedor y deducciones académicas de nómina. La cuenta `admin@origenes.test` se crea durante `setup` con la contraseña demo `123`; las cuentas adicionales creadas por la API también usan `123`. Este script no crea ni cambia cuentas.

El script es opcional, solo para una base local sin cuentas ajenas al dominio `@origenes.test`, y no debe ejecutarse en una base compartida o de producción. Usa una transacción e inserciones condicionales para no duplicar los datos al repetirlo.

## Alcance de las pruebas

Las pruebas automatizadas verifican contratos y adaptadores sin conectarse a SQL Server. La instalación limpia, los procedimientos y los flujos transaccionales todavía deben validarse contra una instancia SQL Server local antes de considerar completa la demo.
