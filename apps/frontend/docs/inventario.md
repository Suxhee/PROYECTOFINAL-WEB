# Inventario y Recetas

## 1. Descripción

El módulo de Inventario y Recetas forma parte del sistema ERP/POS
del Restaurante Orígenes SV.

Su objetivo es facilitar la administración de insumos, productos,
recetas y existencias, así como proporcionar alertas de stock y
mecanismos de actualización relacionados con compras y ventas.

## 2. Funcionalidades

### Gestión de insumos

- Registro, consulta, edición y eliminación de insumos.
- Administración de unidades de medida.
- Control de cantidades disponibles.
- Configuración de existencias mínimas.
- Asociación de insumos con sucursales.
- Búsqueda y validación de datos.

### Gestión de productos

- Registro, consulta, edición y eliminación de productos.
- Clasificación por categoría y tipo.
- Administración de precios.
- Activación y desactivación de productos.
- Búsqueda y filtrado del catálogo.
- Control directo de existencias de empacados en modo mock.

Los productos elaborados controlan sus existencias mediante
los ingredientes asociados a sus recetas.

Al editar un empacado en modo mock, el formulario omite el stock
si no fue modificado. En modo real, las existencias de empacados
son administradas por el backend y no se editan en este formulario.

### Gestión de recetas

- Asociación de ingredientes con productos elaborados.
- Configuración de cantidades y unidades de medida.
- Edición y eliminación de ingredientes.
- Prevención de ingredientes duplicados.
- Validación de productos e insumos asociados.

### Alertas de stock

- Identificación de insumos agotados.
- Identificación de insumos con existencias bajas.
- Comparación de existencias con cantidades mínimas.
- Actualización mediante eventos de inventario.

## 3. Arquitectura del módulo

El módulo utiliza React, Reactstrap y Bootstrap.

La implementación separa los componentes visuales, hooks,
servicios y almacenamiento simulado.

### Estructura de archivos

    src/
    ├── api/
    │   └── inventario.js
    ├── hooks/
    │   ├── useInsumos.js
    │   └── useAlertasStock.js
    ├── mocks/
    │   ├── insumos.js
    │   ├── recetas.js
    │   └── inventarioStore.js
    └── pages/
        └── inventario/
            ├── Inventario.jsx
            ├── Insumos.jsx
            ├── InsumoForm.jsx
            ├── Productos.jsx
            ├── ProductoForm.jsx
            ├── RecetaEditor.jsx
            └── AlertasStock.jsx

### Responsabilidades

| Archivo | Responsabilidad |
|---|---|
| Inventario.jsx | Navegación entre las secciones del módulo. |
| Insumos.jsx | Administración y visualización de insumos. |
| InsumoForm.jsx | Formulario y validación de insumos. |
| Productos.jsx | Administración y filtrado de productos. |
| ProductoForm.jsx | Formulario y validación de productos. |
| RecetaEditor.jsx | Administración de recetas e ingredientes. |
| AlertasStock.jsx | Visualización de alertas de existencias. |
| useInsumos.js | Consulta y administración del estado de insumos. |
| useAlertasStock.js | Consulta y cálculo de alertas. |
| inventario.js | Servicios y comunicación con las fuentes de datos. |
| insumos.js | Datos iniciales de insumos simulados. |
| recetas.js | Datos iniciales de recetas simuladas. |
| inventarioStore.js | Persistencia y movimientos simulados. |

Las pruebas permanentes se encuentran en `tests/inventario.test.js`
y `tests/inventario-api.test.js`, dentro de `apps/frontend`.

El catálogo inicial de productos se obtiene del archivo compartido
src/mocks/productos.js.

## 4. Flujo de datos

Los componentes no realizan peticiones HTTP directamente.

El flujo de comunicación es:

    Componentes React
           |
    Hooks y servicios
           |
    api/inventario.js
           |
    Selector compartido de API
           |
    API real o almacenamiento mock

Se utiliza el cliente HTTP compartido api/client.js y el selector
centralizado api/mode.js.

## 5. Configuración del entorno

El módulo utiliza las variables de entorno compartidas del frontend.

