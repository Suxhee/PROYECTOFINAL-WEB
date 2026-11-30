# Restaurante Orígenes SV

Monorepo ERP/POS multisucursal:

- `apps/backend/`: Express, Sequelize y SQL Server.
- `apps/frontend/`: React, Vite y Reactstrap.
- `scripts/dev.mjs`: inicia frontend y backend desde una terminal.

## Requisitos

- Node.js 20.19+ y npm.
- Docker Compose con el servicio SQL Server iniciado.
- Base de datos y usuario SQL Server configurados para el backend.

## Instalación inicial

Ejecuta `npm install` una sola vez desde la raíz del proyecto. El archivo raíz
`package.json` configura los workspaces y el lockfile raíz administra las
dependencias de ambas aplicaciones.

### Windows — PowerShell

```powershell
Set-Location "C:\ruta\al\PROYECTOFINAL-WEB"
npm install
notepad apps\backend\.env
```

### Linux

```bash
cd "/ruta/al/PROYECTOFINAL-WEB"
npm install
nano apps/backend/.env
```

Si `apps/backend/.env` no existe, el editor lo crea. Configura las variables
requeridas, el secreto JWT y las credenciales de SQL Server. La guía completa
está en [apps/backend/README.md](./apps/backend/README.md).

## Iniciar todo desde una terminal

Confirma que SQL Server esté ejecutándose y, desde la raíz:

```sh
npm run dev
```

El supervisor inicia los dos procesos y los detiene al presionar `Ctrl+C`.

- Frontend: `http://127.0.0.1:5173`
- Backend: `http://127.0.0.1:3000`
- Salud de la API: `http://127.0.0.1:3000/api/health`

El frontend reenvía `/api` al backend. Los puertos se pueden cambiar definiendo
`BACKEND_PORT` y `FRONTEND_PORT` en un `.env` de la raíz; al cambiar puertos,
el supervisor configura el proxy y el origen CORS correspondiente.

## Ejecutar una sola aplicación

Desde la raíz:

```sh
npm run dev:backend
npm run dev:frontend
```

También se puede compilar el frontend con `npm run build`.

## SQL Server local en Docker

El backend se conecta al puerto del host publicado por Docker Compose. En la
configuración local usada para este proyecto, se conecta a `localhost:1434`;
confirma que el mapeo Compose sea, por ejemplo, `1434:1433`. En el `.env` del
backend configura `DB_PORT=1434`.

Para el certificado local autofirmado del contenedor se usa
`DB_TRUST_SERVER_CERTIFICATE=true` en desarrollo. Esto no es apropiado para
producción: allí usa un certificado válido y confiable y deja la validación
activada. No publiques `.env` ni secretos en el repositorio.

Para instalar SQL Server y cargar datos opcionales de demostración, consulta
[la guía de base de datos](./database/README.md).
