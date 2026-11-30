# Instalación local automatizada — Orígenes SV

Para desarrollo local exclusivamente. Cada integrante usa su propio SQL Server en Docker, accesible desde Windows/Linux en `127.0.0.1:1434` (puerto interno 1433). No inicia ni cambia Docker; comprueba la conexión con el servidor existente. No usar con una base de datos compartida o de producción.

## Primera instalación

Desde la raíz del proyecto:

```sh
npm install
npm run setup
npm run dev
```

El setup solicita el nombre de una base **nueva** (por defecto `OrigenesSV_Dev`), el usuario administrador SQL (por defecto `sa`), su contraseña (entrada oculta) y confirmación. No guardar ni compartir dicha contraseña. Ejecuta los siete scripts existentes en el orden 01, 02, 05, 03, 04, 06, 07; crea sucursal, cargo, empleado, asignación, caja y usuario ADMIN ficticios, una cuenta SQL local de servicio con `rol_aplicacion` y un secreto JWT aleatorio. Comprueba la autenticación SQL de servicio y los procedimientos de credenciales y sesiones. Escribe `apps/backend/.env` y, si no existe, `apps/frontend/.env`.

Al terminar muestra el correo `admin@origenes.test` y la contraseña demo fija `123`. Las cuentas nuevas creadas por la API también deben usar esa contraseña. Es solo para esta demostración local; no la reutilices en sistemas reales. No es la clave SQL. Abrir `http://127.0.0.1:5173` e iniciar sesión. Verificar `http://127.0.0.1:3000/api/health`. Para poblar los catálogos y deducciones de ejemplo, ejecuta opcionalmente `database/08_data.sql` en esa base local; consulta [la guía de base de datos](../database/README.md). El setup no completa funcionalidades pendientes de otros módulos.

## Instalaciones existentes

- Si existe `apps/backend/.env`, el setup termina sin modificarlo ni conectarse a la BD. Usar `npm run dev` si la instalación ya funciona.
- Si existe la base elegida, no se ejecutan scripts ni se sobrescriben datos. Elegir otra base (por ejemplo `OrigenesSV_Dev2`) para una instalación nueva, o seguir la guía de migraciones de `database/README.md`.
- Si existe `apps/frontend/.env`, se conserva. Para probar la API real debe tener `VITE_API_URL=/api` y `VITE_USE_MOCK=false`.
- Si existe un `.env` en la raíz que cambia puertos u otras variables, revisar su compatibilidad con los valores locales de setup.
- Si hay un error durante la instalación, se detiene inmediatamente; SQL Server puede conservar objetos o una cuenta de servicio parcialmente creados. No elimina nada automáticamente. Revisar el error en SSMS; para reintentar usar una base nueva. No ejecutar scripts de instalación encima de una base parcial.
- No publicar `.env`, contraseñas ni secretos. Los certificados autofirmados se aceptan únicamente en este entorno local.

## Pruebas

`node --test scripts/setup.test.mjs` verifica nombres, lotes `GO`, orden, lectura de scripts y parada ante errores. No sustituye una instalación completa contra SQL Server. El instalador se basa en los siete SQL y el contrato de autenticación de la rama de integración publicada; cualquier cambio posterior de esquema debe comprobarse antes del merge.
