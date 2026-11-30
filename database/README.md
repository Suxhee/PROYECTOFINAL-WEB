# Base de datos — Orígenes SV

Scripts de instalación para SQL Server. Se conserva la organización original del equipo. Las correcciones de permisos y de Caja/RRHH que antes estaban en los scripts 08 y 09 ya están incorporadas a los archivos 01, 02, 03 y 07.

## Instalación nueva (base vacía)

**No ejecutar la instalación sobre una base existente.** Los scripts manuales usan `origenes_sv`. Si se requiere otro nombre (p. ej. `OrigenesSV_Dev`), ajustar las instrucciones `CREATE DATABASE` y `USE` y usar el mismo nombre en la configuración del backend.

En SSMS, usar una conexión administrativa, abrir cada archivo individualmente y ejecutar el archivo completo (sin selección). Activar **Query > SQLCMD Mode**, especialmente para `01_tables.sql`, que se detiene si la base ya existe. Revisar Messages tras cada archivo y detenerse si hay errores.

Orden de ejecución (las funciones deben existir antes de los procedimientos que las usan):

1. `01_tables.sql`: base, tablas e índices.
2. `02_schemas.sql`: esquemas y transferencia de tablas.
3. `migrations/01_factura_sequence.sql` en la base recién creada.
4. `05_functions.sql`: funciones auxiliares.
5. `03_procedures.sql`: procedimientos originales, caja, empleados y planilla quincenal.
6. `04_triggers.sql`: triggers originales.
7. `06_views.sql`: vistas originales.
8. `07_security.sql`: roles y permisos, incluidos los de las API.

Se requiere configurar la cuenta SQL de servicio y su pertenencia a `rol_aplicacion`, el `.env` y los datos iniciales (sucursales, empleados, usuarios, cajas y asignaciones). No se incluyen credenciales. Los modelos de Sequelize no crean ni alteran las tablas automáticamente.

## Bases existentes y migraciones

Para habilitar el cobro POS si falta `ventas.sq_correlativo_factura`, seleccionar explícitamente la base de la aplicación en SSMS y ejecutar solo `migrations/01_factura_sequence.sql` como administrador, durante una pausa de facturación. Si ya hay facturas, la secuencia nueva empieza después del mayor sufijo de correlativo FCF o CCF. Volver a ejecutar el archivo conserva una secuencia existente. El archivo solo crea la secuencia y no cambia los registros de facturas.

Si la base ya recibió los scripts 08 y 09, no hay que volver a ejecutar ningún script por esta reorganización de archivos. Para una base existente que aún no los recibió, utilizar las migraciones 08 y 09 de la entrega anterior, tras respaldo y revisión del esquema; no ejecutar estos scripts de instalación sobre ella. Conservar esas migraciones en el historial Git o en un respaldo fuera de la carpeta de instalación.

## Alcance y verificación

Se conservan los triggers, funciones, vistas y procedimientos originales, excepto las dos definiciones de cierre y cuadre parcial sustituidas por sus versiones de la migración 09. Se incorporan los cuatro procedimientos nuevos, la tabla `caja.movimiento_efectivo`, sus índices y los permisos previos de 08 y 09. La planilla quincenal usa el cálculo académico de la migración; requiere configurar deducciones y validarlo antes de utilizarlo para pagos reales. Esta reorganización no completa las operaciones pendientes de otros módulos.

Verificación estática de archivos y definiciones realizada; falta ejecutar una instalación limpia y pruebas de integración en una instancia real de SQL Server.
