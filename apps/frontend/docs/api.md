# Contrato de integración del API

Prefijo local: `/api`.

El frontend centraliza las solicitudes HTTP mediante `src/api/client.js`.

Los servicios seleccionan el modo de funcionamiento mediante la variable `VITE_USE_MOCK`.

- true: servicios simulados.
- false: servicios HTTP del backend.

En modo real, los errores HTTP no provocan una sustitución automática por datos simulados.

## Endpoints generales

| Método | Ruta | Uso |
|---|---|---|
| POST | `/auth/login` | Iniciar sesión |
| GET | `/auth/me` | Consultar usuario autenticado |
| GET, POST | `/sales` | Consultar y registrar ventas |
| GET, POST, PUT, DELETE | `/inventory` | Gestionar insumos |
| GET, POST | `/purchases` | Consultar y registrar compras |
| GET, POST | `/purchases/suppliers` | Gestionar proveedores |
| PUT | `/purchases/suppliers/:id` | Actualizar proveedor |
| GET | `/purchases/:id` | Consultar detalle de compra |
| GET | `/purchases/payables` | Consultar cuentas por pagar |
| PATCH | `/purchases/:id/pay` | Registrar pago |
| GET | `/cash-register/status` | Estado de caja |
| POST | `/cash-register/open`, `/cash-register/close` | Apertura y cierre |
| GET, POST | `/payroll/employees` | Consultar y registrar empleados |

Este documento constituye una guía de integración. La disponibilidad efectiva de los endpoints depende del estado del backend.

## Paginación de listados

Los listados de ventas, movimientos de inventario y los endpoints `GET`
`/cash-register`, `/cash-register/active`, `/cash-register/history`,
`/cash-register/movements` y `/cash-register/:id/activity` aceptan los
parámetros `page` (desde 1) y `limit` (máximo 100). Si se omiten, el servidor
usa la página 1 con 50 registros.

La respuesta mantiene `data` como arreglo y agrega `pagination`:

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 0,
    "pages": 0
  }
}
```

Los servicios de Caja recuperan las páginas sucesivas para conservar los
filtros, exportaciones y navegación local existentes.

## Autenticación

El servicio `src/api/auth.js` permite iniciar sesión, consultar el perfil autenticado y cerrar la sesión local.

### Inicio de sesión

Método: POST.

Ruta: `/auth/login`.

Solicitud:

```json
{
  "email": "usuario@ejemplo.com",
  "password": "contrasena"
}
```

Estructura esperada de respuesta:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "name": "Usuario",
      "role": "admin"
    },
    "token": "token-jwt"
  }
}
```

El usuario y el token se almacenan mediante `sessionStorage`.

Las solicitudes autenticadas incluyen el encabezado:

`Authorization: Bearer <token>`

