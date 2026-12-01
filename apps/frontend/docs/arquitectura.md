# Arquitectura técnica del frontend

**Proyecto:** ERP/POS Restaurante Orígenes SV

**Versión:** 1.0

**Fecha:** Noviembre de 2026

## 1. Introducción

El frontend del sistema Restaurante Orígenes SV proporciona
una interfaz web para administrar las operaciones comerciales,
administrativas y financieras del restaurante.

La aplicación se organiza mediante una arquitectura modular
basada en componentes reutilizables, servicios de comunicación,
funciones auxiliares y páginas correspondientes a cada área
funcional del sistema.

## 2. Objetivo

Documentar la estructura técnica del frontend, las tecnologías
utilizadas, la distribución de responsabilidades, los mecanismos
de comunicación y las decisiones de implementación.

Esta documentación facilita el mantenimiento, la integración
de módulos y la incorporación de nuevas funcionalidades.

## 3. Arquitectura general del sistema

El sistema utiliza una arquitectura cliente-servidor que
separa la interfaz de usuario, la lógica del servidor y
el almacenamiento de información.

| Capa | Tecnología | Responsabilidad |
|---|---|---|
| Presentación | React | Interfaz de usuario e interacción. |
| Estilos | Bootstrap y Reactstrap | Diseño y componentes visuales. |
| Comunicación | Fetch API y HTTP | Intercambio de información. |
| Backend | Express | Servicios y lógica del servidor. |
| Acceso a datos | Sequelize | Comunicación con la base de datos. |
| Persistencia | SQL Server | Almacenamiento de información. |
| Gateway | Nginx | Distribución de archivos y proxy inverso. |

El frontend se implementa como una SPA (Single Page Application),
permitiendo navegar entre módulos sin realizar una recarga
completa del documento HTML.

La comunicación con el backend se realiza mediante solicitudes
HTTP a los servicios disponibles.

La integración definitiva de las operaciones depende de la
implementación de los endpoints correspondientes.

## 4. Tecnologías utilizadas

| Tecnología | Finalidad |
|---|---|
| JavaScript | Lenguaje de programación del frontend. |
| JSX | Definición declarativa de interfaces. |
| React | Construcción de componentes y administración de estados. |
| Vite | Servidor de desarrollo y compilación. |
| React Router | Navegación entre páginas. |
| Bootstrap | Estilos y diseño responsivo. |
| Reactstrap | Componentes visuales integrados con React. |
| CSS | Personalización de estilos. |
| Fetch API | Solicitudes HTTP. |
| Node.js | Entorno de ejecución de herramientas de desarrollo. |
| npm | Administración de dependencias. |
| Git | Control de versiones. |
| GitHub | Colaboración y almacenamiento del repositorio. |
| Nginx | Publicación del frontend compilado y proxy inverso. |
| Docker | Entornos aislados para pruebas de instalación y despliegue. |

Las versiones y requisitos de instalación se documentan
en el archivo instalacion-despliegue.md.

## 5. Organización del repositorio

El proyecto utiliza una estructura de monorepositorio,
permitiendo administrar diferentes aplicaciones y recursos
dentro de un mismo repositorio Git.

| Directorio | Responsabilidad |
|---|---|
| apps/frontend | Aplicación web de React. |
| apps/backend | Servicios del servidor Express. |
| apps/gateway | Configuración del gateway Nginx. |
| database | Recursos y scripts de base de datos. |
| scripts | Automatización de tareas del proyecto. |

La separación de responsabilidades permite desarrollar
y mantener las diferentes capas del sistema de manera
organizada.

## 6. Estructura del frontend

La aplicación frontend presenta la siguiente organización:

    apps/frontend/
    ├── docs/
    │   ├── evidencias/
    │   └── manuales/
    ├── src/
    │   ├── api/
    │   ├── components/
    │   │   ├── layout/
    │   │   └── ui/
    │   ├── hooks/
    │   ├── mocks/
    │   ├── pages/
    │   │   ├── caja/
    │   │   ├── compras/
    │   │   ├── inventario/
    │   │   ├── pos/
    │   │   └── rrhh/
    │   ├── routes/
    │   ├── utils/
    │   ├── App.jsx
    │   ├── index.css
    │   └── main.jsx
    ├── tests/
    ├── package.json
    └── vite.config.js

### 6.1. Responsabilidades de los directorios

| Directorio | Responsabilidad |
|---|---|
| api | Servicios de comunicación y acceso a datos. |
| components/layout | Estructura visual y navegación general. |
| components/ui | Componentes visuales reutilizables. |
| hooks | Lógica reutilizable basada en hooks de React. |
| mocks | Datos simulados para pruebas y demostraciones. |
| pages | Interfaces correspondientes a cada módulo. |
| routes | Configuración de las rutas de navegación. |
| utils | Funciones auxiliares, cálculos y validaciones. |
| tests | Pruebas automatizadas del frontend. |
| docs | Documentación técnica y funcional. |
| docs/manuales | Manuales de usuario. |
| docs/evidencias | Capturas y evidencias de funcionamiento. |

### 6.2. Archivos principales

