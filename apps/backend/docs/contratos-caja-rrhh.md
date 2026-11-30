# Integración Caja y RRHH — SQL Server

## Base y alcance

Esta integración conecta Caja, RRHH y el cobro de POS a SQL Server mediante la API REST. Conserva los estilos existentes y limita el acceso a Caja y RRHH según los roles de la API.

## Instalación local

1. Preparar la base según [la guía de instalación SQL](../../../database/README.md). Para instalaciones nuevas, las correcciones de Caja/RRHH y permisos están incorporadas en los siete scripts originales; no existen scripts 08 ni 09 adicionales en la carpeta de instalación actual.
2. Si la base existente ya recibió las migraciones anteriores de permisos y Caja/RRHH, no repetir los scripts. Si aún no las recibió, recuperar las migraciones históricas desde el historial o el respaldo y revisar el esquema antes de aplicarlas, con copia de seguridad. No ejecutar los scripts de creación sobre una base existente. Si hay turnos abiertos duplicados, revisar los datos sin borrar registros.
3. `apps/backend/.env`: conservar credenciales locales y `DB_NAME` de la base actualizada; `apps/frontend/.env`: `VITE_USE_MOCK=false` y `VITE_API_URL=/api`. No subir credenciales al repositorio.
4. Desde `apps/backend`, `npm run dev`; desde `apps/frontend`, `npm run dev`. Si faltan dependencias, instalar primero con `npm ci` en backend y `npm install` en frontend. Iniciar sesión con un usuario autorizado ya registrado.

### Datos requeridos para caja

La caja física debe estar habilitada y pertenecer a la sucursal del usuario. El empleado asociado al usuario debe tener una asignación activa en esa sucursal. Diagnóstico de lectura:

```sql
USE OrigenesSV_Dev;
SELECT id_usuario,correo,rol,id_sucursal,id_empleado FROM seguridad.usuario;
SELECT id_caja,numero_caja,abierta,id_sucursal FROM caja.caja;
SELECT id_empleado,id_sucursal,activa,fecha_asignacion,fecha_fin FROM rrhh.asignacion_sucursal;
```

Si no existen cajas/asignaciones, registrar los datos reales de prueba con los IDs de la consulta. No crear otra cuenta si ya se puede iniciar sesión. La apertura en modo real usa al responsable autenticado; no permite suplantar otro empleado. Los administradores y gerentes pueden consultar los turnos de su sucursal; los cajeros solo sus propios turnos. Solo se opera en el turno propio desde la UI. Las rutas conservan las respuestas `{success:true,data:...}`.

## Contratos HTTP de caja

Prefijo `/api/cash-register`, token Bearer requerido en modo real.

| Método/ruta | Entrada | `data` |
|---|---|---|
| GET /available | — | Lista `{id,numero}` de cajas disponibles |
| GET /status | — | `{abierta,caja,ultimoCierre}` |
| POST /open | `{cajaId,cajeroId,montoInicial}` | Estado actualizado |
| GET /current o /summary | — | Turno con `efectivoEsperado`, `tarjetaEsperada`, `digitalEsperado` |
| GET /active | — | Lista de turnos abiertos |
| GET /history | — | Lista de turnos cerrados y conteos |
| GET /movements | — | Lista `{id,turnoId,cajeroId,cajeroNombre,fecha,tipo,monto,concepto}` |
| POST /movements | `{turnoId,tipo:'ingreso' o 'retiro',monto,concepto}` | Movimiento guardado |
| POST /close | `{turnoId,efectivoContado,tarjetaContada,digitalContado,observacion}` | Cierre guardado |
| GET / o /:id | — | Historial general o detalle |

Efectivo esperado = fondo inicial + pagos en efectivo + ingresos - retiros. No se inventan facturas para ingresos/retiros. El procedimiento de movimiento valida turno propio, saldo y monto positivo dentro de una transacción. El cierre vuelve a calcular con bloqueo; exige observación ante diferencias. Se conservan comprobantes e historial. Para comprobar: abrir con $50, ingresar $10, retirar $5, verificar $55 esperado sin ventas, cerrar con $55 / $0 / $0, recargar y consultar historial. Probar un retiro superior al saldo y comprobar que se rechaza.

