# Contrato inicial del API

Prefijo local: `/api`. Los recursos pueden requerir autenticación y contexto de
sucursal al incorporarse. Respuestas de error previstas: `{ "message": "..." }`.

| Método | Ruta | Uso |
|---|---|---|
| GET, POST | `/sales` | Consultar y registrar ventas |
| GET, POST, PUT, DELETE | `/inventory` | Gestionar insumos |
| GET, POST | `/purchases` | Consultar y registrar compras |
| GET | `/cash-register/status` | Estado de caja |
| POST | `/cash-register/open`, `/cash-register/close` | Apertura y cierre |
| GET, POST | `/payroll/employees` | Consultar y registrar empleados |

Este contrato es una guía de integración, no una API de producción completa.

## Caja y RRHH — contrato de integración propuesto

Para Caja y RRHH, el backend actual expone GET `/cash-register/status` y
GET `/payroll/employees` (ambas rutas responden HTTP 501). Las demás rutas y
los formatos de datos siguientes corresponden al contrato propuesto para
la integración y aún no están confirmados en el backend.
La capa `src/api/mode.js` selecciona el transporte; `client.js` solo hace HTTP.
Con `VITE_USE_MOCK=false`, un error HTTP se muestra y nunca se sustituye por mocks.

| Método | Ruta | Solicitud / respuesta esperada |
|---|---|---|
| GET | `/cash-register/status` | `{ abierta, caja: { id, cajeroId, cajeroNombre, estado, montoInicial, fechaApertura } o null, ultimoCierre? }` |
| POST | `/cash-register/open` | `{ cajeroId, montoInicial }` → estado actualizado |
| GET | `/cash-register/summary` | `{ efectivoEsperado, tarjetaEsperada, digitalEsperado }`, efectivo incluye fondo inicial |
| POST | `/cash-register/close` | `{ turnoId, efectivoContado, tarjetaContada, digitalContado, observacion }` → cierre con diferencias calculadas por servidor |
| GET | `/payroll/employees` | Array de empleados |
| POST | `/payroll/employees` | `{ nombre, dui, cargo, salarioMensual, fechaIngreso, activo }` → empleado con id |
| PUT | `/payroll/employees/:id` | Cambios de empleado; `{ activo:false }` para baja lógica (acordar si se usa PATCH) |
| POST | `/payroll/periods` | `{ anio, mes, quincena }` → planilla completa |
| GET | `/payroll/periods` | Array de `{ id, periodo, fechaGeneracion, totalLiquido }` |
| GET | `/payroll/periods/:id` | Planilla completa |

Planilla completa: `{ id, periodo, fechaGeneracion, totalLiquido, empleados: [{ id, nombre, salarioQuincenal, isss, afp, renta, liquidoPagar }] }`.
El modelo Employee del backend utiliza `branchId`, `fullName` y `active`.
La integración requiere definir la serialización de estos campos y los restantes
atributos del contrato, así como el contexto de sucursal, autenticación,
autorización de RRHH, persistencia, transacciones, validación de turnos y cálculo
definitivo de nómina.

En modo real, el registro de ventas debe validar el turno y actualizar los
ingresos de caja en la misma transacción del backend. El estado y el resumen
se consultan nuevamente después de registrar la venta. El servicio de ingresos
simulados no registra ventas reales ni sustituye esta transacción.
