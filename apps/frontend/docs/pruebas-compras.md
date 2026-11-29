# Pruebas funcionales y automatizadas del módulo de compras

Fecha de revisión: 29 de noviembre de 2026.

## 1. Pruebas iniciales

Fecha: 26 de noviembre de 2026.

Rama: feature/compras-proveedores.

Entorno: frontend con VITE_USE_MOCK=true.

### 1.1. Validaciones del formulario

| Prueba | Resultado |
|---|---|
| Formulario vacío | Aprobada |
| Proveedor obligatorio | Aprobada |
| Número de factura obligatorio | Aprobada |
| Crédito sin fecha límite | Aprobada |
| Fecha límite incorrecta | Aprobada |
| Insumo obligatorio | Aprobada |
| Cantidad negativa | Aprobada |
| Cantidad decimal | Aprobada |
| Unidades iguales a cero | Aprobada |
| Costo negativo | Aprobada |
| Costo con tres decimales | Aprobada |
| Formulario válido | Aprobada |

Resultado: 12 de 12 pruebas aprobadas.

### 1.2. Pruebas funcionales iniciales

| Prueba | Resultado |
|---|---|
| Registrar compra al contado | Aprobada |
| Rechazar factura duplicada | Aprobada |
| Visualizar compra en historial | Aprobada |
| Registrar compra al crédito | Aprobada |
| Registrar compra con varios insumos | Aprobada |
| Misma factura con otro proveedor | Aprobada |
| Persistencia al cambiar de pestaña | Aprobada |
| Reinicio de datos al recargar | Aprobada |
| Revisión de consola | Aprobada |
| Compilación del frontend | Aprobada |

Resultado: 10 de 10 pruebas aprobadas.

El reinicio de datos al recargar correspondía al comportamiento esperado de la implementación inicial. Posteriormente, se incorporó persistencia mediante localStorage.

## 2. Pruebas posteriores a la integración

Fecha de revisión: 29 de noviembre de 2026.

Rama: feature/integracion-compras.

Entorno: frontend con VITE_USE_MOCK=true.

### 2.1. Caso de prueba de registro de compra

Se realizó una compra utilizando el catálogo compartido de inventario.

| Campo | Valor |
|---|---|
| Número de factura | PRUEBA-B19-001 |
| Tipo de documento | Factura |
| Categoría | Gasto |
| Cantidad de paquetes | 2 |
| Unidades por paquete | 100 |
| Costo por paquete | $5.00 |

### 2.2. Resultados monetarios

| Concepto | Resultado esperado | Resultado obtenido |
|---|---:|---:|
| Cantidad adquirida | 200 | 200 |
| Subtotal | $10.00 | $10.00 |
| IVA | $1.30 | $1.30 |
| Total | $11.30 | $11.30 |

### 2.3. Verificaciones manuales

| Prueba | Resultado |
|---|---|
| Seleccionar tipo de documento | Aprobada |
| Seleccionar categoría de compra | Aprobada |
| Calcular subtotal, IVA y total | Aprobada |
| Registrar una compra válida | Aprobada |
| Incrementar las existencias en 200 unidades | Aprobada |
| Visualizar la compra en el historial | Aprobada |
| Conservar la compra después de recargar | Aprobada |
| Conservar las existencias después de recargar | Aprobada |
| Rechazar nuevamente la misma factura | Aprobada |
| Restablecer los valores iniciales del formulario | Aprobada |

## 3. Pruebas automatizadas

Las pruebas automatizadas se implementaron mediante node:test y node:assert/strict.

### 3.1. Alertas preventivas

Archivo: `tests/alertas-compras.test.js`.

| Área evaluada | Resultado |
|---|---|
| Proyección de existencias | Aprobada |
| Abastecimiento insuficiente | Aprobada |
| Exceso de inventario | Aprobada |
| Cantidades recomendadas | Aprobada |
| Cálculo de costos unitarios | Aprobada |
| Comparación de precios históricos | Aprobada |
| Incrementos de precios | Aprobada |
| Fechas y vencimientos | Aprobada |
| Condiciones límite | Aprobada |

