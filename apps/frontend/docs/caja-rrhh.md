# Caja y RRHH

## Alcance funcional

Se mantienen las páginas, rutas y organización existentes. Caja consulta estado,
abre turno con cajero activo y fondo inicial, muestra cuadre por efectivo,
tarjeta y digital (Bitcoin/Chivo Wallet), exige observación si hay diferencias
y muestra el último cierre. Navbar y Caja consumen el mismo estado mediante
`useCajaEstado`. RRHH gestiona empleados, baja lógica, planilla quincenal,
boletas imprimibles e historial.

## Modo de demostración

Desde la raíz, ejecutar `npm install`, copiar `apps/frontend/.env.example` a
`apps/frontend/.env` y mantener `VITE_USE_MOCK=true`. Iniciar solo el frontend:
`npm run dev --workspace=origenes-sv-frontend`. Abrir `/caja` o `/rrhh`.
Los datos son ficticios, en memoria y se reinician al recargar la pestaña.
El historial se conserva al cambiar de pantalla, no entre sesiones.
No introducir datos reales de empleados. El resumen de caja parte del fondo
inicial y admite ingresos simulados por efectivo, tarjeta y pago digital.
El servicio de ingresos está disponible en modo de demostración; su consumo
desde POS está pendiente. No se procesan pagos reales.

`api/mode.js` centraliza la selección entre datos simulados y peticiones HTTP
en las API de Caja y RRHH. En modo real, los errores HTTP no activan los mocks.

## Simulación de planilla

Salario mensual / 2, ISSS 3% (tope ilustrativo de $500 por quincena), AFP 7.25%,
y renta sobre salario después de cotizaciones, usando los tramos quincenales del
Decreto Ejecutivo 10, de 30/04/2025:
https://www.transparenciafiscal.gob.sv/downloads/pdf/700-DGII-DC-2025-01.pdf

La simulación es para probar la interfaz. No contempla deducciones especiales,
recálculos de junio/diciembre, topes AFP, horas extra, vacaciones, bajas históricas,
prorrateos, ni cambios de ley. No acredita cumplimiento fiscal. Se marca la
planilla y boleta como simuladas. El backend debe entregar resultados definitivos.

## Pruebas

`npm test --workspace=origenes-sv-frontend` ejecuta pruebas Node sin dependencias
externas de lógica de mocks y selección de transporte. Casos: turno duplicado,
cajero incorrecto, conteo y observaciones, DUI duplicado, edición, baja lógica,
tramos de renta, historial y planilla duplicada. Revisar manuales para pruebas UI.

## Estado de integración

- El contrato de Caja y RRHH se describe en `docs/api.md`; las rutas y los formatos propuestos requieren validación antes de su implementación definitiva.
- Los controladores actuales de consulta de caja y empleados responden HTTP 501. La integración real requiere endpoints implementados, persistencia, contexto de sucursal y permisos.
- Está pendiente conectar POS con el turno de Caja y actualizar los ingresos al registrar una venta. En modo real, esta operación corresponde al backend.
- Los cálculos definitivos de nómina requieren validación contable y pruebas del flujo completo con `VITE_USE_MOCK=false`.
