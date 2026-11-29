# Demostración de Compras

El escenario simula el abastecimiento de café de Restaurante Orígenes SV. Un proveedor ficticio vende dos lotes con distintos precios. El recorrido muestra el efecto de cada compra en inventario, el historial y las cuentas por pagar.

## Preparación

Usa Node.js 24.20.0, npm y Chrome. Desde la raíz del repositorio, instala las dependencias con `npm ci` si aún no están disponibles. En PowerShell, inicia solo el frontend:

```powershell
$env:VITE_USE_MOCK = 'true'
npm.cmd run dev --workspace=origenes-sv-frontend
```

En Bash, usa `VITE_USE_MOCK=true npm run dev --workspace=origenes-sv-frontend`. Abre en un perfil nuevo de Chrome la URL que imprime Vite, normalmente `http://127.0.0.1:5173/compras`. Usa el mismo perfil y origen durante el recorrido y al recargar. Inicia cada ensayo independiente en otro perfil temporal para partir del catálogo inicial, sin borrar datos de un perfil personal. El escenario funciona con el frontend y los datos simulados, sin iniciar Express ni SQL Server.

## Datos del escenario

Registra el proveedor con estos valores. Déjalo activo.

| Campo | Valor |
| --- | --- |
| Compañía | Tostaduría Nube Demo |
| Nombre del contacto | Contacto Demo |
| Correo | compras@example.com |
| Teléfono | Vacío |
| Dirección | Sucursal de demostración |

Después de guardarlo, edita solo la compañía a **Tostaduría Nube Demo SV**. Usa ese proveedor y el insumo **Cafe (g)** en ambas compras. Selecciona **Factura** como tipo de documento, **Costo** como categoría y conserva la fecha de compra que muestra el formulario. Para el crédito, elige como fecha límite tres días después de la fecha de compra. Por ejemplo, si la compra es el 29 de noviembre, selecciona el 2 de diciembre. El vencimiento debe quedar dentro de los próximos siete días respecto al día de la demostración.

| Dato | Contado | Crédito |
| --- | --- | --- |
| Número de factura | ORI-B22-001 | ORI-B22-002 |
| Paquetes | 2 | 3 |
| Unidades por paquete | 10 | 10 |
| Costo por paquete | $4.00 | $5.00 |
| Entrada de inventario | 20 g | 30 g |
| Subtotal | $8.00 | $15.00 |
| IVA del 13 % | $1.04 | $1.95 |
| Total | $9.04 | $16.95 |
| Estado y saldo de la nueva factura | Pagada, $0.00 pendientes | Pendiente de pago, $16.95 pendientes |
| Existencias de Cafe después del registro | 200 g | 230 g |

La existencia inicial es **180 g**. La cantidad agregada es paquetes × unidades por paquete, el subtotal es paquetes × costo por paquete y el IVA añade el 13 % al subtotal. El umbral preventivo configurado para Cafe es 150 g, tres veces su existencia mínima de 50 g. Por eso aparece la advertencia de exceso al preparar la primera compra. El precio por gramo pasa de $0.40 a $0.50 en la segunda compra, un **25 %**. Para que aparezca esa advertencia, registra primero la compra de contado con el mismo proveedor e insumo.

## Recorridos

Los tiempos son objetivos de exposición. Se verificaron los tres recorridos en Chrome con perfiles temporales independientes. La duración de la exposición no se cronometró.

### Rápido · 3 minutos

Antes de presentar, registra y edita el proveedor y guarda la factura de contado según la tabla. En vivo, abre Historial y muestra la factura pagada. Prepara el crédito, muestra la alerta de precio y registra la factura. Abre Cuentas por pagar y localiza la deuda de $16.95 y su vencimiento.

### Estándar · 5 minutos

Con el proveedor ya registrado y editado, registra ambas compras en el orden de la tabla. Muestra el subtotal, IVA, total y alerta de inventario antes del primer guardado. En la segunda compra, explica la diferencia de precio por gramo. Filtra el historial por **Tostaduría Nube Demo SV** y **Pendiente de pago**, comprueba que solo se muestra ORI-B22-002 y recarga para volver a comprobar historial e inventario. Vuelve a aplicar los filtros tras recargar.

### Completo · 10 minutos

1. Registra el proveedor y cambia su nombre según la tabla. En Inventario, localiza Cafe y comprueba los 180 g iniciales.
2. Registra la factura al contado. Muestra el exceso preventivo, los importes y la confirmación. En Inventario, verifica los 200 g.
3. Registra la factura al crédito. Muestra el 25 % de aumento, la fecha límite y los $16.95 pendientes. En Inventario, verifica los 230 g.
4. Abre Historial y muestra las dos facturas. Aplica los filtros del recorrido estándar. En Cuentas por pagar, localiza ORI-B22-002 y muestra el próximo vencimiento. El total de deuda del perfil inicial más el escenario es $129.95.
5. Vuelve a Nueva compra y pulsa Registrar compra con el formulario vacío para mostrar la validación. Intenta registrar otra vez ORI-B22-001 con el mismo proveedor y verifica el rechazo.
6. Selecciona Historial, cancela con **Seguir editando** y comprueba que el número continúa en el formulario. Repite el cambio y confirma con **Descartar cambios**.
7. Recarga. Reabre Historial e Inventario y verifica que se conservaron las dos facturas y los 230 g.

## Problemas durante la presentación

| Síntoma | Acción |
| --- | --- |
| Se muestran errores de conexión o faltan datos iniciales. | Comprueba que Vite inició con `VITE_USE_MOCK=true`. Si cambias la variable, reinicia Vite y abre la URL que imprime. |
| El correo o la factura aparecen duplicados antes de tiempo. | Usa otro perfil temporal para reiniciar el ensayo desde los datos iniciales. Para la prueba de duplicados, conserva el mismo proveedor y la misma factura. |
| La alerta de precio no aparece. | Comprueba que guardaste primero la compra al contado, que ambas usan el mismo proveedor e insumo y que la segunda fecha iguala o supera la primera. |
| La factura no aparece en Próximos vencimientos. | Usa crédito sin pagar y una fecha límite entre hoy y siete días desde hoy. Localiza la fila por ORI-B22-002. La vista incluye otras facturas iniciales. |
| El formulario muestra errores al guardar. | Revisa los campos indicados. El formulario conserva los datos para corregirlos. Comprueba también que el navegador permita el almacenamiento local. |
| Falta la fuente visual por un problema de red. | El módulo usa fuentes de reserva. Los controles y los datos siguen disponibles. |

## Modo simulado y modo real

En demostración, `localStorage` conserva proveedores por un lado y las compras, movimientos y existencias en un estado conjunto por el otro. Los datos permanecen al recargar el mismo origen y perfil. Los cambios sin guardar del formulario se protegen entre pestañas internas y permanecen en memoria.

En modo real el frontend usa solicitudes HTTP y espera que el servidor valide y registre las operaciones. Siguen pendientes la verificación de autenticación, permisos, sucursal, contrato y transacción de compras con SQL Server. También está pendiente coordinar con Inventario la recuperación de datos dañados y la concurrencia entre pestañas en el almacenamiento simulado. [Integración con backend](integracion-backend-compras.md) · [Pruebas de Compras](pruebas-compras.md)

## Declaración de uso de inteligencia artificial

Se utilizó OpenAI Codex para apoyar la revisión y redacción de la documentación y automatizar la interacción con Chrome para recopilar evidencias. Las capturas corresponden a la aplicación en ejecución con datos ficticios. Las acciones y los resultados documentados se verificaron mediante los recorridos de navegador y la suite automatizada.