Resultado: 22 de 22 pruebas aprobadas.

### 3.2. Adaptadores de compras

Archivo: `tests/compras-adaptadores.test.js`.

| Prueba | Resultado |
|---|---|
| Extraer datos del backend | Aprobada |
| Rechazar respuestas no exitosas | Aprobada |
| Rechazar respuestas sin una lista válida | Aprobada |
| Normalizar un proveedor | Aprobada |
| Normalizar un proveedor inactivo | Aprobada |
| Preparar datos de un proveedor | Aprobada |
| Calcular días de crédito | Aprobada |
| Rechazar fechas límite anteriores a la compra | Aprobada |
| Convertir paquetes en unidades individuales | Aprobada |
| Conservar el subtotal durante la conversión | Aprobada |
| Preparar una compra al contado | Aprobada |
| Preparar una compra al crédito | Aprobada |
| Rechazar cantidades negativas | Aprobada |
| Rechazar unidades por paquete iguales a cero | Aprobada |
| Normalizar una compra del backend | Aprobada |
| Normalizar una compra pagada sin detalles | Aprobada |

Resultado: 16 de 16 pruebas aprobadas.

### 3.3. Servicios HTTP

Archivo: `tests/compras-api.test.js`.

| Prueba | Resultado |
|---|---|
| Consultar proveedores activos e inactivos | Aprobada |
| Enviar un nuevo proveedor | Aprobada |
| Actualizar un proveedor | Aprobada |
| Recuperar todas las páginas del historial | Aprobada |
| Consultar detalles históricos | Aprobada |
| Aceptar un historial vacío | Aprobada |
| Rechazar una paginación inválida | Aprobada |
| Registrar compras sin duplicar movimientos | Aprobada |
| Consultar cuentas por pagar | Aprobada |
| Propagar errores HTTP sin recurrir a mocks | Aprobada |
| Propagar errores de facturas duplicadas | Aprobada |
| Iniciar sesión y enviar el token | Aprobada |
| Eliminar la sesión al cerrar sesión | Aprobada |
| Realizar solicitudes PATCH | Aprobada |

Resultado: 14 de 14 pruebas aprobadas.

Estas pruebas utilizan respuestas HTTP simuladas. No requieren una conexión activa con el backend ni con SQL Server.

### 3.4. Persistencia y consistencia

Archivo: `tests/compras-mock.test.js`.

| Prueba | Resultado |
|---|---|
| Conservar el tipo de documento | Aprobada |
| Conservar la categoría de compra | Aprobada |
| Rechazar un tipo de documento inválido | Aprobada |
| Rechazar una categoría inválida | Aprobada |
| Evitar incrementos de inventario por facturas duplicadas | Aprobada |
| Conservar la compra y el inventario en el almacenamiento | Aprobada |
| Evitar modificaciones del historial e inventario ante una compra fallida | Aprobada |
| Evitar modificaciones en memoria ante un registro fallido de proveedor | Aprobada |

Resultado: 8 de 8 pruebas aprobadas.

Las pruebas utilizan almacenamiento simulado y permiten reproducir errores de escritura de manera controlada.

## 4. Resumen de pruebas automatizadas

| Archivo | Ejecutadas | Aprobadas | Fallidas |
|---|---:|---:|---:|
| alertas-compras.test.js | 22 | 22 | 0 |
| compras-adaptadores.test.js | 16 | 16 | 0 |
| compras-api.test.js | 14 | 14 | 0 |
| compras-mock.test.js | 8 | 8 | 0 |
| Total | 60 | 60 | 0 |

Porcentaje de éxito de las pruebas relacionadas con compras: 100 %.

## 5. Verificación general del frontend

Fecha: 29 de noviembre de 2026.

Entorno:

- Node.js v24.20.0.
- Vite v6.4.6.
- Windows.
- Git Bash.