| Archivo | Responsabilidad |
|---|---|
| main.jsx | Punto de entrada de la aplicación React. |
| App.jsx | Componente principal de la aplicación. |
| index.css | Estilos globales del frontend. |
| routes/AppRoutes.jsx | Definición de rutas. |
| components/layout/Layout.jsx | Estructura compartida de las páginas. |
| components/layout/Navbar.jsx | Barra de navegación e indicadores generales. |
| components/ErrorBoundary.jsx | Manejo de determinados errores de renderizado. |
| api/client.js | Cliente centralizado de solicitudes HTTP. |
| package.json | Dependencias y comandos del frontend. |
| vite.config.js | Configuración del entorno de desarrollo. |

Esta organización busca reducir el acoplamiento entre
módulos y facilitar la reutilización de código.

## 7. Navegación y enrutamiento

La navegación se implementa mediante React Router,
permitiendo acceder a diferentes módulos sin recargar
completamente la aplicación.

### 7.1. Rutas principales

| Ruta | Módulo |
|---|---|
| / | Redirección hacia /pos. |
| /pos | Punto de venta. |
| /inventario | Inventario y recetas. |
| /compras | Compras y proveedores. |
| /caja | Gestión de caja. |
| /rrhh | Recursos humanos. |
| * | Página de ruta no encontrada. |

### 7.2. Componentes de navegación

| Componente | Responsabilidad |
|---|---|
| BrowserRouter | Administración de la navegación mediante URL. |
| AppRoutes | Definición de las rutas disponibles. |
| Layout | Estructura visual compartida. |
| Navbar | Navegación entre módulos. |
| Outlet | Renderizado del contenido de la ruta seleccionada. |
| Navigate | Redirección entre rutas. |
| NavLink | Enlaces con identificación de la ruta activa. |
| NotFound | Pantalla para rutas inexistentes. |

### 7.3. Flujo de navegación

    main.jsx
        |
        v
    App.jsx
        |
        v
    AppRoutes.jsx
        |
        v
    Layout.jsx
        |
        +-- Navbar.jsx
        |
        +-- Outlet
              |
              +-- POS
              +-- Inventario
              +-- Compras
              +-- Caja
              +-- RRHH

La estructura compartida evita repetir la barra de
navegación en cada página.

### 7.4. Diseño responsivo

La barra de navegación utiliza componentes de Reactstrap
para adaptar su presentación a diferentes tamaños de pantalla.

En dispositivos móviles, los enlaces se presentan mediante
un menú desplegable controlado por el estado del componente.

Al seleccionar un módulo, el menú puede cerrarse
automáticamente para facilitar la navegación.

## 8. Componentes reutilizables

Los componentes visuales compartidos se encuentran
en el directorio src/components/ui.

| Componente | Responsabilidad |
|---|---|
| DataTable | Presentación de registros mediante tablas dinámicas. |
| FormField | Campos de formulario y mensajes de validación. |
| AlertMessage | Mensajes de éxito, error, advertencia e información. |
| LoadingSpinner | Indicadores de carga. |
| ConfirmModal | Confirmación de operaciones. |
| PageHeader | Encabezados y descripciones de páginas. |

Estos componentes reciben propiedades que permiten
personalizar su comportamiento y presentación.

Su reutilización facilita la consistencia visual,
reduce la duplicación de código y permite realizar
modificaciones centralizadas.

Los ejemplos de utilización se encuentran en
[componentes.md](componentes.md).

## 9. Administración de estados y hooks

El frontend utiliza los mecanismos de estado de React
para administrar información dinámica y actualizar
la interfaz cuando cambian los datos.

### 9.1. Hooks utilizados

| Hook | Responsabilidad |
|---|---|
| useState | Almacenar y actualizar estados locales. |
| useEffect | Ejecutar efectos asociados al ciclo de vida y dependencias. |
| useCallback | Mantener referencias estables de funciones según sus dependencias. |
| useLocation | Consultar la ubicación actual de la navegación. |

### 9.2. Estados de los componentes

Los componentes administran estados relacionados con:

- Información obtenida mediante servicios.
- Datos ingresados en formularios.
- Pestañas seleccionadas.
- Filtros de búsqueda.
- Apertura y cierre de ventanas modales.
- Operaciones de carga.
- Operaciones de guardado.
- Mensajes de éxito y error.

La actualización de estos estados permite que React
renderice nuevamente los componentes correspondientes.

### 9.3. Hooks personalizados

Los hooks personalizados se encuentran en src/hooks.

| Archivo | Responsabilidad |
|---|---|
| useCajaEstado.js | Consultar y actualizar el estado de caja. |
| useAlertasStock.js | Consultar insumos e identificar alertas de existencias. |

Estos hooks permiten separar la lógica de consulta
de los componentes responsables de la presentación.

### 9.4. Actualización de indicadores

La barra de navegación presenta indicadores relacionados
con el estado de caja y las alertas de stock.

Los indicadores solicitan una actualización cuando
cambia la ruta activa y periódicamente cada 30 segundos.

El intervalo se elimina mediante la función de limpieza
del efecto correspondiente para evitar mantener
temporizadores innecesarios.

### 9.5. Operaciones asíncronas

Las consultas y operaciones de registro utilizan
promesas y funciones async/await.

Se emplean estructuras try, catch y finally para
administrar los resultados, errores y estados de carga.

En determinadas consultas se utiliza una variable de
control para evitar actualizar el estado de un componente
después de que haya sido desmontado.

