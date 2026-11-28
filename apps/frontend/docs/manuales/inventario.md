# Manual Inicial: Inventario y Recetas

**Sistema:** ERP/POS Restaurante Orígenes SV

## 1. Introducción

El módulo de Inventario y Recetas permite administrar los
insumos y productos del restaurante, controlar las existencias,
configurar recetas e identificar productos e ingredientes
que requieren atención.

Su finalidad es facilitar el control de los recursos utilizados
en la preparación y comercialización de los productos.

## 2. Acceso al módulo

1. Ingresa al sistema ERP/POS Restaurante Orígenes SV.
2. Selecciona la opción Inventario en el menú de navegación.
3. Selecciona la sección que deseas utilizar.

El módulo cuenta con cuatro secciones:

- Insumos.
- Productos.
- Recetas.
- Alertas de stock.

## 3. Gestión de insumos

Esta sección permite administrar los ingredientes y materiales
utilizados en las operaciones del restaurante.

### 3.1. Registrar un insumo

1. Ingresa a la sección Insumos.
2. Selecciona la opción para agregar un nuevo insumo.
3. Completa los campos solicitados:

   - Nombre del insumo.
   - Unidad de medida.
   - Cantidad disponible.
   - Cantidad mínima.
   - Sucursal correspondiente.

4. Presiona Guardar.
5. Verifica que el insumo aparezca en el listado.

Ejemplo:

| Campo | Valor |
|---|---|
| Nombre | Café |
| Unidad de medida | g |
| Cantidad disponible | 500 |
| Cantidad mínima | 100 |
| Sucursal | 1 |

La cantidad mínima permite identificar cuándo es necesario
reabastecer un insumo.

### 3.2. Buscar un insumo

1. Localiza el campo de búsqueda.
2. Escribe el nombre del insumo.
3. Consulta los resultados correspondientes.

### 3.3. Editar un insumo

1. Localiza el insumo que deseas modificar.
2. Presiona Editar.
3. Actualiza los datos necesarios.
4. Presiona Guardar.

### 3.4. Eliminar un insumo

1. Localiza el insumo en el listado.
2. Presiona Eliminar.
3. Confirma la operación.

En modo demostración, no se permite eliminar insumos
que estén asociados a una receta.

## 4. Gestión de productos

Esta sección permite administrar los productos disponibles
para la venta en el restaurante.

### 4.1. Tipos de productos

| Tipo | Descripción | Ejemplo |
|---|---|---|
| Elaborado | Producto preparado mediante ingredientes. | Cappuccino |
| Empacado | Producto comercializado directamente por unidad. | Agua embotellada |

Los productos elaborados controlan sus existencias mediante
los ingredientes de sus recetas.

En modo demostración, los productos empacados cuentan con
existencias propias expresadas en unidades.

### 4.2. Registrar un producto

1. Ingresa a la sección Productos.
2. Presiona Nuevo producto.
3. Escribe el nombre del producto.
4. Ingresa el precio de venta en dólares.
5. Selecciona la categoría.
6. Selecciona el tipo de producto.
7. Si es empacado y el sistema está en modo demostración,
   ingresa las existencias disponibles.
8. Indica si el producto está activo.
9. Presiona Guardar.

Ejemplo de producto elaborado:

| Campo | Valor |
|---|---|
| Nombre | Cappuccino |
| Precio | $3.00 |
| Categoría | Cafés |
| Tipo | Elaborado |
| Estado | Activo |

Ejemplo de producto empacado:

| Campo | Valor |
|---|---|
| Nombre | Agua embotellada |
| Precio | $1.00 |
| Categoría | Empacados |
| Tipo | Empacado |
| Existencias | 10 unidades |
| Estado | Activo |

### 4.3. Buscar y filtrar productos

El catálogo permite realizar búsquedas por nombre y aplicar
los siguientes filtros:

- Categoría.
- Tipo de producto.
- Estado activo o inactivo.

Los filtros pueden combinarse para localizar productos
específicos.

### 4.4. Editar un producto

