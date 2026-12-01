# Pruebas generales del frontend

## 1. Información general

- Proyecto: ERP/POS Restaurante Orígenes SV.
- Rama inicial: feature/compras-proveedores.

## 2. Mejoras implementadas

### 2.1. Barra de navegación

- Menú desplegable para dispositivos móviles.
- Cierre del menú al seleccionar un módulo.
- Actualización de indicadores al cambiar de ruta.
- Actualización periódica de indicadores cada 30 segundos.

### 2.2. Hooks personalizados

- Incorporación de funciones de actualización.
- Manejo de estados de carga.
- Manejo de errores.
- Limpieza de efectos.
- Filtrado de insumos con stock bajo.
- Consulta del catálogo compartido de inventario.
- Actualización de información mediante notificaciones de cambios.

### 2.3. Cliente HTTP

- Manejo centralizado de errores de conexión.
- Manejo de respuestas JSON incorrectas.
- Conservación de errores de cancelación.
- Manejo de códigos de estado HTTP.
- Incorporación del encabezado de autenticación Bearer.
- Incorporación del método PATCH.
- Separación entre servicios reales y simulados.

### 2.4. Integración de compras e inventario

- Utilización de un catálogo compartido de insumos.
- Actualización de existencias después de registrar compras simuladas.
- Persistencia compartida de compras e inventario.
- Prevención de movimientos duplicados.
- Manejo de errores de almacenamiento.
- Notificación de cambios de inventario.

### 2.5. Integración con el backend

- Implementación de adaptadores de compras y proveedores.
- Preparación de solicitudes HTTP.
- Normalización de respuestas.
- Consulta paginada del historial de compras.
- Consulta de cuentas por pagar.
- Implementación de servicios de autenticación.
- Administración de sesión mediante sessionStorage.

La comunicación con el servidor real todavía requiere validación.

## Comportamiento del cliente HTTP y del almacenamiento compartido

- El cliente procesa respuestas JSON, errores HTTP y fallos de conexión. Valida el formato de la respuesta, usa el token de sesión y admite solicitudes PATCH. En modo real propaga el error recibido y no sustituye automáticamente el resultado por datos simulados. Las pruebas pueden reemplazar y restaurar `fetch`.
- En demostración, Compras e Inventario comparten el catálogo. Registrar una compra actualiza el historial y las existencias mediante el almacenamiento compartido y emite una notificación de inventario.
- En modo real, el frontend deja al backend la actualización de existencias tras registrar una compra.
- La suite usa `node:test` y simula las respuestas HTTP.
## 9. Comandos de verificación

Los comandos deben ejecutarse desde la raíz del repositorio.

### 9.1. Compilación de producción

```bash
npm run build
```

### 9.2. Ejecución de pruebas automatizadas

```bash
node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

### 9.3. Compilación y pruebas consecutivas

```bash
npm run build && node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

### 9.4. Verificación de cambios mediante Git

```bash
git status --short
git diff --check
```

La simulación de módulos utiliza una funcionalidad experimental de Node.js.

La advertencia ExperimentalWarning observada durante la ejecución no representa un fallo de las pruebas.

La compatibilidad de esta funcionalidad con otras versiones de Node.js deberá verificarse antes de establecer una configuración definitiva de pruebas.

## 11. Limitaciones y pruebas pendientes

- Integración con el backend real.
- Verificación de transacciones contra SQL Server.
- Autenticación con usuarios reales.
- Autorización mediante roles.
- Integración de la interfaz visual de inicio de sesión.
- Verificación del contexto de sucursal.
- Consultas periódicas contra el servidor real.
- Actualización de indicadores mediante operaciones reales.
- Pruebas de concurrencia.
- Verificación definitiva de dependencias.
- Pruebas responsivas posteriores a los cambios visuales.
- Pruebas funcionales conjuntas con todos los módulos integrados.
- Despliegue público y validación del entorno de producción.

## 12. Documentación relacionada

- [Pruebas de compras](pruebas-compras.md).
- [Pruebas de cuentas por pagar](pruebas-cuentas-por-pagar.md).
- [Alertas preventivas de compras](alertas-preventivas-compras.md).
- [Integración del backend de compras](integracion-backend-compras.md).
- [Arquitectura técnica del frontend](arquitectura.md).
- [Instalación y despliegue](instalacion-despliegue.md).

## 13. Conclusión

El frontend dispone de una estructura modular que permite verificar sus funcionalidades mediante pruebas manuales y automatizadas.

La integración de compras e inventario ha permitido utilizar un catálogo compartido y conservar las operaciones realizadas en el entorno simulado.