### Modo demostración

    VITE_USE_MOCK=true
    VITE_API_URL=/api

Permite utilizar las funcionalidades simuladas sin depender
de la disponibilidad del backend.

Los datos del inventario se almacenan en localStorage.

### Modo real

    VITE_USE_MOCK=false
    VITE_API_URL=/api

Las operaciones disponibles utilizan el cliente HTTP compartido.

Las doce operaciones CRUD tienen peticiones HTTP declaradas.
Si una ruta todavía no existe o el servidor devuelve un error,
la operación falla y la interfaz informa del problema.

No se realiza una sustitución automática de la API real por
datos simulados cuando ocurre un error.

## 6. Servicios de inventario

### Insumos

| Función | Descripción |
|---|---|
| listarInsumos | Consulta los insumos disponibles. |
| crearInsumo | Registra un insumo. |
| actualizarInsumo | Modifica un insumo existente. |
| eliminarInsumo | Elimina un insumo. |

### Productos

| Función | Descripción |
|---|---|
| listarProductos | Consulta el catálogo de productos. |
| crearProducto | Registra un producto. |
| actualizarProducto | Modifica un producto existente. |
| eliminarProducto | Elimina un producto. |

### Recetas

| Función | Descripción |
|---|---|
| listarRecetas | Consulta las recetas registradas. |
| crearReceta | Registra un ingrediente de una receta. |
| actualizarReceta | Modifica un ingrediente existente. |
| eliminarReceta | Elimina un ingrediente de una receta. |

### Movimientos

| Función | Descripción |
|---|---|
| actualizarInventarioPorCompra | Procesa entradas de existencias en modo mock. |
| actualizarInventarioPorVenta | Procesa salidas de existencias en modo mock. |
| notificarCambioInventario | Emite un evento de actualización. |

## 7. Estructuras de datos

Las siguientes estructuras corresponden al formato utilizado
internamente por el frontend.

### Insumo

| Campo | Descripción |
|---|---|
| id | Identificador del insumo. |
| name | Nombre del insumo. |
| quantity | Cantidad disponible. |
| minimumQuantity | Cantidad mínima permitida para alertas. |
| unit | Unidad de medida. |
| branchId | Identificador de sucursal. |

### Producto

| Campo | Descripción |
|---|---|
| id | Identificador del producto. |
| nombre | Nombre del producto. |
| precio | Precio de venta. |
| categoria | Categoría del producto. |
| tipo | Elaborado o empacado. |
| activo | Estado del producto. |
| stock | Existencias directas de empacados en modo mock. |

### Ingrediente de receta

| Campo | Descripción |
|---|---|
| id | Identificador del registro. |
| productoId | Producto asociado. |
| insumoId | Insumo asociado. |
| cantidad | Cantidad utilizada por unidad de producto. |
| unidad | Unidad de medida del ingrediente. |

Estas estructuras internas no representan necesariamente
los contratos HTTP definitivos del backend.

## 8. Movimientos de existencias

### Entradas por compras

En modo mock, las existencias se incrementan mediante:

    Entrada = cantidadPaquete * unidadesPaquete

    Existencias finales = existencias actuales + entrada

Las unidades recibidas deben corresponder a la unidad de
medida del insumo.

### Salidas por ventas

Para productos elaborados:

    Salida = cantidad vendida * cantidad del ingrediente

Para productos empacados:

    Existencias finales = existencias actuales - cantidad vendida

El almacenamiento simulado valida las existencias antes de
persistir los cambios.

Si una operación falla por existencias insuficientes, los
cambios de esa operación no se guardan.

### Prevención de movimientos duplicados

Los movimientos simulados se identifican mediante:

- Tipo de movimiento.
- Identificador de compra o venta.
- Identificador de sucursal.

La prevención de duplicados requiere que la operación
proporcione su identificador correspondiente.

### Responsabilidad del backend

En modo real, el backend es responsable de modificar las
existencias y garantizar la integridad de las transacciones.

El frontend debe consultar nuevamente los datos después de
una operación exitosa, sin duplicar los movimientos.

