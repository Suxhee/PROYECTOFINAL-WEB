# Backend — Restaurante Orígenes SV

API Node.js y Express con Sequelize para SQL Server. El backend forma parte de
los workspaces npm configurados en la raíz.

## Requisitos

- Node.js 20.19+ y npm.
- SQL Server accesible (localmente se ejecuta mediante Docker Compose).
- Base de datos creada y credenciales SQL con permisos de conexión.

## Instalación y configuración

Instala todas las dependencias desde la raíz del monorepo, no desde este
directorio:

```sh
npm install
```

Crea `apps/backend/.env` si todavía no existe. Puedes usar Notepad en Windows,
`nano` en Linux Mint o cualquier editor de texto. Configura estas variables:

```dotenv
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://127.0.0.1:5173
DB_HOST=127.0.0.1
DB_PORT=1434
DB_NAME=origenes_sv
DB_USER=tu_usuario_sql
DB_PASSWORD=tu_contrasena_sql
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=true
JWT_SECRET=pega_aqui_el_secreto_generado
JWT_EXPIRES_IN=8h
```

Genera un secreto aleatorio para `JWT_SECRET` y copia el resultado al archivo
`.env`:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

No uses literalmente el valor de ejemplo ni compartas el secreto. El archivo
`.env` es local y no se debe subir a GitHub.

### Windows — PowerShell

Desde la raíz:

```powershell
notepad apps\backend\.env
```

### Linux Mint

Desde la raíz:

```bash
nano apps/backend/.env
```

## Ejecutar frontend y backend juntos

Inicia SQL Server mediante Docker Compose; verifica que el puerto del host
`1434` esté mapeado al puerto `1433` del contenedor. Luego, desde la raíz:

```sh
npm run dev
```

El comando levanta el backend y Vite en una sola terminal. El frontend está en
`http://127.0.0.1:5173`, la API en `http://127.0.0.1:3000` y la comprobación de
salud en `http://127.0.0.1:3000/api/health`. Presiona `Ctrl+C` para detener ambos.

## Ejecutar solo el backend

Desde la raíz:

```sh
npm run dev:backend
```

También puedes entrar a `apps/backend/` y ejecutar `npm run dev`. En ese caso,
el backend usa `PORT` definido en su `.env` o el puerto predeterminado `3000`.

## Variables de base de datos y certificado

`DB_PORT` debe coincidir con el puerto publicado en el host, no necesariamente
con el puerto interno del contenedor. El mapeo `1434:1433` significa host
`1434` → contenedor `1433`.

`DB_TRUST_SERVER_CERTIFICATE=true` permite en desarrollo confiar en el
certificado autofirmado local de SQL Server. No lo uses en producción. Para
producción configura un certificado válido y deja habilitada su verificación.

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