El cobro POS usa `POST /api/sales` con `{clave,turnoId,productos:[{id,cantidad}],pago}`. El pedido, la factura, el consumo de inventario y el pago en caja se guardan en una transacción. Repetir el mismo cuerpo con la misma clave devuelve el comprobante del cobro confirmado. Los productos de reventa requieren un vínculo con el inventario de sucursal y se rechazan mientras no exista. Para bases con una cuenta limitada a `rol_aplicacion`, comprueba que tenga `EXECUTE` y `REFERENCES` sobre `ventas.tt_detalle_pedido`. El script de permisos incluye ambas concesiones para instalaciones nuevas.

## Contratos HTTP de RRHH

Prefijo `/api/payroll`, roles ADMIN y RRHH. Las rutas ya existían en el frontend. Se conserva su capa API.

| Método/ruta | Entrada | `data` |
|---|---|---|
| GET /employees | — | Lista de empleados de la sucursal |
| GET /employees/:id | — | Empleado |
| POST /employees | `{nombre,dui,correo,cargo,salarioMensual,fechaIngreso}` | Empleado creado y asignado a la sucursal |
| PUT /employees/:id | Campos editables o `{activo:false}` | Empleado actualizado |
| DELETE /employees/:id | — | Empleado con baja lógica |
| POST /periods | `{anio,mes,quincena}` | Planilla y lista de empleados |
| GET /periods | — | Historial de planillas quincenales generadas por esta integración |
| GET /periods/:id | — | Detalle de planilla con importes guardados |

El correo es obligatorio por el esquema SQL y ahora aparece en el formulario real. Los cargos del formulario se crean si faltan, con sus nombres existentes. No se crea automáticamente un usuario de login al registrar un empleado. Las bajas conservan historial, bloquean la propia baja y la de empleados con turno abierto. Se usa la sucursal del usuario para asignar el empleado nuevo.

Planillas: el nuevo procedimiento no altera el mensual original. Crea o reutiliza un período exacto de quincena y calcula bruto = salario mensual / 2. Fecha de pago por defecto = fin del período (solo calendario de prueba, no implica pago). Requiere configuraciones de deducción quincenal vigentes y completas de ISSS, AFP y RENTA en `nomina.configuracion_deduccion`; no inventa tasas ni crea configuraciones silenciosamente. Se mantiene la fórmula de porcentajes/tope del SQL original; **no equivale a la tabla progresiva de renta ni está validada para nómina real**. La UI identifica cálculo académico, incluso en la boleta. No admite ingresos/asignaciones parciales durante la quincena. Los totales e historial se guardan en SQL. Los registros mensuales previos no se muestran como quincenas. No implementa pago efectivo de planillas ni la validación de normativa laboral; el estado de pago queda fuera de la UI actual.

Para comprobar RRHH: registrar empleado de prueba con correo único, editar salario, consultar lista, dar de baja un empleado distinto al propio y verificar que persiste al recargar. Para planilla, configurar primero deducciones de prueba aprobadas por el equipo y usar una quincena válida con empleados elegibles; verificar importes y boleta. No usar datos personales reales en pruebas.

## Validación y limitaciones

- **Reventa:** el esquema no relaciona cada producto de reventa con una existencia de la sucursal. El cobro rechaza estos productos hasta contar con ese vínculo y con un descuento integrado en la transacción.
- **Selector de sucursal:** el frontend llama a `/branches` y `/auth/switch-branch`. El backend todavía no ofrece esas rutas y opera con la sucursal asignada a la sesión.

- `node --test apps/backend/tests/sql-adapters.test.js`: 9/9. Usa dobles de acceso SQL, no una instancia MSSQL.
- `node --test apps/frontend/tests/caja-rrhh-contratos.test.js apps/frontend/tests/caja.test.js apps/frontend/tests/rrhh.test.js`: 7/7. Verifica rutas, métodos y cuerpos mediante fetch simulado y pruebas existentes de mocks.
- Suite frontend completa: 108/109; falla `compras-mock.test.js` también en develop original. JSX analizado sin errores sintácticos. No se realizó build completo ni prueba de navegador, no hay instalación de dependencias/SQL Server disponible en el entorno de revisión.
- La instalación SQL unificada, las migraciones históricas y los flujos reales requieren pruebas contra SQL Server. El resto de los módulos no forma parte de esta entrega; los endpoints 501 de otros módulos no están resueltos aquí.