Esta medida no cancela directamente las solicitudes HTTP.

## 10. Comunicación con el backend

La comunicación se organiza mediante una capa de servicios ubicada en `src/api`.

Esta separación permite que los componentes visuales utilicen funciones de negocio sin implementar directamente toda la lógica de comunicación HTTP.

### 10.1. Servicios disponibles

| Archivo | Área funcional |
|---|---|
| client.js | Cliente HTTP centralizado. |
| auth.js | Operaciones de autenticación. |
| session.js | Administración de la sesión. |
| mode.js | Selección del modo real o simulado. |
| ventas.js | Punto de venta. |
| inventario.js | Inventario y recetas. |
| compras.js | Compras y proveedores. |
| comprasAdaptadores.js | Transformación de datos de compras y proveedores. |
| caja.js | Operaciones de caja. |
| rrhh.js | Recursos humanos. |

La existencia de estos archivos no implica que todos los endpoints del backend estén disponibles o hayan sido verificados en un entorno real.

### 10.2. Cliente HTTP centralizado

El archivo `src/api/client.js` centraliza las solicitudes realizadas mediante Fetch API.

Sus responsabilidades incluyen:

- Construir la URL de la solicitud.
- Establecer el método HTTP.
- Preparar encabezados.
- Incorporar el token JWT cuando existe una sesión.
- Serializar cuerpos de solicitudes en formato JSON.
- Procesar respuestas del servidor.
- Identificar respuestas HTTP no exitosas.
- Gestionar errores de comunicación.

La centralización permite reutilizar la lógica de comunicación y evitar su duplicación en los componentes visuales.

### 10.3. Métodos HTTP

| Método | Finalidad |
|---|---|
| GET | Consultar información. |
| POST | Registrar nuevos recursos u operaciones. |
| PUT | Actualizar recursos existentes. |
| PATCH | Actualizar parcialmente un recurso. |
| DELETE | Eliminar recursos cuando el servicio lo permita. |

El cliente HTTP proporciona funciones auxiliares para utilizar estos métodos.

### 10.4. Variables de entorno

| Variable | Responsabilidad |
|---|---|
| VITE_API_URL | Dirección base de los servicios HTTP. |
| VITE_USE_MOCK | Selección del modo de demostración. |

Configuración de ejemplo:

```env
VITE_API_URL=/api
VITE_USE_MOCK=true
```

Cuando `VITE_USE_MOCK` tiene el valor `false`, los servicios preparados para el modo real realizan solicitudes HTTP.

Los errores del backend no provocan una sustitución automática por datos simulados.

Las variables utilizadas por Vite en el navegador no deben contener contraseñas, credenciales de base de datos ni otros secretos.

### 10.5. Comunicación en desarrollo

```text
Navegador
    |
    v
Frontend React
    |
    v
Servicios y adaptadores
    |
    v
Cliente HTTP
    |
    v
Proxy de Vite (/api)
    |
    v
Backend Express
    |
    v
Sequelize
    |
    v
SQL Server
```

El proxy de Vite permite dirigir las solicitudes realizadas a `/api` hacia el backend configurado.

Este flujo representa la arquitectura prevista para las operaciones que disponen de servicios reales.

### 10.6. Estado de integración

El módulo de compras dispone de servicios HTTP adaptados a los contratos revisados del backend.

Las operaciones implementadas incluyen:

- Consulta de proveedores.
- Registro y actualización de proveedores.
- Registro de compras.
- Consulta paginada del historial.
- Consulta de detalles de compras.
- Consulta de cuentas por pagar.

La comunicación HTTP se ha verificado mediante pruebas automatizadas con respuestas simuladas.

La validación contra el servidor real y SQL Server continúa pendiente.

### 10.7. Autenticación

El servicio `auth.js` permite realizar operaciones de inicio de sesión, consulta del perfil autenticado y cierre de sesión local.

El archivo `session.js` administra la información del usuario y el token mediante `sessionStorage`.

Cuando existe un token disponible, el cliente HTTP incorpora el encabezado:

`Authorization: Bearer <token>`

La interfaz visual de inicio de sesión y la protección de rutas mediante roles todavía requieren integración.

### 10.8. Adaptadores de datos

El archivo `comprasAdaptadores.js` permite transformar los datos internos del frontend en estructuras compatibles con el backend.

Sus responsabilidades incluyen:

- Normalizar respuestas de proveedores.
- Preparar solicitudes de registro y actualización.
- Transformar solicitudes de compras.
- Convertir cantidades de paquetes en unidades individuales.
- Calcular costos unitarios.
- Convertir fechas límite de pago en días de crédito.
- Normalizar las respuestas de compras.

Esta separación permite conservar la estructura interna de los componentes React sin depender directamente de los nombres de propiedades utilizados por el backend.

Los contratos y las diferencias identificadas se documentan en [integracion-backend-compras.md](integracion-backend-compras.md).

## 11. Modo de demostración

El frontend dispone de datos simulados que permiten desarrollar y verificar funcionalidades sin depender completamente del backend.

### 11.1. Archivos de datos simulados

| Archivo | Información |
|---|---|
| mocks/caja.js | Datos de caja. |
| mocks/compras.js | Compras iniciales. |
| mocks/empleados.js | Empleados. |
| mocks/insumos.js | Insumos y existencias iniciales. |
| mocks/productos.js | Productos. |
| mocks/proveedores.js | Proveedores iniciales. |
| mocks/recetas.js | Recetas. |