| Indicador | Resultado |
|---|---:|
| Módulos compilados | 306 |
| Tiempo de compilación | 7.21 segundos |
| Pruebas generales ejecutadas | 109 |
| Pruebas aprobadas | 109 |
| Pruebas fallidas | 0 |
| Duración de las pruebas | 7797.3345 ms |

Las 60 pruebas relacionadas con compras forman parte de las 109 pruebas generales del frontend.

## 6. Comandos de ejecución

Desde la raíz del repositorio:

### Compilación

```bash
npm run build
```

### Pruebas específicas de compras

```bash
node --experimental-test-module-mocks --test apps/frontend/tests/alertas-compras.test.js apps/frontend/tests/compras-adaptadores.test.js apps/frontend/tests/compras-api.test.js apps/frontend/tests/compras-mock.test.js
```

### Pruebas generales

```bash
node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

### Verificación de cambios

```bash
git status --short
git diff --check
```

El parámetro experimental permite utilizar la simulación de módulos de Node.js durante las pruebas.

La advertencia ExperimentalWarning no representa un fallo de ejecución.

## 7. Herramientas utilizadas

- Navegador web.
- Herramientas de desarrollo del navegador.
- Git Bash.
- Visual Studio Code.
- Vite.
- Node.js.
- node:test.
- node:assert/strict.
- Simulación de respuestas HTTP.
- Simulación de almacenamiento local.
- Git.

## 8. Pruebas pendientes

- Comunicación con el backend real.
- Autenticación con usuarios registrados en SQL Server.
- Autorización de operaciones mediante roles.
- Registro transaccional de compras e inventario.
- Verificación de precisión monetaria del servidor.
- Validación del contexto de sucursal.
- Recuperación de datos dañados y escrituras simultáneas entre pestañas en el almacenamiento compartido con Inventario.
- Operaciones concurrentes de diferentes usuarios.
- Integración financiera entre compras y caja.
- Pruebas conjuntas del sistema desplegado.

## 9. Conclusión

El módulo de compras funciona satisfactoriamente en el entorno simulado para los escenarios evaluados.

La integración con inventario permite conservar las compras registradas y las existencias actualizadas después de recargar la aplicación.

Las pruebas automatizadas respaldan las validaciones, transformaciones de datos, operaciones HTTP simuladas y mecanismos de persistencia implementados.

La ejecución histórica pasó con 109 pruebas, incluidas 60 de Compras. La sección de B21 recoge el resultado ampliado.

Estos resultados no representan una cobertura completa del código ni sustituyen las pruebas de integración con el backend real y SQL Server.

## 10. Control de calidad B21

La ejecución final de B21 conservó las 109 pruebas anteriores y añadió doce. La compilación de producción finalizó correctamente. El resultado fue **121 aprobadas y 0 fallidas**.

| Gravedad | Hallazgo | Corrección y comprobación |
| --- | --- | --- |
| Alta | Una lectura fallida de proveedores podía sustituir el catálogo por los datos iniciales y permitir una escritura sobre el registro original. | Se leen los datos antes de operar. Solo se usan datos iniciales cuando no hay un registro previo. Se rechazan datos ilegibles e identificadores repetidos. Las pruebas comprueban que una lectura o edición fallida conserva los datos anteriores. |
| Alta | El servicio simulado podía aceptar compras mal formadas al invocarse sin pasar por el formulario. | Se validan proveedor, número, fechas, condición, documento, categoría, detalles, identificadores, cantidades y costos. Se probaron proveedores inexistentes e inactivos, insumos inexistentes y repetidos, facturas en blanco, cantidades decimales o fuera del rango seguro, valores no finitos y ausencia de escritura ante errores. |
| Media | La protección visual del botón dependía de que React alcanzara a renderizar el estado de guardado. | Una referencia bloquea el envío de forma inmediata. Se comprobó un doble envío de formulario en Chrome y dos llamadas concurrentes a la compra simulada. El historial y el inventario recibieron una sola entrada. |
| Media | El formulario y el servicio redondeaban importes por separado. | Ambos calculan en centavos, aplican IVA del 13 % al subtotal y redondean el impuesto una vez. Contado se mantiene pagado y crédito conserva el total como saldo pendiente. La prueba de importes pequeños comprueba subtotal de $0.38, IVA de $0.05 y total de $0.43. |
| Media | La paginación podía repetir compras o cambiar el número de páginas durante el recorrido. También podían llegar importes no numéricos. | Se comprueba la coherencia de las páginas y se rechazan identificadores repetidos e importes inválidos. Las simulaciones HTTP cubren 400, 401, 403, 404, 409, 500, 503, JSON inválido y fallo de conexión. |
| Media | Al cambiar de pestaña dentro de Compras se podía perder una factura modificada. | Nueva compra compara los datos actuales con los valores iniciales. El diálogo permite seguir editando o descartar los cambios. Se agregaron dos pruebas para detectar valores cambiados, cambios revertidos y modificaciones de partidas. |

### Resultados en Chrome

Se usó un perfil temporal en modo demostración. Se comprobó el rechazo de campos obligatorios y de un correo duplicado con mayúsculas, el alta de un proveedor, su edición a inactivo y su exclusión del selector de compras. El formulario de factura mostró errores al enviarse incompleto.

Se simuló un fallo de escritura de inventario. La factura conservó los campos y el almacenamiento no recibió una escritura parcial. Al restablecer el almacenamiento se registró una compra al contado de $11.30 y otra al crédito de $33.90. El café pasó de 180 a 190 y luego a 205 g. Después de recargar quedaron las dos facturas en el historial y los 205 g en inventario. De las dos compras, solo la de crédito apareció en Cuentas por pagar.

Se confirmó que una factura intacta o devuelta a sus valores iniciales permite cambiar de pestaña directamente. Con cambios pendientes, el diálogo se abrió al activar otra pestaña con el teclado. Seguir editando y Escape conservaron el número de factura. Descartar abrió la pestaña solicitada y dejó vacío el formulario al volver. Después del fallo de escritura los datos siguieron protegidos. Tras un registro exitoso se pudo cambiar de pestaña sin aviso.

La prueba automatizada de migración verificó la lectura de `origenes-compras-v1` cuando el estado conjunto anterior no incluía compras. El inventario simulado guarda historial, existencias y movimiento mediante una escritura conjunta. Esta comprobación cubre el fallo de escritura dentro de una sesión. Dos pestañas independientes aún pueden competir sobre el mismo estado compartido.

### Límites y decisiones pendientes

- B23 debe comprobar las restricciones del servidor, la unicidad transaccional, el momento de confirmación del inventario y el comportamiento si un POST fue aplicado pero su respuesta se perdió. También debe confirmar la precisión de `unitCost` cuando el costo por paquete dividido entre las unidades produce un decimal periódico.
- El almacenamiento conjunto de inventario es compartido. La recuperación de estructuras dañadas y la coordinación de escrituras entre pestañas requieren revisión con el responsable de Inventario.
- La confirmación protege los cambios al navegar entre las pestañas internas de Compras. El formulario permanece en memoria. Recargar o salir del módulo queda fuera del alcance de esta protección.
- El cliente envía el JWT como Bearer y guarda la sesión en `sessionStorage`. Las pruebas de autenticación se ejecutaron con respuestas simuladas. La autorización por roles, expiración y revocación corresponden al servidor. Compras muestra los textos con React y no inserta HTML recibido de la API. La revisión de accesibilidad cubrió etiquetas y mensajes visibles, sin prueba de lector de pantalla.

## 11. Evidencias y demostración B22

Se generaron 16 capturas de la aplicación en Chrome con un perfil temporal. El escenario incluye el alta y la edición de un proveedor ficticio, las compras al contado y al crédito, alertas de existencias, precio y vencimiento, filtros, rechazo de una factura repetida y persistencia tras recargar. Se comprobó también que cancelar el aviso de una factura sin guardar conserva sus datos. La suite volvió a pasar con 121 aprobadas y 0 fallidas. [Evidencias del manual](manuales/compras.md#15-capturas-y-evidencias) · [Guía de demostración](demostracion-compras.md)
