# Manual de usuario: Caja y flujos

El módulo permite administrar la apertura y el cierre de turnos de caja y consultar el resultado del último cierre.

## Apertura de caja

1. Ingresa a **Caja y Flujos**.
2. Verifica que el estado coincida con la Navbar.
3. Selecciona un cajero activo como responsable.
4. Introduce el monto inicial en efectivo, en dólares estadounidenses (por ejemplo, $50).
5. Confirma la apertura del turno.
6. Comprueba que el resumen muestre $50 de efectivo esperado y $0 en los otros medios si no hay ventas.

## Cierre y cuadre de caja

1. Consulta los importes esperados por método de pago.
2. Registra los montos contados de efectivo, tarjeta y pagos digitales en USD.
3. Revisa las diferencias. Si existe alguna en cualquier método de pago, registra una observación.
4. Confirma el cierre del turno.
5. Comprueba que el estado de caja sea cerrado.

En la sección **Último cierre** puedes consultar el cajero responsable, la diferencia total y las observaciones registradas.

## Validaciones

- Monto negativo.
- Ausencia de cajero.
- Cierre con conteo faltante.
- Diferencias compensadas entre métodos (requieren observación igualmente).
- Error de resumen (no permite cerrar).
- Error de estado (no permite abrir).

## Modos de funcionamiento

### Modo de demostración

En modo simulado, la persistencia depende de la configuración del navegador. En modo real, las ventas del POS se incluyen en el resumen del turno y se concilian por método de pago.

### Modo real

Requiere los servicios del backend, el contexto de sucursal y las autorizaciones correspondientes.