1. Localiza el producto en el catálogo.
2. Presiona Editar.
3. Modifica los datos necesarios.
4. Presiona Guardar.

En modo demostración, modifica las existencias de un empacado
solo cuando sea necesario. Si no cambias ese campo, el formulario
no envía nuevamente su cantidad.

En modo real, las existencias de empacados son administradas por
el servidor y no se editan desde este formulario.

### 4.5. Activar o desactivar un producto

1. Presiona Editar en el producto correspondiente.
2. Modifica la opción Producto activo.
3. Guarda los cambios.

Un producto inactivo no puede utilizarse en las ventas
procesadas por el inventario simulado.

### 4.6. Eliminar un producto

1. Localiza el producto.
2. Presiona Eliminar.
3. Confirma la operación.

En modo demostración, los productos asociados a recetas
no pueden eliminarse hasta retirar sus ingredientes.

### 4.7. Consultar existencias

La columna Existencias muestra la información correspondiente
al tipo de producto.

| Indicador | Significado |
|---|---|
| Por receta | Las existencias dependen de los ingredientes. |
| Cantidad de unidades | Existencias disponibles del empacado. |
| Agotado | No hay unidades disponibles. |
| Sin clasificar | El producto no tiene un tipo definido. |
| No disponible | No se dispone del dato de existencias. |
| Stock inválido | Las existencias contienen un valor incorrecto. |

## 5. Gestión de recetas

Las recetas permiten definir los ingredientes necesarios
para preparar una unidad de un producto elaborado.

### 5.1. Registrar ingredientes de una receta

Antes de registrar una receta, verifica que el producto
elaborado y sus insumos estén registrados.

1. Ingresa a la sección Recetas.
2. Selecciona el producto elaborado.
3. Selecciona el insumo correspondiente.
4. Ingresa la cantidad utilizada por unidad de producto.
5. Verifica la unidad de medida.
6. Guarda el ingrediente.
7. Repite el procedimiento con los demás ingredientes.

Ejemplo de receta para un Cappuccino:

| Ingrediente | Cantidad | Unidad |
|---|---:|---|
| Café | 18 | g |
| Leche | 150 | ml |
| Vaso | 1 | unidad |
| Tapadera | 1 | unidad |
| Etiqueta | 1 | unidad |

Las cantidades anteriores son ilustrativas y pueden ajustarse
según las necesidades del restaurante.

### 5.2. Consultar una receta

1. Ingresa a la sección Recetas.
2. Selecciona el producto mediante el filtro disponible.
3. Consulta los ingredientes y cantidades registrados.

### 5.3. Editar un ingrediente

1. Localiza el ingrediente dentro del listado de recetas.
2. Presiona Editar.
3. Modifica los datos necesarios.
4. Guarda los cambios.

### 5.4. Eliminar un ingrediente

1. Localiza el ingrediente que deseas retirar.
2. Presiona Eliminar.
3. Confirma la operación.

No se permite registrar dos veces el mismo insumo
dentro de la receta de un producto.

## 6. Alertas de stock

Esta sección permite identificar los insumos que necesitan
reabastecimiento.

### 6.1. Consultar alertas

1. Ingresa a la sección Alertas de stock.
2. Consulta los insumos identificados.
3. Revisa sus cantidades disponibles y mínimas.
4. Identifica los insumos que necesitan reabastecimiento.

### 6.2. Interpretación de alertas

| Estado | Significado |
|---|---|
| Agotado | El insumo tiene cero existencias. |
| Stock bajo | Las existencias son iguales o inferiores al mínimo, pero mayores que cero. |
| Disponible | Las existencias superan la cantidad mínima. |

Ejemplo:

| Insumo | Disponible | Mínimo | Estado |
|---|---:|---:|---|
| Café | 180 g | 50 g | Disponible |
| Leche | 250 ml | 300 ml | Stock bajo |
| Pollo | 0 g | 2000 g | Agotado |

Los insumos disponibles no generan alertas de stock mínimo.

## 7. Actualización de existencias

### 7.1. Entradas por compras

