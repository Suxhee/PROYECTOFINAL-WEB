# Integración del módulo de Compras y Proveedores

## 1. Estado actual

Fecha de revisión: 29/11/2026.

El módulo de Compras y Proveedores dispone de las siguientes funcionalidades:

- Registro, consulta y actualización de proveedores.
- Registro de compras al contado y al crédito.
- Selección del tipo de documento y categoría de compra.
- Consulta del historial de compras.
- Consulta de cuentas por pagar.
- Integración con las existencias de inventario.
- Alertas preventivas de abastecimiento y precios.
- Alertas de vencimiento de facturas.
- Persistencia de información en modo simulado.

El frontend dispone de servicios preparados para consumir los endpoints del backend y adaptadores para transformar las estructuras de datos.

Las pruebas del cliente HTTP pueden usar respuestas simuladas. En modo real, los servicios dependen del contrato del servidor.

## 2. Modos de funcionamiento

El sistema permite seleccionar el modo de funcionamiento mediante la variable de entorno `VITE_USE_MOCK`.

| Valor | Funcionamiento |
|---|---|
| true | Utiliza servicios simulados y almacenamiento local. |
| false | Utiliza los servicios HTTP del backend. |

En modo real no se realiza una sustitución automática por datos simulados cuando ocurre un error HTTP.

Esto permite identificar problemas de comunicación sin presentar información ficticia como si procediera del servidor.

## 3. Endpoints de integración

Los servicios del frontend se han adaptado a los contratos de compras y autenticación revisados durante la integración.

### 3.1. Autenticación

| Método | Ruta | Función |
|---|---|---|
| POST | /api/auth/login | Iniciar sesión |
| GET | /api/auth/me | Consultar el perfil autenticado |

### 3.2. Proveedores

| Método | Ruta | Función |
|---|---|---|
| GET | /api/purchases/suppliers | Listar proveedores |
| POST | /api/purchases/suppliers | Registrar proveedor |
| PUT | /api/purchases/suppliers/:id | Actualizar proveedor |

La consulta de proveedores permite recuperar registros activos e inactivos mediante el parámetro `active`.

### 3.3. Compras

| Método | Ruta | Función |
|---|---|---|
| GET | /api/purchases | Consultar compras |
| GET | /api/purchases/:id | Consultar el detalle de una compra |
| POST | /api/purchases | Registrar una compra |
| GET | /api/purchases/payables | Consultar cuentas por pagar |
| PATCH | /api/purchases/:id/pay | Registrar el pago de una compra |

El endpoint de registro de pagos forma parte del contrato del backend revisado. Su operación todavía no está incorporada a la interfaz de cuentas por pagar.

## 4. Autenticación y cliente HTTP

El cliente HTTP centraliza las solicitudes realizadas al backend.

Los archivos relacionados con esta funcionalidad son:

| Archivo | Responsabilidad |
|---|---|
| api/client.js | Gestionar solicitudes HTTP, respuestas y errores. |
| api/auth.js | Gestionar las operaciones de autenticación. |
| api/session.js | Administrar la información de sesión. |
| api/mode.js | Seleccionar el modo real o simulado. |

El servicio de autenticación permite obtener el usuario y el token JWT proporcionados por el backend.

La información de sesión se almacena mediante `sessionStorage`.

Cuando existe un token disponible, el cliente HTTP incorpora el encabezado:

`Authorization: Bearer <token>`

El cliente admite los métodos GET, POST, PUT, PATCH y DELETE.

La interfaz visual de inicio de sesión y la protección de rutas mediante roles todavía requieren integración.

## 5. Adaptadores de datos

El archivo `api/comprasAdaptadores.js` transforma las estructuras utilizadas por el frontend en estructuras compatibles con el backend.

También normaliza las respuestas recibidas para conservar la estructura utilizada por los componentes de React.

### 5.1. Proveedores

| Frontend | Backend |
|---|---|
| compania | name |
| nombreContacto | contact |
| correo | email |
| telefono | phone |
| direccion | address |
| activo | active |

