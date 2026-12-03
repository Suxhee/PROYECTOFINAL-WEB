# Instalación y despliegue del frontend

## 1. Objetivo

Documentar el procedimiento de instalación, compilación y despliegue local del frontend del sistema ERP/POS Restaurante Orígenes SV, para el desarrollo local.

Última actualización: 29 de noviembre de 2026.

## 2. Tecnologías utilizadas

- React.
- React Router DOM.
- Reactstrap.
- Bootstrap.
- Vite.
- Node.js.
- npm.
- Nginx.
- Docker.

## 3. Requisitos del sistema

- Node.js 20.19 o superior, respetando los requisitos de las dependencias.
- npm.
- Git.
- Docker Desktop para el despliegue local con contenedores.
- SQL Server para la integración con el backend real.

## 4. Instalación del proyecto

Desde la raíz del repositorio, cuando exista un archivo
package-lock.json válido y actualizado, ejecutar:

```sh
npm ci
```

Este comando instala las dependencias utilizando las versiones
registradas en el archivo package-lock.json.

Si el repositorio no dispone de este archivo, ejecutar:

```sh
npm install
```

Este procedimiento instala las dependencias y genera
un nuevo archivo package-lock.json. Coordina cualquier cambio del lockfile o de versiones compartidas con el equipo.

## 5. Variables de entorno

Crear el archivo apps/frontend/.env utilizando como referencia apps/frontend/.env.example.

```env
VITE_API_URL=/api
VITE_USE_MOCK=true
```

VITE_API_URL establece la dirección base de los servicios de API.

VITE_USE_MOCK determina el modo de funcionamiento de los servicios.

### 5.1. Modo de demostración

```env
VITE_API_URL=/api
VITE_USE_MOCK=true
```

Este modo permite utilizar las funcionalidades simuladas
sin depender de una conexión activa con SQL Server.

Los proveedores, las compras y las existencias simuladas
se conservan mediante localStorage.

### 5.2. Modo real

```env
VITE_API_URL=/api
VITE_USE_MOCK=false
```

Este modo utiliza solicitudes HTTP para comunicarse
con los servicios del backend.

Para utilizar los servicios protegidos se requiere
una sesión válida y un token JWT.

El cliente HTTP incorpora el token mediante el
encabezado Authorization con el esquema Bearer.

El formulario de inicio de sesión y las rutas protegidas utilizan el API real. Una cuenta con contraseña temporal debe renovarla antes de acceder a los módulos.

Los errores de comunicación no provocan una sustitución
automática de los servicios reales por datos simulados.

