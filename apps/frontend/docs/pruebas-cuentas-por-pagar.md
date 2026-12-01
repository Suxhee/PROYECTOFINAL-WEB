# Pruebas funcionales: Historial de compras y cuentas por pagar

## Información general

- Proyecto: ERP/POS Restaurante Orígenes SV.
- Módulo: Compras y Proveedores.

## Objetivo

Verificar el funcionamiento del historial de compras,
los filtros, el cálculo de cuentas por pagar y la
identificación de facturas vencidas.

## Reglas de consulta

- El historial filtra por proveedor, estado o ambos criterios.
- Cuentas por pagar excluye las compras pagadas y suma los saldos pendientes.
- Una factura pasa a vencida cuando su fecha límite ya transcurrió. Si vence hoy, permanece pendiente.
- Registrar una compra al contado no aumenta la deuda pendiente.

## Limitaciones

- En modo simulado, la información se conserva en `localStorage`.
- La información almacenada localmente no se sincroniza entre dispositivos.
- En modo real, el usuario puede elegir el medio de pago y pulsar **Pagar** para registrar el saldo completo. La API admite un importe explícito. El registro no realiza transferencias externas.
- La integración con el backend y SQL Server está pendiente.
- Las reglas de vencimiento deben confirmarse con el equipo.

## Actualización posterior a la integración

Después de integrar los módulos y actualizar los servicios
de compras, se incorporaron las siguientes mejoras:

- Persistencia local de las compras registradas.
- Consulta de obligaciones pendientes mediante listarCuentasPorPagar.
- Consulta del endpoint GET /purchases/payables en modo real.
- Normalización de las respuestas del backend.
- Manejo de errores de comunicación.
- Pruebas automatizadas del servicio de cuentas por pagar mediante respuestas HTTP simuladas.