Estos archivos proporcionan datos iniciales para las funcionalidades de demostración.

### 11.2. Funcionamiento

El archivo `src/api/mode.js` permite seleccionar el modo de funcionamiento de los servicios.

```text
Componente React
    |
    v
Servicio de src/api
    |
    +-- Modo demostración
    |       |
    |       v
    |   Datos simulados
    |       |
    |       v
    |   Almacenamiento local
    |
    +-- Modo real
            |
            v
        Adaptadores de datos
            |
            v
        Cliente HTTP
            |
            v
        Backend Express
```

El almacenamiento local y los adaptadores se utilizan según las necesidades de cada servicio.

### 11.3. Simulación de operaciones

En el módulo de compras se simulan operaciones asíncronas mediante promesas y tiempos de espera.

Esto permite verificar estados de carga, registro de información, actualización de componentes y mensajes de confirmación.

Los proveedores, las compras y las existencias modificadas pueden conservarse mediante `localStorage`, incluso después de recargar la aplicación.

### 11.4. Limitaciones del modo de demostración

- No sustituye una base de datos relacional.
- Los datos pueden perderse si se elimina el almacenamiento del navegador.
- No sustituye las validaciones del servidor.
- No garantiza autorización de usuarios.
- No representa transacciones reales de base de datos.
- No garantiza sincronización entre diferentes dispositivos.
- No garantiza consistencia entre operaciones concurrentes de diferentes usuarios.
- Está destinado al desarrollo, pruebas y demostración.

### 11.5. Persistencia de proveedores

El módulo de compras utiliza el archivo `comprasStore.js` como apoyo para las operaciones de almacenamiento de proveedores.

La información se conserva mediante la clave:

`origenes-proveedores-v1`

Durante el registro o actualización de un proveedor, el servicio prepara una nueva colección de datos.

La colección se guarda antes de actualizar la información mantenida en memoria.

Este procedimiento reduce el riesgo de inconsistencias cuando ocurre un error de almacenamiento.

### 11.6. Persistencia compartida de compras e inventario

Las compras registradas y las existencias de inventario se conservan dentro de un estado compartido en modo simulado.

El servicio de compras consulta esta información mediante las funciones proporcionadas por el almacenamiento de inventario.

Al registrar una compra, se guardan conjuntamente el historial actualizado y las nuevas existencias.

Este diseño permite:

- Mantener un catálogo compartido de insumos.
- Conservar las compras después de recargar la aplicación.
- Conservar las existencias actualizadas.
- Evitar movimientos adicionales por facturas duplicadas.
- Reducir inconsistencias ante fallos de almacenamiento.

La escritura conjunta mediante almacenamiento local no equivale a una transacción de SQL Server.

La recuperación de datos dañados y la concurrencia de escrituras entre pestañas siguen pendientes de coordinación con Inventario.

## 12. Arquitectura del módulo de compras

El módulo de compras se encuentra en el directorio `src/pages/compras`.

Su implementación separa la navegación interna, la gestión de proveedores, el registro de compras y la consulta de obligaciones pendientes.

### 12.1. Componentes del módulo

| Archivo | Responsabilidad |
|---|---|
| Compras.jsx | Administración de las pestañas del módulo. |
| Proveedores.jsx | Consulta, registro y edición de proveedores. |
| ProveedorForm.jsx | Formulario y validaciones de proveedores. |
| FacturaCompra.jsx | Registro de facturas, alertas y cálculo de importes. |
| ListadoCompras.jsx | Historial y filtros de compras. |
| CuentasPorPagar.jsx | Indicadores financieros y vencimientos. |

B20 limita la paleta y las tipografías DM Sans y Fraunces al módulo y sus diálogos. Las pestañas admiten teclado y el detalle de factura se adapta mediante CSS Grid. B21 compara el formulario con sus valores iniciales antes de navegar entre pestañas. El diálogo conserva o descarta los datos según la decisión del usuario.

### 12.2. Organización funcional

```text
Compras.jsx
    |
    +-- Proveedores.jsx
    |       |
    |       +-- ProveedorForm.jsx
    |
    +-- FacturaCompra.jsx
    |
    +-- ListadoCompras.jsx
    |
    +-- CuentasPorPagar.jsx
```

El componente `Compras.jsx` utiliza un estado local para identificar la pestaña seleccionada.

El contenido se presenta mediante renderizado condicional según el valor de dicho estado.

### 12.3. Archivos de apoyo

| Archivo | Responsabilidad |
|---|---|
| api/compras.js | Operaciones de compras y proveedores. |
| api/comprasAdaptadores.js | Transformación de solicitudes y respuestas. |
| api/inventario.js | Consulta y actualización de información de inventario. |
| api/client.js | Comunicación HTTP. |
| api/mode.js | Selección del modo de funcionamiento. |
| comprasStore.js | Apoyo para la persistencia de proveedores. |
| inventarioStore.js | Administración del estado compartido de inventario y compras simuladas. |
| hooks/useInsumos.js | Consulta y actualización del catálogo de insumos. |
| mocks/proveedores.js | Proveedores iniciales de demostración. |
| mocks/compras.js | Compras iniciales de demostración. |
| mocks/insumos.js | Catálogo inicial de insumos. |
| utils/alertasCompras.js | Reglas de alertas preventivas. |
| utils/format.js | Formato de importes y fechas. |
| utils/validaciones.js | Funciones auxiliares de validación. |