## 9. Alertas de stock

Las alertas se clasifican de la siguiente manera:

| Estado | Condición |
|---|---|
| Agotado | Cantidad disponible igual a cero. |
| Stock bajo | Cantidad mayor a cero y menor o igual al mínimo. |
| Disponible | Cantidad superior al mínimo. |

El hook useAlertasStock permite reutilizar la información
de alertas en otros componentes del sistema.

Las alertas de stock mínimo se aplican actualmente a insumos.

## 10. Actualización de la interfaz

El módulo utiliza el evento:

    origenes:insumos-actualizados

Los servicios emiten este evento después de operaciones
exitosas para solicitar una nueva consulta de los datos.

Los componentes también escuchan eventos de almacenamiento
y recuperación del foco de la ventana.

Para sincronizar compras y ventas, los servicios de dichos
módulos deben invocar las funciones correspondientes o
notificar los cambios después de una operación exitosa.

## 11. Validaciones

El módulo incorpora las siguientes validaciones:

- Campos obligatorios.
- Cantidades y precios numéricos válidos.
- Existencias no negativas.
- Cantidades enteras para unidades de productos vendidos.
- Existencias suficientes para ventas simuladas.
- Productos activos para ventas simuladas.
- Ingredientes existentes.
- Prevención de ingredientes duplicados.
- Protección de registros asociados a recetas.
- Validación de sucursales en movimientos simulados.

## 12. Integración con el backend

Las rutas relativas se centralizan en `api/inventario.js` y se
combinan con la URL base configurada (`/api` por defecto).

| Método | Ruta relativa | Operación | Estado del contrato |
|---|---|---|---|
| GET | /inventory | Consultar insumos. | Ruta conocida; implementación pendiente de verificar. |
| POST | /inventory | Registrar insumo. | Previsto. |
| PUT | /inventory/:id | Actualizar insumo. | Previsto. |
| DELETE | /inventory/:id | Eliminar insumo. | Previsto. |
| GET | /products | Consultar productos. | Propuesto. |
| POST | /products | Registrar producto. | Propuesto. |
| PUT | /products/:id | Actualizar producto. | Propuesto. |
| DELETE | /products/:id | Eliminar producto. | Propuesto. |
| GET | /recipes | Consultar recetas. | Ruta conocida; implementación pendiente de verificar. |
| POST | /recipes | Registrar ingrediente. | Propuesto. |
| PUT | /recipes/:id | Actualizar ingrediente. | Propuesto. |
| DELETE | /recipes/:id | Eliminar ingrediente. | Propuesto. |

En la revisión de `origin/develop` (d0155f2), Express registra
`/api/inventory` y `/api/recipes`, pero no `/api/products`.
Declarar las peticiones no implica que el servidor pueda atenderlas.

### Adaptación de datos

| Entidad | Campo interno | Campo HTTP esperado |
|---|---|---|
| Insumo | name | name (también acepta ingredientName al consultar) |
| Producto | nombre | name |
| Producto | precio | price |
| Producto | activo | active |
| Producto | categoria | category |
| Producto | tipo | type |
| Producto | stock | stock (opcional) |
| Receta | productoId | productId |
| Receta | insumoId | inventoryId |
| Receta | cantidad | quantity |
| Receta | unidad | unit |

Los insumos se envían con su estructura interna. Las funciones
`prepararProducto` y `prepararReceta` transforman los datos enviados.
Las consultas aceptan arreglos directos o arreglos bajo `data`
y normalizan los campos y cantidades correspondientes.

Los campos name, price y active coinciden con el modelo original
de productos. category, type, stock e inventoryId son propuestas
que requieren confirmación; el modelo original de recetas utilizaba
inputName. Los valores de tipo y el formato de las respuestas
también deben verificarse con el backend definitivo.

Si los contratos cambian, la adaptación deberá realizarse
principalmente en el servicio, sin reescribir la interfaz.

## 13. Pruebas automatizadas

En la fase 7 se ejecutaron doce pruebas automatizadas sobre el
almacenamiento simulado y la emisión de notificaciones.