El nombre del contacto es obligatorio al registrar o editar proveedores en ambos modos. El backend real recibe y almacena el campo `contact`.

### 5.2. Compras

| Frontend | Backend |
|---|---|
| proveedorId | supplierId |
| numeroFactura | documentNumber |
| tipoDocumento | documentType |
| fecha | date |
| categoria | category |
| condicionPago | paymentCondition |
| detalles | items |
| insumoId | inventoryItemId |

Los tipos de documento permitidos son:

- factura: Factura.
- ccf: Comprobante de Crédito Fiscal.

Las categorías permitidas son:

- costo: Costo.
- gasto: Gasto.

Las condiciones de pago se transforman de CONTADO y CREDITO a contado y credito, respectivamente.

### 5.3. Conversión de paquetes

El frontend permite registrar compras mediante paquetes y unidades por paquete.

El backend recibe cantidades individuales y costos unitarios.

Las conversiones se realizan mediante las siguientes operaciones:

- Cantidad individual = cantidad de paquetes × unidades por paquete.
- Costo unitario = costo del paquete / unidades por paquete.

Por ejemplo, una compra de cinco paquetes de cien unidades con un costo de ocho dólares por paquete representa:

- Cantidad individual: 500 unidades.
- Costo unitario: $0.08.
- Subtotal: $40.00.

Esta transformación conserva el importe de la compra, sujeto a las reglas de precisión y redondeo del servidor.

### 5.4. Compras al crédito

El frontend solicita una fecha límite de pago.

El adaptador calcula la diferencia en días entre la fecha de compra y la fecha límite para generar el campo `creditDays` requerido por el backend.

### Registro de pagos a proveedores

En modo real, Cuentas por pagar permite elegir el medio y pulsar **Pagar** en la fila de una factura. La confirmación muestra el saldo que se registrará. La interfaz envía el saldo completo y actualiza la lista tras el registro. El sistema registra el pago, sin realizar transferencias externas.

La API admite `PATCH /purchases/:id/pay`, donde `id` identifica la compra al crédito de la sucursal consultada. El cuerpo requiere `paymentMethod` (`efectivo`, `transferencia`, `tarjeta` o `cheque`) y admite `amount` como importe positivo que no exceda el saldo. Si se omite `amount`, se registra el saldo completo. La respuesta devuelve el detalle actualizado de la compra con `{ success: true, data }`.

En modo simulado se consultan los saldos. El servicio de pago requiere el backend real.

## 6. Historial y paginación

El servicio de compras permite recuperar las diferentes páginas del historial proporcionado por el backend.

Las consultas solicitan hasta cien registros por página.

Cuando se necesitan los detalles históricos de los insumos, el servicio consulta individualmente las compras en grupos de diez solicitudes concurrentes.

Esta información permite comparar los costos de compras anteriores y generar alertas preventivas de incremento de precios.

## 7. Integración con inventario

El formulario de compras utiliza los insumos proporcionados por el módulo de inventario.

Esto permite trabajar con un catálogo compartido y evita mantener listas independientes de insumos para cada módulo.

### 7.1. Modo simulado

Al registrar una compra:

1. Se consulta el historial almacenado.
2. Se valida la existencia de un proveedor activo.
3. Se verifica que la factura no esté duplicada.
4. Se calculan el subtotal, IVA y total.
5. Se incrementan las existencias correspondientes.
6. Se almacena conjuntamente la compra y el estado actualizado del inventario.

La persistencia compartida reduce el riesgo de inconsistencias entre el historial de compras y las existencias.

Si falla la escritura en el almacenamiento, la operación devuelve un error.

### 7.2. Modo real

En modo real, el backend es responsable de registrar la compra y actualizar las existencias.

El frontend no realiza un segundo movimiento de entrada de inventario después de registrar la compra.

En su lugar, emite una notificación de actualización para que los componentes correspondientes puedan consultar nuevamente la información.

Esto evita duplicar movimientos de inventario desde el frontend.

## 8. Persistencia de proveedores

En modo simulado, los proveedores se almacenan mediante `localStorage`, utilizando la clave:

`origenes-proveedores-v1`

Las operaciones de registro y actualización preparan primero una nueva colección de proveedores.

La colección se guarda en el almacenamiento antes de sustituir los datos mantenidos en memoria.

De esta manera, un fallo de escritura no debe provocar que se presente un proveedor como registrado correctamente cuando no pudo almacenarse.

## 9. Validaciones implementadas

El módulo incorpora validaciones relacionadas con:

- Existencia de proveedores activos.
- Números de factura duplicados por proveedor.
- Tipos de documento permitidos.
- Categorías de compra permitidas.
- Condiciones de pago.
- Fechas de vencimiento.
- Cantidades de paquetes.
- Unidades por paquete.
- Costos de compra.
- Detalles de insumos.

Las validaciones del frontend complementan las validaciones del servidor, pero no las sustituyen.

## 10. Pruebas automatizadas

Se incorporaron pruebas automatizadas utilizando el módulo `node:test`.

| Archivo | Cantidad de pruebas |
|---|---:|
| alertas-compras.test.js | 22 |
| compras-adaptadores.test.js | 16 |
| compras-api.test.js | 18 |
| compras-mock.test.js | 14 |
| compras-borrador.test.js | 2 |
| Total de pruebas relacionadas con compras | 72 |

Las pruebas comprueban:

- Transformación de datos.
- Conversión de paquetes.
- Comunicación HTTP simulada.
- Paginación.
- Autenticación mediante token.
- Manejo de errores HTTP.
- Prevención de facturas duplicadas.
- Persistencia de compras.
- Actualización de existencias.
- Fallos de almacenamiento.
- Alertas preventivas.

### 10.1. Ejecución

Desde la raíz del repositorio:

```bash
npm run build
node --experimental-test-module-mocks --test apps/frontend/tests/*.test.js
```

El parámetro experimental permite simular módulos de JavaScript durante las pruebas sin modificar el código de producción.

Las pruebas HTTP utilizan respuestas simuladas y no requieren una conexión activa con SQL Server.

## 11. Limitaciones y actividades pendientes

- Verificar los endpoints contra el backend real.
- Comprobar la autenticación con usuarios registrados en la base de datos.
- Integrar la interfaz visual de inicio de sesión y protección de rutas.
- Confirmar el tratamiento de sucursales en modo real.
- Verificar las transacciones de compras e inventario en SQL Server.
- La interfaz registra el saldo completo en modo real. La API admite importes parciales; la pantalla no permite ingresarlos.
- Incorporar información sobre órdenes de compra pendientes de recepción.
- Verificar las reglas definitivas de precisión y redondeo monetario.
- Comprobar específicamente los fallos de almacenamiento durante la edición de proveedores.

El almacenamiento simulado está destinado al desarrollo y demostración. No sustituye una base de datos transaccional ni garantiza la consistencia de operaciones concurrentes entre diferentes usuarios.

Para revisar los datos de ejemplo y los pasos de presentación, consulta la [guía de demostración](demostracion-compras.md). La integración con el servidor requiere acordar el contexto de sucursal, conversión de paquetes y `cant_unidad`, tipos de documento, categorías y precisión del costo unitario. La autorización, el registro transaccional y el manejo de respuestas perdidas pertenecen al flujo real.

## 12. Referencias históricas del repositorio

Primera revisión de integración: 26/11/2026.

- Frontend de compras: commit 94aedc4.
- Rama develop: commit 8b69a11.
- Rama B/Sofia: commit 169658b.

Integración posterior:

- Rama de trabajo: feature/integracion-compras.
- Integración de develop: commit b058960.
- Persistencia compartida con inventario: commit 83fdbda.

## 13. Conclusión

El módulo de Compras y Proveedores dispone de una implementación funcional en modo simulado y servicios HTTP adaptados a los contratos revisados del backend.

Las pruebas automatizadas permiten verificar las principales reglas de negocio, transformaciones de datos y operaciones de integración.

La validación definitiva del modo real requiere disponer de un backend funcional, autenticación integrada y conexión con la base de datos.