El registro de una compra debe incrementar las existencias
de los insumos adquiridos.

Ejemplo:

- Existencias actuales de café: 180 g.
- Cantidad adquirida: 50 g.
- Existencias finales: 230 g.

### 7.2. Salidas por ventas

Las ventas de productos elaborados deben descontar las
cantidades de ingredientes definidas en sus recetas.

Ejemplo:

Si un Cappuccino utiliza 18 g de café, la venta de dos
unidades requiere descontar 36 g de café.

En los productos empacados, el descuento se realiza
directamente sobre las unidades disponibles.

Ejemplo:

- Existencias actuales de agua embotellada: 10 unidades.
- Cantidad vendida: 3 unidades.
- Existencias finales: 7 unidades.

### 7.3. Existencias insuficientes

El inventario simulado rechaza los movimientos de venta
cuando no existen cantidades suficientes.

En ese caso, las existencias de la operación rechazada
no se modifican.

La actualización desde los módulos de compras y ventas
requiere que dichos módulos estén integrados con inventario.

## 8. Mensajes y validaciones

El sistema muestra mensajes para informar al usuario
sobre el resultado de las operaciones.

| Situación | Acción recomendada |
|---|---|
| Campo obligatorio vacío | Completar el campo solicitado. |
| Cantidad negativa | Ingresar una cantidad válida. |
| Precio inválido | Revisar el precio ingresado. |
| Ingrediente duplicado | Editar el ingrediente existente. |
| Existencias insuficientes | Revisar el inventario disponible. |
| Registro asociado a una receta | Revisar las asociaciones antes de eliminarlo. |
| Error de consulta | Utilizar la opción Reintentar cuando esté disponible. |
| Operación no disponible | Verificar la disponibilidad del servicio correspondiente. |

## 9. Recomendaciones de uso

- Mantener actualizadas las existencias de los insumos.
- Configurar cantidades mínimas adecuadas.
- Utilizar unidades de medida consistentes.
- Registrar las recetas de los productos elaborados.
- Revisar periódicamente las alertas de stock.
- Verificar los datos antes de guardar una operación.
- Evitar eliminar registros que todavía se utilizan.
- Desactivar los productos que no estarán disponibles
  temporalmente.

## 10. Modos de funcionamiento

### 10.1. Modo demostración

El sistema dispone de un modo demostración que permite
utilizar las funcionalidades simuladas del inventario.

En este modo:

- Los datos se almacenan localmente en el navegador.
- Los cambios pueden conservarse al recargar la página.
- Los datos no se comparten entre diferentes dispositivos.
- Las existencias de empacados no se separan por sucursal.
- Los datos pueden reiniciarse al actualizar el catálogo
  o la versión del almacenamiento.

El modo demostración no debe utilizarse como almacenamiento
definitivo de las operaciones reales del restaurante.

### 10.2. Modo real

En este modo, las consultas y operaciones de registro, edición
y eliminación se envían al servidor del sistema.

- Los datos dependen de las respuestas del servidor.
- Las existencias de empacados son administradas por el backend.
- Si una operación no está disponible, el sistema informa del error.
- No se cambia automáticamente a datos simulados ante un error.

Las conexiones están preparadas, pero algunas rutas y estructuras
de datos todavía requieren confirmación. La disponibilidad de las
funcionalidades en modo real depende de la integración con el
servidor del sistema.

La actualización de existencias desde compras y ventas también
requiere que esos módulos estén integrados con inventario.

## 11. Glosario

| Término | Definición |
|---|---|
| Insumo | Ingrediente o material utilizado por el restaurante. |
| Producto elaborado | Producto preparado mediante una receta. |
| Producto empacado | Producto comercializado directamente por unidad. |
| Receta | Conjunto de ingredientes y cantidades necesarias para preparar un producto. |
| Stock | Cantidad disponible de un insumo o producto. |
| Stock mínimo | Cantidad de referencia para generar alertas. |
| Sucursal | Establecimiento asociado a las operaciones del restaurante. |
| Reabastecimiento | Incorporación de nuevas existencias al inventario. |