| Prueba | Resultado |
|---|---|
| Entrada de compra | Exitosa |
| Compra duplicada | Exitosa |
| Descuento de empacados | Exitosa |
| Venta duplicada | Exitosa |
| Venta mixta | Exitosa |
| Venta fallida sin cambios persistidos | Exitosa |
| Stock insuficiente | Exitosa |
| Cantidades enteras | Exitosa |
| Productos activos | Exitosa |
| Condición de alerta de stock mínimo | Exitosa |
| Validación de sucursal | Exitosa |
| Emisión de notificaciones | Exitosa |

También se verificó la compilación del frontend mediante:

    npm run build

Resultado: compilación exitosa con 281 módulos procesados.

### Pruebas permanentes de la fase 9

| Archivo | Cantidad | Alcance |
|---|---:|---|
| tests/inventario.test.js | 27 | CRUD simulado, recetas, movimientos, condiciones de alertas y notificaciones. |
| tests/inventario-api.test.js | 16 | Métodos HTTP, rutas, adaptación de datos, errores y ausencia de peticiones duplicadas de movimientos. |
| Total | 43 | Pendientes de ejecución al preparar esta actualización. |

Desde la raíz del repositorio, ejecutar:

```bash
node --test apps/frontend/tests/inventario.test.js apps/frontend/tests/inventario-api.test.js
npm run build
```

Las pruebas utilizan Node.js sin dependencias adicionales.
El almacenamiento y las respuestas HTTP se simulan mediante
localStorage y fetch de prueba, respectivamente.

Las pruebas de alertas comprueban condiciones numéricas, no el hook
de React. Las pruebas HTTP verifican los contratos previstos, no
la comunicación con un servidor real. No incluyen pruebas visuales
de formularios ni integración completa con compras y POS.

La compilación mencionada anteriormente corresponde a la fase 7;
la compilación final de la fase 9 está pendiente.

## 14. Consideraciones y limitaciones

- La persistencia mock es local al navegador.
- Los datos simulados pueden reiniciarse al cambiar la
  versión del almacenamiento o el catálogo inicial.
- Las existencias de empacados en modo mock son globales
  y no están separadas por sucursal.
- Las operaciones simuladas no garantizan concurrencia
  entre diferentes usuarios o pestañas.
- La prevención de duplicados requiere identificadores.
- La sincronización con compras y POS requiere que sus
  servicios utilicen los mecanismos de actualización.
- La integración real depende de la disponibilidad y
  compatibilidad de los endpoints del backend.
- Omitir el stock no modificado al editar empacados reduce el riesgo
  de sobrescritura, pero no garantiza el control de concurrencia.
- Las rutas y campos propuestos pueden requerir ajustes posteriores.

## 15. Alcance del módulo

El módulo mantiene separadas las responsabilidades de
inventario, compras, ventas y los componentes compartidos.

La implementación de las transacciones reales, el control
de concurrencia y la persistencia definitiva corresponden
al backend.

## 16. Resultados de la validación final

Fecha de validación: 28 de noviembre de 2026.

### Pruebas automatizadas

| Grupo de pruebas | Total | Aprobadas | Fallidas |
|---|---:|---:|---:|
| Inventario y lógica simulada | 27 | 27 | 0 |
| Servicios HTTP simulados | 16 | 16 | 0 |
| Total | 43 | 43 | 0 |

Tiempo de ejecución: 418.7096 ms.

Resultado: todas las pruebas automatizadas fueron exitosas.

### Compilación de producción

- Herramienta: Vite 6.4.6.
- Módulos procesados: 281.
- Tiempo de compilación: 4.94 segundos.
- Resultado: compilación exitosa.

### Alcance de la validación

Se verificó la lógica simulada del inventario, los movimientos
de existencias, las condiciones de alertas, las notificaciones,
la generación de peticiones HTTP y la transformación de datos.

Las pruebas HTTP utilizan respuestas simuladas. La integración
con el backend real y las pruebas visuales de los componentes
no forman parte de esta validación.

Los contratos HTTP definitivos deben verificarse cuando los
módulos del sistema se encuentren integrados.
