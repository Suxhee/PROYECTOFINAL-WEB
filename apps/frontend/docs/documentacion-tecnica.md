# Documentación técnica de Orígenes SV

Orígenes SV integra Compras, Inventario y Recetas, POS, Caja y Recursos Humanos en un ERP/POS para restaurantes. La aplicación web y la API comparten el contexto de sucursal de cada sesión. Los cambios en las existencias de una sucursal se reflejan en la disponibilidad de sus productos.

## Organización de la documentación

| Documento | Contenido |
|---|---|
| [Instalación del proyecto](../../../README.md) | Requisitos, instalación y arranque desde el monorepo. |
| [Arquitectura frontend](arquitectura.md) y [componentes](componentes.md) | React, Vite, Reactstrap, navegación, estado, servicios y componentes reutilizables. |
| [Backend](../../backend/README.md) | Express, servicios, modelos de Sequelize, SQL Server, seguridad, migraciones y contratos por módulo. |
| [Contrato HTTP](api.md) | Autenticación, base `/api`, formatos, paginación y rutas vigentes. |
| [Permisos de SQL Server](../../backend/docs/permisos-sequelize.md) | Permisos de mínimo privilegio y rol adicional de la instancia local. |
| [Compras](integracion-backend-compras.md), [Inventario](inventario.md) y [POS](pos.md) | Contratos, datos y reglas específicas. |
| [Caja y RRHH](../../backend/docs/contratos-caja-rrhh.md) | Referencias para turnos, conciliación, empleados y planillas. |
| [Configuración frontend](instalacion-despliegue.md) | Modos real y simulado, variables, proxy y compilación. |

## Acceso a los módulos

| Rol | Navegación del frontend | Sucursales |
|---|---|---|
| ADMIN | POS, Inventario, Compras, Caja y RRHH | Consulta sucursales activas y cambia el contexto. La asignación laboral se conserva. |
| GERENTE | POS, Inventario, Compras y Caja | Consulta su sucursal asignada. |
| CAJERO | POS, Inventario y Caja | Consulta su sucursal asignada y opera su turno. |
| BODEGA | Inventario | Consulta su sucursal asignada y puede ajustar existencias según la autorización. |
| COMPRAS | Compras e Inventario | Consulta su sucursal asignada. Tiene acceso de lectura en Inventario. |
| RRHH | RRHH | Puede listar sucursales activas y gestionar recolocaciones. La sesión conserva su sucursal asignada. |

La API aplica sus propios permisos por ruta. Por ejemplo, el API de Inventario admite consultas de RRHH y los listados de Productos y Recetas admiten cuentas autenticadas con el cambio obligatorio de contraseña completado. Al ocultar un módulo, el frontend también protege la navegación directa mediante `ProtectedRoute.jsx`.

## Limitaciones vigentes

- **Conversión de compras.** El historial y la alerta calculan la cantidad como paquetes por unidades por paquete. El registro real multiplica además por `catalogo.insumo.cant_unidad`. Mientras ambas capas usen cantidades diferentes, los insumos cuyo factor no sea 1 pueden mostrar un incremento distinto del que se guarda.
- **Categorías del POS.** El catálogo y el buscador muestran los productos, pero los botones de categoría son fijos. Faltan Pupusas, Platos típicos y Bebidas calientes. Bebidas frías compara el texto literalmente y puede omitir productos de la categoría `Bebidas frias`.
- **Fechas de planillas.** El historial interpreta una fecha de calendario como un objeto `Date` y luego la formatea en la zona horaria del navegador. Puede mostrar el día anterior a la fecha de SQL Server y de la API. La boleta usa el mismo patrón de formato.
- **Caja multisucursal.** Consultar otra sucursal no modifica la asignación del empleado. SQL Server exige asignación activa en la sucursal de la caja y el rechazo puede aparecer como un error HTTP 500 genérico.
- **Pagos y comprobantes.** Los pagos electrónicos registran el método y la referencia. El sistema no procesa transferencias externas ni cobra a una plataforma de tarjetas. Los comprobantes de demostración carecen de validez fiscal.
- **Nómina.** Los importes siguen reglas académicas. Su uso productivo requiere validación legal y contable. El registro de estado de pago no realiza desembolsos externos.
- **Modo simulado.** La persistencia del navegador no sustituye SQL Server. La recuperación del historial compartido conserva los datos originales; la sincronización de escrituras concurrentes entre pestañas sigue pendiente.