`Login.jsx` inicia la sesión y `ProtectedRoute.jsx` protege rutas por sesión y rol. Si `mustChangePassword` está activo, redirige a `/cambiar-password`. Para cambio de clave, restablecimiento, visibilidad de sucursales y rotación de sesión, consulta [Autenticación y sucursales](../../backend/README.md#autenticación-y-sucursales).

## Gestión de proveedores

### Servicios disponibles

| Servicio | Método | Endpoint |
|---|---|---|
| listarProveedores() | GET | `/purchases/suppliers` |
| crearProveedor(datos) | POST | `/purchases/suppliers` |
| actualizarProveedor(id, datos) | PUT | `/purchases/suppliers/:id` |

En modo real se consultan los proveedores activos e inactivos mediante los parámetros `active=true` y `active=false`.

### Estructura interna del frontend

- id: identificador único.
- compania: nombre de la compañía.
- nombreContacto: nombre del contacto.
- correo: correo electrónico.
- telefono: número telefónico.
- direccion: dirección del proveedor.
- activo: estado del proveedor.
- nit: número de identificación tributaria.
- nrc: número de registro de contribuyente.

### Transformación de datos

| Frontend | Backend |
|---|---|
| compania | name |
| nombreContacto | contact |
| correo | email |
| telefono | phone |
| direccion | address |
| activo | active |

El archivo `src/api/comprasAdaptadores.js` realiza las transformaciones necesarias.

El nombre del contacto es obligatorio en modo simulado y en modo real. El adaptador lo envía como `contact`.

Los campos NIT y NRC pueden recibirse del backend, pero su captura desde el formulario todavía no está incorporada.

### Ejemplo de solicitud

POST `/purchases/suppliers`.

```json
{
  "name": "Distribuidora de alimentos",
  "contact": "Contacto de pedidos",
  "email": "proveedor@ejemplo.com",
  "phone": "77778888",
  "address": "San Salvador",
  "active": true
}
```

El estado activo se admite en la actualización de proveedores. Su tratamiento durante el registro depende de las reglas del backend.

### Validaciones del frontend

- Compañía obligatoria, máximo 50 caracteres.
- Contacto obligatorio en ambos modos, máximo 50 caracteres.
- Correo válido, máximo 50 caracteres.
- Teléfono opcional de ocho dígitos.
- Dirección opcional, máximo 100 caracteres.
- Estado activo por defecto.
- Prevención de correos duplicados en modo simulado.

### Persistencia

En modo simulado, los proveedores se almacenan mediante `localStorage`, utilizando la clave `origenes-proveedores-v1`.

Las modificaciones se guardan antes de actualizar la colección mantenida en memoria.

## Registro de compras

### Servicios implementados

| Función | Método HTTP | Endpoint |
|---|---|---|
| listarCompras() | GET | `/purchases` |
| listarCompras({ incluirDetalles: true }) | GET | `/purchases` y `/purchases/:id` |
| crearCompra(compra) | POST | `/purchases` |
| listarCuentasPorPagar() | GET | `/purchases/payables` |

### Estructura interna del frontend

- proveedorId: identificador del proveedor.
- sucursalId: identificador de sucursal en modo simulado.
- numeroFactura: número de factura.
- fecha: fecha de compra.
- tipoDocumento: factura o ccf.
- categoria: costo o gasto.
- condicionPago: CONTADO o CREDITO.
- fechaLimite: fecha límite de pago o null.
- detalles: arreglo de insumos adquiridos.

Cada detalle contiene:

- insumoId.
- cantidadPaquete.
- unidadesPaquete.
- costoPaquete.

### Estructura enviada al backend

| Frontend | Backend |
|---|---|
| proveedorId | supplierId |
| numeroFactura | documentNumber |
| fecha | date |
| tipoDocumento | documentType |
| categoria | category |
| condicionPago | paymentCondition |
| fechaLimite | creditDays, mediante cálculo de días |
| detalles | items |
| insumoId | inventoryItemId |
| cantidadPaquete × unidadesPaquete | quantity |
| costoPaquete / unidadesPaquete | unitCost |

### Ejemplo de solicitud

POST `/purchases`.

```json
{
  "supplierId": 1,
  "documentType": "ccf",
  "documentNumber": "FAC-001",
  "date": "2026-11-29",
  "category": "costo",
  "paymentCondition": "credito",
  "creditDays": 30,
  "items": [
    {
      "inventoryItemId": 1,
      "quantity": 500,
      "unitCost": 0.08
    }
  ]
}
```

El ejemplo representa cinco paquetes de cien unidades con un costo de ocho dólares por paquete.

El costo unitario enviado al backend no incluye IVA.

### Tipos de documento

- factura: Factura.
- ccf: Comprobante de Crédito Fiscal.

### Categorías

- costo: Costo.
- gasto: Gasto.

### Reglas de negocio del frontend

- El proveedor debe existir y estar activo.
- El número de factura es obligatorio.
- La fecha de compra es obligatoria.
- El tipo de documento debe ser válido.
- La categoría de compra debe ser válida.
- Una compra debe contener al menos un insumo.
- No se permiten insumos duplicados en el formulario.
- Las cantidades deben ser enteros positivos.
- El costo debe ser positivo y tener máximo dos decimales por paquete.
- El número de factura no debe repetirse para un mismo proveedor.
- Las compras al crédito requieren una fecha límite de pago.
- La fecha límite no puede ser anterior a la fecha de compra.
- Las compras al contado se consideran pagadas.
- Las compras al crédito se consideran pendientes de pago.

### Cálculos monetarios

- Subtotal por detalle = cantidadPaquete × costoPaquete.
- Subtotal de compra = suma de subtotales.
- IVA = subtotal × 0.13.
- Total = subtotal + IVA.
- Saldo pendiente al contado = 0.
- Saldo pendiente al crédito = total.

En modo simulado, los importes monetarios se redondean a dos decimales.

En modo real, los importes definitivos proceden del backend.

### Integración con inventario

En modo simulado, la compra y las existencias actualizadas se guardan conjuntamente en el almacenamiento local.

El registro de una factura duplicada no genera movimientos adicionales de inventario.

En modo real, el backend es responsable de actualizar las existencias al registrar la compra.

El frontend emite una notificación de actualización sin generar un segundo movimiento de entrada.

## Historial de compras y cuentas por pagar

### Historial de compras

El historial utiliza el servicio `listarCompras()`.

En modo real, el servicio recupera las páginas disponibles mediante solicitudes con los parámetros `page` y `limit`.

Cuando se requiere información detallada de los insumos, se consulta el endpoint `/purchases/:id`.

La información presentada incluye:

- Fecha de compra.
- Proveedor.
- Número de factura.
- Total de compra.
- Condición de pago.
- Estado de pago.

### Filtros disponibles

- Proveedor.
- Estado de pago: pagada o pendiente.

Ambos filtros pueden utilizarse simultáneamente.

### Cuentas por pagar

En modo simulado, las cuentas por pagar se obtienen filtrando las compras al crédito que todavía no han sido pagadas.

En modo real, se utiliza el endpoint:

GET `/purchases/payables`.

### Reglas de negocio

- Las compras al contado se consideran pagadas.
- Las compras al crédito se consideran pendientes.
- Las compras pagadas no forman parte de la deuda.
- El saldo pendiente se reduce con los pagos registrados. Sin pagos previos, equivale al total de la factura.
- Una factura está vencida cuando su fecha límite es anterior a la fecha actual.
- Una factura que vence el día actual todavía se considera pendiente y no vencida.

### Indicadores

- Deuda total con proveedores.
- Cantidad de facturas pendientes.
- Cantidad de facturas vencidas.

### Registro de pagos

En modo real, Cuentas por pagar permite elegir el medio y pulsar **Pagar** en la fila de una factura. La confirmación muestra el saldo que se registrará. La interfaz envía el saldo completo y actualiza la lista tras el registro. El sistema registra el pago, sin realizar transferencias externas.

La API admite `PATCH /purchases/:id/pay`, donde `id` identifica la compra al crédito de la sucursal consultada. El cuerpo requiere `paymentMethod` (`efectivo`, `transferencia`, `tarjeta` o `cheque`) y admite `amount` como importe positivo que no exceda el saldo. Si se omite `amount`, se registra el saldo completo. La respuesta devuelve el detalle actualizado de la compra con `{ success: true, data }`.

En modo simulado se pueden consultar las obligaciones, pero el servicio no admite registrar el pago.

## Manejo de respuestas y errores

Los servicios de compras esperan respuestas exitosas con una estructura que contiene las propiedades `success` y `data`.

Las respuestas de historial pueden incluir información adicional de paginación.

El cliente HTTP centraliza el procesamiento de respuestas y errores.

Los componentes utilizan `async/await` y `try/catch/finally` para controlar las operaciones asíncronas y los estados de carga, éxito y error.

El botón de registro permanece deshabilitado mientras se procesa la solicitud.

## Limitaciones actuales del módulo de compras

- La integración HTTP está implementada y probada con respuestas simuladas.
- La conexión con el backend real todavía requiere validación.
- Se utiliza provisionalmente la sucursal 1 en modo simulado.
- El contexto de sucursal en modo real requiere confirmación.
- La interfaz registra el saldo completo en modo real. Los importes parciales se admiten mediante la API.
- No se dispone de información sobre órdenes de compra pendientes de recepción.
- La persistencia local no sustituye las transacciones de SQL Server.
- Las reglas definitivas de precisión monetaria deben verificarse con el servidor.

Para consultar información adicional sobre la implementación, las pruebas y las actividades pendientes, véase [Integración del módulo de Compras y Proveedores](integracion-backend-compras.md).


Compras envía `quantityPackages`, `unitsPerPackage` y `packageCost`. SQL Server recibe el incremento calculado por el servicio, que multiplica además por `cant_unidad`. El historial y la alerta preventiva usan la multiplicación de paquetes por unidades. Para insumos con `cant_unidad` distinto de 1, estas cantidades pueden diferir. Consulta [Integración de Compras](integracion-backend-compras.md).

## Contratos vigentes de los demás módulos

Todas las rutas son relativas a `/api`. Con `VITE_USE_MOCK=false`, `client.js` realiza HTTP y propaga los errores al módulo.

| Módulo | Lecturas | Escrituras |
|---|---|---|
| Inventario | `GET /inventory`, `/inventory/:id`, `/inventory/alerts/low-stock`, `/inventory/movements` | `POST /inventory`, `PUT` y `DELETE /inventory/:id`, `POST /inventory/:id/adjust` |
| Productos y recetas | `GET /products`, `/products/:id`, `/recipes`, `/recipes/:id`, `/recipes/product/:productId`, `/recipes/products` | `POST /products` y `/recipes`, `PUT` y `DELETE` por ID. `/recipes/products` también expone operaciones de catálogo. |
| POS | `GET /sales`, `/sales/:id`, `/sales/summary/daily` | `POST /sales` registra una venta con turno, partidas, medio, comprobante e idempotencia. `PATCH /sales/:id/void` cancela pedidos que cumplen las condiciones del API. |
| Caja | `GET /cash-register`, `/available`, `/active`, `/current`, `/status`, `/summary`, `/history`, `/movements`, `/:id`, `/:id/activity`, bajo el mismo prefijo | `POST /cash-register/open`, `/cash-register/movements`, `/cash-register/close` |
| RRHH | `GET /payroll/employees`, `/payroll/employees/:id`, `/payroll`, `/payroll/:id`, `/payroll/periods`, `/payroll/periods/:id`, `/payroll/:id/payslip/:employeeId` | Altas, edición y baja en `/payroll/employees`. Generación con `POST /payroll/generate` o `/payroll/periods`. Pago con `PATCH /payroll/:id/pay` o `/payroll/periods/:id/pay`. Anulación con `DELETE /payroll/:id`. |

Consulta el [README del backend](../../backend/README.md#4-seguridad-y-contratos-http) para los cuerpos, roles, respuestas y reglas transaccionales.
