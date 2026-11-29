# Pruebas generales del frontend

## 1. Información general

- Proyecto: ERP/POS Restaurante Orígenes SV.
- Rama inicial: feature/compras-proveedores.
- Rama de integración: feature/integracion-compras.
- Fecha de actualización: 29/11/2026.
- Tipo de pruebas: manuales, funcionales y automatizadas.
- Entorno: desarrollo local con Vite.
- Fuentes de datos: mocks, almacenamiento local y respuestas HTTP simuladas.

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

## 3. Pruebas manuales iniciales

Las siguientes verificaciones corresponden a las actividades realizadas inicialmente en la rama feature/compras-proveedores.

| Grupo de pruebas | Cantidad | Resultado |
|---|---:|---|
| Navegación responsiva | 7 | Aprobadas |
| Hook de caja | 5 | Aprobadas |
| Hook de alertas de stock | 6 | Aprobadas |
| Actualización de indicadores | 7 | Aprobadas |
| Compatibilidad del cliente HTTP | 5 | Aprobadas |
| Respuestas HTTP simuladas | 6 | Aprobadas |
| Navegación general | 13 | Aprobadas |
| Diseño responsivo | 13 | Aprobadas |
| Total | 62 | Aprobadas |

Estos resultados se conservan como evidencia histórica del desarrollo.

## 4. Pruebas del cliente HTTP

### 4.1. Verificaciones iniciales

- Respuesta exitosa HTTP 200.
- Error HTTP 404.
- Error HTTP 500.
- Error de conexión.
- Respuesta JSON incorrecta.
- Restauración de la función fetch original.

### 4.2. Verificaciones posteriores

- Incorporación del token de autenticación.
- Eliminación de la sesión al cerrar sesión.
- Ejecución de solicitudes PATCH.
- Propagación de errores HTTP.
- Propagación de errores por facturas duplicadas.
- Rechazo de estructuras de respuesta inválidas.
- Ausencia de sustitución automática por mocks ante errores HTTP.

Las pruebas de comunicación utilizan respuestas simuladas para verificar el comportamiento de los servicios del frontend.

## 5. Resoluciones verificadas

Durante las pruebas iniciales de diseño responsivo se utilizaron las siguientes resoluciones:

- 1366 x 768 píxeles.
- 768 x 1024 píxeles.
- 390 x 844 píxeles.
- 320 x 568 píxeles.

Estas verificaciones deberán repetirse después de incorporar los cambios visuales definitivos del equipo.

## 6. Pruebas de integración entre compras e inventario

Se realizaron verificaciones manuales y automatizadas sobre el funcionamiento compartido de ambos módulos.

| Verificación | Resultado |
|---|---|
| Consulta del catálogo compartido de insumos | Aprobada |
| Registro de una compra válida | Aprobada |
| Incremento de existencias después de una compra | Aprobada |
| Visualización de la compra en el historial | Aprobada |
| Persistencia de compras después de recargar | Aprobada |
| Persistencia de existencias después de recargar | Aprobada |
| Prevención de facturas duplicadas | Aprobada |
| Prevención de movimientos adicionales de inventario | Aprobada |
| Manejo de errores de almacenamiento | Aprobada |
| Emisión de notificaciones de cambios de inventario | Aprobada |

Las verificaciones de persistencia y actualización de existencias corresponden al modo simulado.

En modo real, las pruebas HTTP verifican que el frontend no genere un segundo movimiento de inventario después de registrar una compra.

## 7. Pruebas automatizadas generales

Fecha de verificación: 29/11/2026.

Rama: feature/integracion-compras.

Las pruebas automatizadas utilizan el módulo node:test.

### 7.1. Distribución por área funcional

| Área evaluada | Pruebas ejecutadas | Aprobadas | Fallidas |
|---|---:|---:|---:|
| Alertas preventivas de compras | 22 | 22 | 0 |
| Caja e integración simulada con POS | 3 | 3 | 0 |
| Adaptadores de compras | 16 | 16 | 0 |
| Servicios HTTP de compras y autenticación | 14 | 14 | 0 |
| Persistencia simulada de compras | 8 | 8 | 0 |
| Servicios HTTP de inventario | 16 | 16 | 0 |
| Inventario, recetas y movimientos simulados | 27 | 27 | 0 |
| Selección del modo de funcionamiento | 1 | 1 | 0 |
| Recursos humanos | 2 | 2 | 0 |
| Total | 109 | 109 | 0 |

### 7.2. Resumen de resultados

| Indicador | Resultado |
|---|---:|
| Pruebas ejecutadas | 109 |
| Pruebas aprobadas | 109 |
| Pruebas fallidas | 0 |
| Pruebas canceladas | 0 |
| Pruebas omitidas | 0 |
| Porcentaje de éxito | 100 % |
| Duración total | 7797.3345 ms |

Las pruebas relacionadas directamente con compras, proveedores, adaptadores y alertas representan 60 de las 109 pruebas generales.

Las pruebas restantes corresponden a otras áreas funcionales del frontend.

## 8. Verificación de compilación

### 8.1. Entorno utilizado

- Sistema operativo: Windows.
- Terminal: Git Bash.
- Node.js: v24.20.0.
- Vite: v6.4.6.

### 8.2. Resultados

| Indicador | Resultado |
|---|---:|
| Módulos transformados | 306 |
| Tiempo de compilación | 7.21 segundos |
| Archivo HTML | 0.54 kB |
| Archivo CSS | 255.62 kB |
| Archivo JavaScript | 473.71 kB |
| CSS comprimido mediante gzip | 35.44 kB |
| JavaScript comprimido mediante gzip | 134.55 kB |
| Estado de compilación | Exitosa |

La compilación genera los archivos estáticos necesarios para el despliegue del frontend.

Una compilación exitosa no garantiza por sí sola el funcionamiento de todos los servicios del backend.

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

## 10. Alcance de las verificaciones

Las pruebas realizadas permiten verificar:

- Reglas de negocio.
- Validaciones de datos.
- Cálculos monetarios.
- Transformación de solicitudes y respuestas.
- Persistencia simulada.
- Manejo de errores.
- Movimientos de inventario.
- Comunicación HTTP simulada.
- Operaciones simuladas de caja y recursos humanos.
- Compilación del frontend.

El porcentaje de éxito corresponde a las pruebas ejecutadas y no representa un porcentaje de cobertura del código.

Las 62 verificaciones manuales iniciales y las 109 pruebas automatizadas corresponden a diferentes etapas y metodologías de evaluación.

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

En la verificación inicial se aprobó la compilación y la suite de 109 pruebas. El resultado actualizado figura en la sección siguiente.

Estos resultados respaldan el funcionamiento de las características evaluadas, pero no sustituyen las pruebas de integración con el backend real, SQL Server y el entorno definitivo de producción.

## 14. Verificación B21 y B22

Después del control de calidad de Compras y de añadir la confirmación para facturas sin guardar, la compilación de producción finalizó correctamente y la suite completa pasó con 121 pruebas aprobadas y 0 fallidas. La documentación de Compras registra las doce pruebas nuevas y el recorrido realizado en Chrome con datos de demostración. [Resultados de B21](pruebas-compras.md#10-control-de-calidad-b21)

En B22 se repitió la compilación y se aprobaron las 121 pruebas. Las evidencias de Chrome corresponden a la ejecución del escenario simulado de Compras. [Guía de demostración](demostracion-compras.md)
