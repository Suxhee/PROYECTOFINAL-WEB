# Integración de módulos del frontend

## Información general

- Proyecto: ERP/POS Orígenes SV.
- Fecha: 26/11/2026.
- Rama: feature/compras-proveedores.
- Tecnologías: React, Vite, Bootstrap y Reactstrap.

## 1. Arquitectura del frontend

El frontend está organizado en las siguientes carpetas:

- api: servicios de comunicación con el backend.
- components: componentes compartidos.
- hooks: lógica reutilizable de React.
- mocks: datos simulados.
- pages: páginas correspondientes a cada módulo.
- routes: configuración de navegación.
- utils: funciones auxiliares.

## 2. Rutas principales

| Ruta | Módulo |
|---|---|
| /pos | Punto de venta |
| /inventario | Inventario y recetas |
| /compras | Compras y proveedores |
| /caja | Gestión de caja |
| /rrhh | Recursos humanos |

La aplicación utiliza BrowserRouter, AppRoutes,
Layout y Outlet para administrar la navegación.

## 3. Componentes compartidos

- DataTable.
- FormField.
- AlertMessage.
- LoadingSpinner.
- ConfirmModal.
- PageHeader.

Estos componentes permiten mantener una interfaz
consistente y reducir la duplicación de código.

## 4. Estrategia de integración

Se propone integrar las ramas en el siguiente orden:

1. feature/frontend-base hacia develop.
2. feature/compras-proveedores hacia develop.
3. Ramas correspondientes a los demás módulos.

El orden y método de integración deberán acordarse
con los integrantes del equipo.

Se recomienda conservar el historial de commits
al integrar la rama base, debido a que la rama
de compras deriva de ella.

## 5. Comunicación entre módulos

El registro de compras deberá actualizar las
existencias del inventario mediante el backend.

Los indicadores de caja y alertas de stock
deberán reflejar los cambios realizados en
los módulos correspondientes.

## 6. Estado de implementación y pendientes técnicos

### 6.1. Actividades completadas

- Implementación de la navegación general del frontend.
- Incorporación de indicadores de caja y alertas de stock.
- Actualización periódica de indicadores cada 30 segundos.
- Incorporación de estados de carga y mensajes de error.
- Adaptación de la navegación a dispositivos móviles.
- Centralización de las solicitudes HTTP.
- Incorporación de una pantalla para rutas inexistentes.
- Implementación de un componente ErrorBoundary.
- Implementación de alertas preventivas de compras.
- Elaboración del manual de usuario de compras y proveedores.
- Elaboración de la documentación de arquitectura técnica.

Su incorporación definitiva requiere coordinación
y aprobación del equipo.

### 6.3. Integración real

Los módulos comparten la sesión y el contexto de sucursal. En modo real, las solicitudes se dirigen a Express y los servicios persisten los datos en SQL Server. En modo simulado, las operaciones usan el almacenamiento del navegador según el módulo. Las rutas protegidas por rol y el cambio obligatorio de contraseña se describen en el [contrato HTTP](api.md).

## 8. Limitaciones actuales

Consulta las [limitaciones vigentes del sistema](documentacion-tecnica.md#limitaciones-vigentes) y los [requisitos para utilizar SQL Server](../../backend/README.md#3-instalación-y-actualización-de-sql-server).