### 12.4. Flujo de registro de proveedores

1. El usuario abre el formulario.
2. El componente administra los datos ingresados.
3. Se ejecutan las validaciones correspondientes.
4. Se solicita el registro o actualización al servicio.
5. El servicio selecciona el modo de funcionamiento.
6. En modo simulado, se guarda la colección actualizada.
7. En modo real, se transforman los datos y se realiza la solicitud HTTP.
8. Se actualiza el listado de proveedores.
9. Se muestra el resultado de la operación.

### 12.5. Flujo de registro de compras

1. Se consultan los proveedores y los insumos disponibles.
2. El usuario completa los datos de la factura.
3. Se selecciona el tipo de documento y la categoría de compra.
4. Se establece la condición de pago.
5. Se agregan los insumos adquiridos.
6. Se calculan los subtotales, IVA y total.
7. Se evalúan las alertas preventivas.
8. Se ejecutan las validaciones obligatorias.
9. Se construyen los datos de la solicitud.
10. Se solicita el registro mediante el servicio de compras.
11. Se actualiza la información de inventario según el modo de funcionamiento.
12. Se presenta el resultado de la operación.
13. El formulario se restablece si el registro es exitoso.

En modo simulado, el servicio conserva conjuntamente la compra y las existencias actualizadas.

En modo real, el adaptador transforma los datos y el cliente HTTP realiza la solicitud al backend.

### 12.6. Flujo de consulta financiera

Las compras registradas se consultan mediante el servicio `listarCompras()`.

El historial permite filtrar los registros por proveedor y estado de pago.

En modo real, el servicio recupera las páginas disponibles del historial.

Cuando se necesitan los detalles históricos de los insumos, se realizan consultas adicionales al endpoint de detalle de compras.

El componente `CuentasPorPagar.jsx` utiliza el servicio `listarCuentasPorPagar()`.

En modo simulado, este servicio filtra las compras al crédito que todavía no han sido pagadas.

En modo real, consulta el endpoint `/purchases/payables`.

El componente presenta los saldos pendientes, la deuda total y el estado de vencimiento de las facturas.

### 12.7. Relación con otros módulos

| Módulo | Relación |
|---|---|
| Inventario | Catálogo compartido y actualización de existencias. |
| Caja | Relación prevista con desembolsos asociados a compras y pagos. |
| Compras | Administración de proveedores y abastecimiento. |

La integración entre compras e inventario está implementada y verificada en modo simulado.

El formulario de compras utiliza el hook `useInsumos` para consultar el catálogo compartido de inventario.

En modo real, el backend es responsable de registrar la compra y actualizar las existencias mediante las operaciones correspondientes.

El frontend emite una notificación de actualización para que los componentes puedan consultar nuevamente la información, sin generar un segundo movimiento de entrada.

La integración financiera de compras con caja y la verificación de transacciones contra SQL Server continúan pendientes.

### 12.8. Prevención de inconsistencias

El módulo incorpora mecanismos destinados a reducir inconsistencias durante las operaciones de compra:

- Verificación de proveedores activos.
- Prevención de facturas duplicadas.
- Validación de cantidades y costos.
- Validación de tipos de documento y categorías.
- Persistencia compartida de compras e inventario.
- Manejo de errores de almacenamiento.
- Prevención de movimientos adicionales de inventario en modo real.

Estos mecanismos complementan las validaciones que deben realizarse en el servidor.

## 13. Reglas de negocio y validaciones

Las reglas de negocio permiten establecer condiciones
que deben cumplirse durante las operaciones del sistema.

El frontend incorpora validaciones para detectar datos
incorrectos antes de solicitar una operación de registro.

### 13.1. Validaciones de proveedores

- Compañía obligatoria.
- Nombre del contacto obligatorio únicamente en modo simulado.
- Longitud máxima de 50 caracteres para compañía y contacto.
- Correo electrónico obligatorio y con formato válido.
- Longitud máxima de 50 caracteres para el correo.
- Teléfono opcional de ocho dígitos.
- Dirección con longitud máxima de 100 caracteres.
- Identificación de proveedores activos e inactivos.
- Verificación de correos duplicados en el servicio simulado.

### 13.2. Validaciones de compras

- Selección de un proveedor existente y activo.
- Número de factura obligatorio.
- Fecha de compra obligatoria.
- Condición de pago válida.
- Tipo de documento válido: factura o ccf.
- Categoría de compra válida: costo o gasto.
- Fecha límite obligatoria para compras al crédito.
- Fecha límite igual o posterior a la fecha de compra.
- Existencia de al menos un insumo en el detalle.
- Cantidades enteras positivas.
- Costos positivos con un máximo de dos decimales.
- Prevención de insumos duplicados.
- Total de compra finito y mayor que cero.
- Prevención de facturas duplicadas por proveedor
  en el servicio simulado.

### 13.3. Cálculos monetarios

