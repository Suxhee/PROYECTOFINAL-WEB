# Punto de venta

Flujo: selección de productos → carrito y cantidades → tipo de documento y
datos del cliente cuando aplique → forma de pago → confirmación y recibo.
Componentes: `ProductGrid`, `ProductCard`, `Cart`, `CartItem`,
`DocumentTypeSelector`, `CustomerForm`, `PaymentModal` y `Receipt`.

## Catálogo y disponibilidad

El POS obtiene productos, insumos y recetas de la sucursal activa. Para un producto elaborado, el máximo por producto es el mínimo de las unidades completas que permite cada ingrediente. Para empacados, usa el stock del insumo de reventa. El carrito controla también el consumo conjunto de ingredientes compartidos. El backend valida de nuevo el turno, los precios, las cantidades y el efectivo disponible para dar cambio antes de registrar la venta.

El menú oficial de demostración se prepara con [11_demo_menu.sql](../../../database/11_demo_menu.sql). Las imágenes WebP se relacionan con el nombre del producto normalizado. Las tarjetas sin imagen muestran la categoría. El buscador y **Todos** permiten recorrer el catálogo. Los filtros fijos aún omiten categorías del menú oficial y la comparación literal puede excluir `Bebidas frias` del filtro **Bebidas frías**.

## Pago y caja

El POS requiere un turno autorizado en la sucursal consultada. El pago en efectivo registra el importe recibido y el cambio. Tarjeta y pago digital registran referencias y se concilian por separado, sin incrementar el efectivo físico. El POS genera un comprobante de demostración con correlativo de SQL Server. Consulta [contratos de venta](../../backend/README.md#pos-y-ventas).
