# Pruebas funcionales y automatizadas del módulo de compras

## Validaciones del formulario

El registro requiere proveedor, número de factura y al menos un insumo. El crédito requiere una fecha límite válida. La cantidad de paquetes y las unidades por paquete deben ser enteras positivas. El costo debe ser positivo y admite hasta dos decimales.

### Ejemplo de cálculo

Una factura de categoría Gasto con dos paquetes de 100 unidades a $5.00 por paquete registra 200 unidades. El subtotal esperado es $10.00, el IVA $1.30 y el total $11.30. Para un recorrido completo, consulta la [guía de demostración](demostracion-compras.md).

## 3. Pruebas automatizadas

Las pruebas automatizadas se implementaron mediante node:test y node:assert/strict.

### 3.1. Alertas preventivas

Archivo: `tests/alertas-compras.test.js`.

- Proyección de existencias
- Abastecimiento insuficiente
- Exceso de inventario
- Cantidades recomendadas
- Cálculo de costos unitarios
- Comparación de precios históricos
- Incrementos de precios
- Fechas y vencimientos
- Condiciones límite

### 3.2. Adaptadores de compras

Archivo: `tests/compras-adaptadores.test.js`.

- Extraer datos del backend
- Rechazar respuestas no exitosas
- Rechazar respuestas sin una lista válida
- Normalizar un proveedor
- Normalizar un proveedor inactivo
- Preparar datos de un proveedor
- Calcular días de crédito
- Rechazar fechas límite anteriores a la compra
- Convertir paquetes en unidades individuales
- Conservar el subtotal durante la conversión
- Preparar una compra al contado
- Preparar una compra al crédito
- Rechazar cantidades negativas
- Rechazar unidades por paquete iguales a cero
- Normalizar una compra del backend
- Normalizar una compra pagada sin detalles

### 3.3. Servicios HTTP

Archivo: `tests/compras-api.test.js`.

- Consultar proveedores activos e inactivos
- Enviar un nuevo proveedor
- Actualizar un proveedor
- Recuperar todas las páginas del historial
- Consultar detalles históricos
- Aceptar un historial vacío
- Rechazar una paginación inválida
- Registrar compras sin duplicar movimientos
- Consultar cuentas por pagar
- Propagar errores HTTP sin recurrir a mocks
- Propagar errores de facturas duplicadas
- Iniciar sesión y enviar el token
- Eliminar la sesión al cerrar sesión
- Realizar solicitudes PATCH

Estas pruebas utilizan respuestas HTTP simuladas. No requieren una conexión activa con el backend ni con SQL Server.

### 3.4. Persistencia y consistencia

Archivo: `tests/compras-mock.test.js`.

- Conservar el tipo de documento
- Conservar la categoría de compra
- Rechazar un tipo de documento inválido
- Rechazar una categoría inválida
- Evitar incrementos de inventario por facturas duplicadas
- Conservar la compra y el inventario en el almacenamiento
- Evitar modificaciones del historial e inventario ante una compra fallida
- Evitar modificaciones en memoria ante un registro fallido de proveedor

Las pruebas utilizan almacenamiento simulado y permiten reproducir errores de escritura de manera controlada.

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

La integración con Inventario conserva las compras y las existencias después de recargar en modo simulado.

## 10. Control de calidad B21

| Gravedad | Situación | Protección |
|---|---|---|
| Alta | Almacenamiento de proveedores ilegible | Leer antes de escribir. Usar datos iniciales cuando el registro no existe y rechazar datos ilegibles o con IDs repetidos. |
| Alta | Solicitud que evita el formulario | Validar proveedor, factura, fechas, condición, documento, categoría, insumos, cantidades y costos en el servicio simulado. |
| Media | Envío repetido | Bloquear el envío inmediatamente y conservar una sola entrada por factura. |
| Media | Redondeo de importes | Formulario y servicio calculan en centavos, aplican IVA del 13 % y redondean el impuesto una vez. Contado queda pagado y crédito conserva el saldo. |
| Media | Paginación e importes inválidos | Validar páginas e identificadores y rechazar importes no numéricos. El cliente maneja errores HTTP, JSON inválido y fallos de conexión. |
| Media | Formulario modificado | Comparar valores con el estado inicial y ofrecer Seguir editando o Descartar cambios al cambiar de pestaña. |

La migración lee `origenes-compras-v1` si el estado compartido anterior no contiene compras. El inventario simulado guarda el historial, las existencias y los movimientos mediante una escritura conjunta. Las pestañas independientes pueden competir por ese estado.

### Límites y decisiones pendientes

- B23 debe comprobar las restricciones del servidor, la unicidad transaccional, el momento de confirmación del inventario y el comportamiento si un POST fue aplicado pero su respuesta se perdió. También debe confirmar la precisión de `unitCost` cuando el costo por paquete dividido entre las unidades produce un decimal periódico.
- El almacenamiento conjunto de inventario es compartido. La recuperación de estructuras dañadas y la coordinación de escrituras entre pestañas requieren revisión con el responsable de Inventario.
- La confirmación protege los cambios al navegar entre las pestañas internas de Compras. El formulario permanece en memoria. Recargar o salir del módulo queda fuera del alcance de esta protección.
- El cliente envía el JWT como Bearer y guarda la sesión en `sessionStorage`. La autorización por roles, la expiración y la revocación corresponden al servidor. Compras muestra texto en React sin insertar HTML recibido de la API.