El módulo de compras realiza los siguientes cálculos:

    Cantidad adquirida = Paquetes × Unidades por paquete

    Subtotal por insumo = Paquetes × Costo por paquete

    Subtotal de compra = Suma de subtotales

    IVA = Subtotal de compra × 0.13

    Total = Subtotal de compra + IVA

Los importes monetarios se redondean a dos decimales.

La condición de pago determina el estado inicial
de la factura y su saldo pendiente.

| Condición | Estado inicial | Saldo pendiente |
|---|---|---|
| Contado | Pagada | Cero |
| Crédito | Pendiente de pago | Total de la compra |

Los cálculos del frontend permiten presentar resultados
inmediatos al usuario.

En una integración real, el backend deberá validar
y recalcular los importes antes de almacenarlos.

### 13.4. Alertas preventivas

Las funciones correspondientes a las alertas se
encuentran en src/utils/alertasCompras.js.

| Función | Responsabilidad |
|---|---|
| calcularProyeccionStock | Calcular las existencias proyectadas. |
| generarAlertasStock | Identificar exceso o abastecimiento insuficiente. |
| calcularCantidadRecomendada | Calcular cantidades de abastecimiento. |
| generarSugerenciasCompra | Presentar recomendaciones de compra. |
| calcularCostoUnitario | Obtener el costo por unidad del insumo. |
| buscarUltimaCompra | Identificar una compra histórica comparable. |
| generarAlertasPrecio | Detectar incrementos de costos. |
| calcularDiasParaVencimiento | Calcular los días restantes de una factura. |
| obtenerProximosVencimientos | Identificar facturas próximas a vencer. |

La separación de estas funciones respecto a los
componentes visuales facilita su reutilización,
mantenimiento y verificación mediante pruebas automatizadas.

### 13.5. Parámetros preventivos

| Parámetro | Valor inicial |
|---|---:|
| Factor de exceso de inventario | 3 |
| Incremento porcentual de precio | 10 % |
| Anticipación de vencimientos | 7 días |

Los parámetros corresponden a valores iniciales
propuestos para el funcionamiento del módulo.

Su modificación deberá considerar las necesidades
operativas reales del restaurante.

Las alertas preventivas no bloquean el registro
de una compra que cumple las validaciones obligatorias.

Estas funcionalidades utilizan reglas deterministas
y no modelos de inteligencia artificial.

La descripción detallada de las reglas se encuentra en
[alertas-preventivas-compras.md](alertas-preventivas-compras.md).

## 14. Manejo de errores

El frontend incorpora mecanismos para identificar
y comunicar errores durante su funcionamiento.

### 14.1. Errores de validación

Los formularios verifican los datos ingresados
antes de ejecutar las operaciones correspondientes.

Cuando existen errores, se presentan mensajes
que permiten identificar y corregir los campos.

### 14.2. Errores de comunicación

El cliente HTTP centralizado permite identificar
errores relacionados con:

- Problemas de conexión.
- Respuestas HTTP no exitosas.
- Respuestas JSON que no pueden procesarse.
- Mensajes de error proporcionados por el servidor.

Los componentes utilizan estructuras try y catch
para presentar mensajes comprensibles al usuario.

### 14.3. Estados de procesamiento

Los estados de carga y guardado permiten informar
al usuario sobre operaciones en ejecución.

Durante determinadas operaciones de registro,
los botones correspondientes permanecen deshabilitados
para reducir el riesgo de solicitudes repetidas.

La estructura finally permite restablecer los estados
de procesamiento después de finalizar una operación,
independientemente de su resultado.

### 14.4. Errores de renderizado

El componente ErrorBoundary.jsx proporciona una
interfaz alternativa cuando se producen determinados
errores durante el renderizado de componentes descendientes.

Su finalidad es evitar que ciertos errores de
renderizado produzcan una interfaz completamente vacía.

Este mecanismo no sustituye el manejo de errores
de solicitudes HTTP, eventos ni operaciones asíncronas.

### 14.5. Rutas inexistentes

El componente NotFound.jsx presenta una pantalla
informativa cuando el usuario accede a una ruta
que no se encuentra definida.

La pantalla proporciona una opción para regresar
al punto de venta.

## 15. Seguridad

La seguridad del sistema requiere mecanismos
implementados tanto en el frontend como en el backend.

### 15.1. Variables de entorno

Las variables de entorno permiten configurar
la dirección de los servicios y el modo de ejecución.

Las variables con prefijo VITE_ pueden formar parte
del código distribuido al navegador.

Por este motivo, no deben utilizarse para almacenar:

- Contraseñas.
- Credenciales de SQL Server.
- Claves privadas.
- Secretos de autenticación.
- Información confidencial del servidor.

Los archivos de configuración local que contienen
información sensible no deben incorporarse al repositorio.

### 15.2. Validación de información

Las validaciones del frontend mejoran la experiencia
del usuario y permiten detectar errores tempranamente.

Sin embargo, estas validaciones pueden ser omitidas
mediante solicitudes realizadas directamente al servidor.

El backend debe verificar nuevamente los datos,
las reglas de negocio y los permisos correspondientes.

### 15.3. Autenticación y autorización

El frontend dispone de un servicio de autenticación
preparado para consumir los endpoints del backend.

La información del usuario y el token JWT se almacenan
mediante sessionStorage.

