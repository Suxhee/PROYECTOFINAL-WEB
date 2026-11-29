# Instalación y despliegue del frontend

## 1. Objetivo

Documentar el procedimiento de instalación, compilación y despliegue local del frontend del sistema ERP/POS Restaurante Orígenes SV, garantizando su reproducibilidad en los entornos evaluados.

Fecha de verificación inicial: 27 de noviembre de 2026.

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
- Node.js v24.20.0 como versión verificada para ejecutar la compilación y las pruebas automatizadas actuales.
- npm.
- Git.
- Docker Desktop para las pruebas de despliegue local.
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
un nuevo archivo package-lock.json.

La instalación reproducible fue verificada anteriormente
con una configuración experimental corregida del archivo lock.

Después de integrar los cambios de develop, la configuración
definitiva de dependencias requiere una nueva revisión.

La incorporación del archivo lock y cualquier modificación
de versiones compartidas debe coordinarse con el equipo.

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

La interfaz visual de inicio de sesión y la integración
completa con el backend todavía requieren verificación.

Los errores de comunicación no provocan una sustitución
automática de los servicios reales por datos simulados.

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

## 10. Pruebas de despliegue con Docker

Se utilizó la imagen nginx:stable-alpine y una red independiente denominada origenes-prueba-net.

Se crearon dos contenedores:

- origenes-gateway-prueba: servidor del frontend compilado.
- origenes-backend-prueba: servidor HTTP temporal para comprobar el proxy inverso.

La configuración original de Nginx fue utilizada sin modificaciones.

La aplicación se publicó localmente en el puerto 8080.

El endpoint temporal /api/health respondió con HTTP 200 y contenido JSON.

El backend temporal no implementa operaciones de negocio ni conexión a SQL Server.

## 11. Verificación de rutas SPA

| Ruta | Resultado HTTP |
|---|---|
| / | 200 |
| /pos | 200 |
| /compras | 200 |
| /inventario | 200 |
| /caja | 200 |
| /rrhh | 200 |
| /ruta-inexistente | 200 |
| /api/health | 200 |
| /api/ruta-inexistente | 404 |

Se comprobó mediante SHA-256 que todas las rutas del frontend entregan el mismo documento HTML.

También se verificó la disponibilidad de los recursos JavaScript, CSS y SVG con sus respectivos tipos de contenido.

Se completaron satisfactoriamente las 12 pruebas visuales mediante Nginx, incluyendo navegación, recarga de rutas, registro de proveedores, registro de facturas, alertas preventivas, cuentas por pagar, página de error y revisión de la consola del navegador.

## 12. Corrección de dependencias de Rollup

Durante una instalación limpia en Windows se identificó la ausencia de la dependencia nativa de Rollup correspondiente a la plataforma.

El problema impedía ejecutar la compilación del frontend.

En una copia independiente del repositorio se regeneró el archivo package-lock.json incluyendo las dependencias opcionales.

Posteriormente se verificó la instalación mediante npm ci tanto en Windows como en Linux.

Las dependencias nativas verificadas fueron:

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

La compilación, las pruebas unitarias y las pruebas funcionales locales fueron satisfactorias.

El cambio de versión requiere aprobación del equipo antes de incorporarse al repositorio compartido.

## 14. Resultados multiplataforma

| Comprobación | Windows | Linux |
|---|---|---|
| Instalación limpia | Exitosa | Exitosa |
| Dependencia nativa de Rollup | Correcta | Correcta |
| Compilación | Exitosa | Exitosa |
| Tiempo de compilación registrado | 4.10 s | 5.28 s |
| Módulos transformados | 280 | 280 |
| JavaScript compilado | 286.26 KB | 286.26 KB |
| CSS compilado | 231.65 KB | 231.65 KB |
| Pruebas unitarias aprobadas | 22 | 22 |
| Pruebas unitarias fallidas | 0 | 0 |
| Vulnerabilidades reportadas | 0 | 0 |
| Versión de React | 18.3.1 | 18.3.1 |
| Versión de Rollup | 4.68.9 | 4.68.9 |

Las pruebas corresponden a la configuración experimental de dependencias.

## 15. Advertencias identificadas

Durante la instalación se identificaron las siguientes advertencias:

- Dependencia obsoleta dottie 2.0.7.
- Script postinstall de esbuild pendiente de aprobación explícita.
- Disponibilidad de una nueva versión de npm.

Estas advertencias no impidieron la instalación ni la compilación en los entornos evaluados.

La auditoría de npm no reportó vulnerabilidades conocidas en las comprobaciones realizadas.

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

## 17. Conclusión

Las pruebas realizadas demuestran que la configuración experimental del frontend puede instalarse y compilarse correctamente en Windows y Linux.

También se verificó el funcionamiento de Nginx como servidor de archivos estáticos y proxy inverso mediante un backend temporal.

Estos resultados proporcionan una base técnica para el despliegue definitivo del sistema, sujeto a la integración de los módulos y la aprobación de las dependencias compartidas.


## 18. Verificación posterior a la integración

Fecha: 29 de noviembre de 2026.

Rama: feature/integracion-compras.

### 18.1. Entorno verificado

| Herramienta | Versión o entorno |
|---|---|
| Sistema operativo | Windows |
| Terminal | Git Bash |
| Node.js | v24.20.0 |
| Vite | v6.4.6 |

### 18.2. Resultados de compilación históricos

| Indicador | Resultado |
|---|---:|
| Módulos transformados | 306 |
| Tiempo de compilación | 7.21 segundos |
| JavaScript compilado | 473.71 kB |
| CSS compilado | 255.62 kB |
| JavaScript comprimido con gzip | 134.55 kB |
| CSS comprimido con gzip | 35.44 kB |
| Estado | Exitosa |

### 18.3. Pruebas automatizadas

B22 volvió a comprobar la compilación del workspace y la suite de 121 pruebas. Para presentar Compras sin backend, sigue la [guía de demostración](demostracion-compras.md).

Desde la raíz del repositorio, ejecutar:

```sh
node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

| Indicador | Resultado |
|---|---:|
| Pruebas ejecutadas | 121 |
| Pruebas aprobadas | 121 |
| Pruebas fallidas | 0 |
| Pruebas relacionadas con compras | 72 |
| Porcentaje de éxito | 100 % |

La simulación de módulos utiliza una funcionalidad
experimental de Node.js.

La versión utilizada para verificar estas pruebas
fue Node.js v24.20.0.

### 18.4. Verificación conjunta

Para ejecutar consecutivamente la compilación y las
pruebas automatizadas:

```sh
npm run build --workspace=origenes-sv-frontend && node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

### 18.5. Alcance de los resultados

Los resultados de esta sección corresponden a la versión
posterior a la integración de compras e inventario.

Las pruebas multiplataforma y de Nginx documentadas
anteriormente corresponden a una versión experimental
previa del frontend.

La versión actual todavía requiere una nueva instalación
limpia multiplataforma y una verificación de despliegue
con todos los módulos integrados.

Las pruebas HTTP automatizadas utilizan respuestas
simuladas y no sustituyen la integración con el backend
real y SQL Server.

La compilación exitosa y las pruebas aprobadas no
representan una certificación del entorno de producción.