Para una instalación real, prepara primero SQL Server, aplica las migraciones 12 y 13 y configura la cuenta de servicio con los permisos específicos de Sequelize. Sigue el [procedimiento de instalación del backend](../../backend/README.md#3-instalación-y-actualización-de-sql-server).

### 5.3. Consideraciones de configuración

Los cambios en las variables de entorno requieren
reiniciar el servidor de desarrollo.

Para aplicar cambios en una versión compilada del
frontend, debe generarse una nueva compilación.

Las variables con prefijo VITE_ pueden quedar expuestas en la compilación del frontend, por lo que no deben contener credenciales privadas.

## 6. Ejecución en desarrollo

Para ejecutar únicamente el frontend:

```sh
npm run dev --workspace=origenes-sv-frontend
```

Para iniciar conjuntamente el frontend y el backend:

```sh
npm run dev
```

El segundo procedimiento requiere configurar previamente las variables de entorno y la conexión a SQL Server del backend.

## 7. Compilación de producción

Desde la raíz del repositorio:

```sh
npm run build
```

Los archivos generados se almacenan en apps/frontend/dist.

El resultado incluye el documento HTML principal, los recursos JavaScript y CSS optimizados y los archivos públicos de la aplicación.

## 8. Vista previa de producción

```sh
npm run preview --workspace=origenes-sv-frontend
```

Este comando permite verificar localmente la versión compilada antes de realizar un despliegue.

No constituye un alojamiento público de la aplicación.

## 9. Configuración de Nginx

El proyecto dispone del archivo apps/gateway/nginx.conf.

Nginx cumple las siguientes responsabilidades:

- Servir los archivos compilados del frontend.
- Escuchar solicitudes en el puerto 8080.
- Redirigir las solicitudes de API al backend.
- Permitir la navegación directa y recarga de rutas SPA.

La configuración de rutas utiliza:

```nginx
try_files $uri $uri/ /index.html;
```

Esta instrucción permite entregar el documento HTML principal cuando una ruta no corresponde a un archivo físico.

La comunicación con el backend utiliza:

```nginx
proxy_pass http://backend:3000/api/;
```

El nombre backend debe resolverse dentro de la infraestructura de despliegue.

## 10. Despliegue local con Docker y rutas SPA

La imagen `nginx:stable-alpine` puede servir el frontend compilado y compartir una red de Docker con el servicio HTTP al que reenvía `/api`. El puerto local puede publicarse en `8080`. Configura el respaldo a `index.html` para que sea posible abrir o recargar rutas del frontend como `/pos` o `/compras`. Las rutas bajo `/api` deben conservar la respuesta del servidor de destino.

## 12. Corrección de dependencias de Rollup

Durante una instalación limpia en Windows se identificó la ausencia de la dependencia nativa de Rollup correspondiente a la plataforma.

El problema impedía ejecutar la compilación del frontend.

En una copia independiente del repositorio se regeneró el archivo package-lock.json incluyendo las dependencias opcionales.

Los paquetes nativos de Rollup documentados para estas plataformas son:

- @rollup/rollup-win32-x64-msvc.
- @rollup/rollup-linux-x64-gnu.

Ambas correspondientes a Rollup 4.68.9 en la configuración experimental.

## 13. Compatibilidad de React

Durante la regeneración de dependencias se detectó la instalación simultánea de React 18 y React 19.

La dependencia react-popper, utilizada por Reactstrap, declara compatibilidad con React 16.8, 17 y 18.

Como solución experimental se establecieron las versiones:

- React 18.3.1.
- React DOM 18.3.1.

La modificación permitió obtener un árbol de dependencias con una única versión de React.

El cambio de versión requiere aprobación del equipo antes de incorporarse al repositorio compartido.

## 15. Advertencias identificadas

Durante la instalación se identificaron las siguientes advertencias:

- Dependencia obsoleta dottie 2.0.7.
- Script postinstall de esbuild pendiente de aprobación explícita.
- Disponibilidad de una nueva versión de npm.

## 16. Limitaciones y actividades pendientes

- Revisar la compatibilidad definitiva de React y Reactstrap.
- Coordinar la configuración de dependencias con el equipo.
- Establecer un archivo package-lock.json compartido.
- Repetir las pruebas de instalación limpia después de la integración.
- Verificar las pruebas automatizadas en Linux con la versión actual.
- Integrar los servicios reales del backend.
- Verificar la autenticación y autorización de usuarios.
- Verificar las operaciones con SQL Server.
- Completar la integración de los módulos del sistema.
- Realizar el despliegue público definitivo.
- Configurar HTTPS para el entorno de producción.
- Actualizar el README general con la configuración definitiva.

## Comandos de pruebas automatizadas

Para presentar Compras sin backend, consulta la [guía de demostración](demostracion-compras.md).

Desde la raíz del repositorio, ejecutar:

```sh
node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

La simulación de módulos utiliza una funcionalidad
experimental de Node.js.

### 18.4. Verificación conjunta

Para ejecutar consecutivamente la compilación y las
pruebas automatizadas:

```sh
npm run build --workspace=origenes-sv-frontend && node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

Las pruebas HTTP automatizadas utilizan respuestas simuladas. La integración contra el backend real requiere el servidor y SQL Server configurados.