El cliente HTTP incorpora el token mediante el
encabezado Authorization con el esquema Bearer.

El cierre de sesión elimina la información almacenada
localmente.

El acceso a una ruta del frontend no representa
por sí mismo una autorización para realizar operaciones.

La autenticación, autorización y verificación de roles
deben aplicarse mediante los mecanismos del backend.

El almacenamiento del token en sessionStorage no
elimina los riesgos asociados a ataques XSS.

La interfaz visual de inicio de sesión, la protección
de rutas y la gestión de sesiones expiradas requieren
integración adicional.

El modo de demostración no sustituye estos controles.

### 15.4. Comunicación segura

Para un despliegue público se recomienda utilizar
HTTPS mediante una configuración adecuada de TLS.

La configuración de Nginx utilizada durante las
pruebas locales no representa una configuración
completa de seguridad para producción.

### 15.5. Dependencias

La administración de dependencias se realiza mediante npm.

Las verificaciones de dependencias y auditorías
permiten identificar determinados problemas conocidos.

Una auditoría sin vulnerabilidades reportadas
no garantiza que la aplicación sea completamente segura.

## 16. Compilación y despliegue

### 16.1. Entorno de desarrollo

Vite proporciona el servidor de desarrollo
y permite ejecutar el frontend localmente.

El proxy de desarrollo dirige las solicitudes
realizadas a /api hacia el backend configurado.

### 16.2. Compilación de producción

La compilación genera los archivos estáticos
necesarios para distribuir el frontend.

El resultado se almacena en el directorio
apps/frontend/dist.

### 16.3. Gateway Nginx

La configuración del gateway se encuentra
en apps/gateway/nginx.conf.

Nginx permite:

- Distribuir los archivos estáticos del frontend.
- Dirigir solicitudes de /api hacia el backend.
- Facilitar el acceso directo a rutas de la SPA.
- Separar la distribución del frontend del servidor Express.

### 16.4. Arquitectura prevista de despliegue

    Navegador
        |
        v
    Gateway Nginx
        |
        +-- Archivos estáticos del frontend
        |
        +-- Solicitudes /api
                |
                v
            Backend Express
                |
                v
            Sequelize
                |
                v
            SQL Server

### 16.5. Verificaciones multiplataforma

Se realizaron pruebas de instalación y compilación
en Windows y en un entorno Linux mediante Docker.

Durante estas pruebas se identificaron aspectos
relacionados con las dependencias opcionales de Rollup
y la compatibilidad entre versiones de React.

Las modificaciones experimentales de dependencias
se realizaron en una copia independiente del repositorio.

Su incorporación definitiva requiere revisión
y coordinación con el equipo.

También se verificó localmente la distribución
de archivos mediante Nginx y el comportamiento
de las rutas de la SPA.

Para comprobar el proxy se utilizó un servicio
temporal de prueba, no el backend definitivo.

Estas verificaciones no representan un despliegue
público ni una integración completa de producción.

Los procedimientos correspondientes se documentan en
[instalacion-despliegue.md](instalacion-despliegue.md).

## 17. Pruebas del frontend

Las verificaciones del frontend incluyen pruebas
funcionales manuales y pruebas automatizadas.

### 17.1. Pruebas funcionales

| Área | Aspectos evaluados |
|---|---|
| Proveedores | Registro, edición, estados y validaciones. |
| Compras | Facturas, cantidades, costos y cálculos. |
| Historial | Consulta de registros y filtros. |
| Cuentas por pagar | Saldos, estados y vencimientos. |
| Alertas preventivas | Inventario, recomendaciones y precios. |
| Navegación | Rutas, redirecciones y enlaces activos. |
| Diseño responsivo | Adaptación a diferentes tamaños de pantalla. |
| Comunicación HTTP | Procesamiento de respuestas y errores. |
| Despliegue local | Compilación, archivos estáticos y rutas. |

### 17.2. Pruebas automatizadas

El frontend utiliza el módulo node:test para ejecutar
pruebas automatizadas de servicios, funciones auxiliares
y reglas de negocio.

Las pruebas relacionadas con compras se distribuyen
de la siguiente manera:

| Archivo | Pruebas aprobadas |
|---|---:|
| alertas-compras.test.js | 22 |
| compras-adaptadores.test.js | 16 |
| compras-api.test.js | 18 |
| compras-mock.test.js | 14 |
| compras-borrador.test.js | 2 |
| Total | 72 |

Las pruebas verifican:

- Cálculos y alertas preventivas.
- Transformación de solicitudes y respuestas.
- Conversión de paquetes en unidades individuales.
- Comunicación HTTP simulada.
- Autenticación mediante token JWT.
- Paginación del historial.
- Prevención de facturas duplicadas.
- Actualización de existencias.
- Persistencia de compras y proveedores.
- Manejo de errores de almacenamiento.

#### Resultados generales

Fecha de verificación: 29/11/2026.

| Indicador | Resultado |
|---|---:|
| Pruebas ejecutadas | 121 |
| Pruebas aprobadas | 121 |
| Pruebas fallidas | 0 |
| Porcentaje de éxito | 100 % |
| Compilación de producción | Correcta |

Comandos de verificación desde la raíz del repositorio:

    npm run build --workspace=origenes-sv-frontend
    node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js

Las pruebas fueron verificadas utilizando Node.js
v24.20.0 y Vite v6.4.6.

La simulación de módulos utiliza una funcionalidad
experimental de Node.js.

Las pruebas HTTP utilizan respuestas simuladas y no
demuestran la disponibilidad efectiva del backend.

Los resultados satisfactorios no representan una
cobertura completa de todos los componentes del sistema.

### 17.3. Evidencias

Las capturas correspondientes al módulo de compras
se encuentran en docs/evidencias/compras.

El [manual de Compras](manuales/compras.md#15-capturas-y-evidencias) enlaza las 16 evidencias de Chrome y la [guía de demostración](demostracion-compras.md) documenta el escenario reproducible.

### 17.4. Documentación de pruebas

Los procedimientos y verificaciones se encuentran en:

- [pruebas-compras.md](pruebas-compras.md).
- [pruebas-cuentas-por-pagar.md](pruebas-cuentas-por-pagar.md).
- [pruebas-generales.md](pruebas-generales.md).
- [alertas-preventivas-compras.md](alertas-preventivas-compras.md).

## 18. Limitaciones actuales

La implementación presenta las siguientes limitaciones:

1. La comunicación con el backend real todavía requiere
   validación mediante pruebas de integración.

2. La persistencia mediante localStorage está destinada
   al desarrollo y demostración.

3. El almacenamiento local no garantiza sincronización
   entre dispositivos ni consistencia entre usuarios
   concurrentes.

4. Las transacciones reales de compras e inventario
   deben verificarse contra SQL Server.

5. Se utiliza provisionalmente la sucursal 1 en modo
   simulado. El contexto de sucursal en modo real
   requiere confirmación.

6. No se gestionan abonos parciales ni pagos a
   proveedores desde la interfaz.

7. No se permite editar, eliminar ni anular compras
   desde el historial.

8. No se detectan órdenes de compra pendientes
   de recepción.

9. Las alertas preventivas utilizan parámetros iniciales.

10. Las recomendaciones no consideran predicciones
    de demanda.

11. Los vencimientos no generan notificaciones externas.

12. Los vencimientos requieren una nueva evaluación
    de la pantalla para reflejar un cambio de día.

13. La integración definitiva de las ramas del equipo
    continúa pendiente.

14. Las modificaciones experimentales de dependencias
    requieren revisión.

15. No se ha completado un despliegue público
    de producción.

16. Las pruebas automatizadas no cubren todos los
    componentes ni todas las condiciones posibles.

17. La interfaz visual de inicio de sesión y la
    protección de rutas requieren integración.

18. La autorización real depende de los mecanismos
    implementados en el backend.

19. La simulación de módulos durante las pruebas
    utiliza una funcionalidad experimental de Node.js.

20. Las reglas definitivas de precisión y redondeo
    monetario deben verificarse con el servidor.

21. La integración financiera entre compras y caja
    continúa pendiente.

Estas limitaciones permiten distinguir las funcionalidades
implementadas y verificadas de las actividades pendientes
de integración y despliegue.

## 19. Documentación relacionada

| Documento | Contenido |
|---|---|
| [componentes.md](componentes.md) | Componentes reutilizables. |
| [api.md](api.md) | Documentación de servicios y contratos. |
| [integracion-frontend.md](integracion-frontend.md) | Estrategia de integración de módulos. |
| [integracion-backend-compras.md](integracion-backend-compras.md) | Estado de integración del módulo de compras. |
| [instalacion-despliegue.md](instalacion-despliegue.md) | Instalación, compilación y despliegue. |
| [alertas-preventivas-compras.md](alertas-preventivas-compras.md) | Reglas de alertas preventivas. |
| [pruebas-compras.md](pruebas-compras.md) | Pruebas funcionales de compras. |
| [pruebas-cuentas-por-pagar.md](pruebas-cuentas-por-pagar.md) | Pruebas de obligaciones financieras. |
| [pruebas-generales.md](pruebas-generales.md) | Verificaciones generales del frontend. |
| [manuales/compras.md](manuales/compras.md) | Manual de usuario de compras y proveedores. |

## 20. Conclusiones

La arquitectura del frontend del sistema Restaurante
Orígenes SV establece una estructura modular que
facilita la organización, reutilización y mantenimiento
del código.

La separación entre componentes visuales, servicios,
hooks, adaptadores, almacenamiento y funciones
auxiliares permite desarrollar funcionalidades de
manera organizada.

El módulo de compras incorpora mecanismos de gestión
de proveedores, registro de facturas, cálculos monetarios,
consulta de historial, obligaciones pendientes y
alertas preventivas.

La integración con inventario permite utilizar un
catálogo compartido de insumos y conservar las compras
junto con las existencias actualizadas en modo simulado.

Los servicios HTTP y los adaptadores permiten preparar
la comunicación con el backend sin modificar
directamente la estructura interna de los componentes.

El cliente HTTP incorpora mecanismos de autenticación
mediante tokens JWT.

La compilación exitosa y las 121 pruebas automatizadas
aprobadas respaldan el funcionamiento de las
características evaluadas.

La consolidación del sistema requiere completar
la integración con el backend real, coordinar las ramas
del equipo y ejecutar pruebas conjuntas antes de
establecer una versión definitiva de producción.

---

Fin de la documentación de arquitectura técnica del frontend.