import { insumos } from './insumos.js';
import { productos } from './productos.js';
import { recetas } from './recetas.js';

// Identifica el catálogo para evitar asociaciones incorrectas.
const versionCatalogo = encodeURIComponent(JSON.stringify(
    productos.map(({ id, nombre }) => [id, nombre])
));

// Almacenamiento actualizado con los identificadores del POS.
const COLECCIONES = {
    insumos: { clave: 'origenes_inventario_insumos_v3', iniciales: insumos },
    productos: { clave: `origenes_inventario_productos_v2_${versionCatalogo}`, iniciales: productos },
    recetas: { clave: `origenes_inventario_recetas_v3_${versionCatalogo}`, iniciales: recetas },
};

const mismoId = (a, b) => String(a) === String(b);

// Consulta y persistencia de las colecciones simuladas.
export function obtenerColeccion(nombre) {
    const coleccion = COLECCIONES[nombre];
    if (!coleccion) throw new Error('La colección solicitada no existe.');

    const guardados = localStorage.getItem(coleccion.clave);
    if (guardados === null) return structuredClone(coleccion.iniciales);

    const datos = JSON.parse(guardados);
    if (!Array.isArray(datos)) throw new Error(`Los datos de ${nombre} no son válidos.`);
    return datos;
}

export function guardarColeccion(nombre, datos) {
    const coleccion = COLECCIONES[nombre];
    if (!coleccion || !Array.isArray(datos)) {
        throw new Error('No se puede guardar la colección.');
    }
    localStorage.setItem(coleccion.clave, JSON.stringify(datos));
}

// Valida las relaciones entre productos, recetas e insumos.
function validarRegistro(nombre, datos, id = null) {
    if (nombre === 'productos' && datos.tipo === 'empacado') {
        const tieneRecetas = obtenerColeccion('recetas').some(
            receta => mismoId(receta.productoId, id)
        );

        if (tieneRecetas) {
            throw new Error('Elimina los ingredientes de la receta antes de cambiar el tipo del producto.');
        }
    }

    if (nombre === 'recetas') {
        const producto = obtenerColeccion('productos').find(
            item => mismoId(item.id, datos.productoId)
        );
        const insumo = obtenerColeccion('insumos').find(
            item => mismoId(item.id, datos.insumoId)
        );

        if (!producto || producto.tipo !== 'elaborado') {
            throw new Error('Selecciona un producto elaborado válido.');
        }

        if (!insumo) throw new Error('El insumo seleccionado no existe.');

        const cantidad = Number(datos.cantidad);
        if (!Number.isFinite(cantidad) || cantidad < 0.001) {
            throw new Error('La cantidad del ingrediente no es válida.');
        }

        const duplicado = obtenerColeccion('recetas').some(receta =>
            mismoId(receta.productoId, datos.productoId) &&
            mismoId(receta.insumoId, datos.insumoId) &&
            !mismoId(receta.id, id)
        );

        if (duplicado) throw new Error('Este ingrediente ya pertenece a la receta.');
    }
}

// Operaciones de creación, actualización y eliminación.
export function crearRegistro(nombre, datos) {
    const registros = obtenerColeccion(nombre);
    validarRegistro(nombre, datos);

    let id = Date.now();
    while (registros.some(item => mismoId(item.id, id))) id++;

    const nuevo = { ...datos, id };
    guardarColeccion(nombre, [...registros, nuevo]);
    return nuevo;
}

export function actualizarRegistro(nombre, id, datos) {
    const registros = obtenerColeccion(nombre);
    const existente = registros.find(item => mismoId(item.id, id));

    if (!existente) throw new Error('El registro que deseas actualizar no existe.');

    const actualizado = { ...existente, ...datos, id: existente.id };
    validarRegistro(nombre, actualizado, id);

    guardarColeccion(nombre, registros.map(item =>
        mismoId(item.id, id) ? actualizado : item
    ));

    return actualizado;
}

export function eliminarRegistro(nombre, id) {
    const registros = obtenerColeccion(nombre);

    if (!registros.some(item => mismoId(item.id, id))) {
        throw new Error('El registro que deseas eliminar no existe.');
    }

    if (nombre === 'insumos' || nombre === 'productos') {
        const campo = nombre === 'insumos' ? 'insumoId' : 'productoId';
        const asociado = obtenerColeccion('recetas').some(
            receta => mismoId(receta[campo], id)
        );

        if (asociado) {
            throw new Error('No puedes eliminar un registro asociado a una receta.');
        }
    }

    guardarColeccion(nombre, registros.filter(item => !mismoId(item.id, id)));
}

// Valida cantidades utilizadas en los movimientos.
function cantidadPositiva(valor) {
    const cantidad = Number(valor);

    if (!Number.isFinite(cantidad) || cantidad <= 0) {
        throw new Error('La cantidad del movimiento debe ser mayor que cero.');
    }

    return cantidad;
}

// Aplica todos los movimientos antes de guardar las existencias.
// Si alguno falla, no se guarda ningún cambio.
export function aplicarMovimientos(movimientos, sucursalId, tipo) {
    if (!Array.isArray(movimientos) || !movimientos.length) {
        throw new Error('No hay movimientos de inventario.');
    }

    if (!['entrada', 'salida'].includes(tipo)) {
        throw new Error('El tipo de movimiento no es válido.');
    }

    const registros = obtenerColeccion('insumos');

    for (const movimiento of movimientos) {
        const cantidad = cantidadPositiva(movimiento.cantidad);
        const insumo = registros.find(item =>
            mismoId(item.id, movimiento.insumoId) &&
            mismoId(item.branchId, sucursalId)
        );

        if (!insumo) {
            throw new Error('El insumo no existe en la sucursal seleccionada.');
        }

        const stock = Number(insumo.quantity);

        if (!Number.isFinite(stock) || stock < 0) {
            throw new Error(`Las existencias de ${insumo.name} no son válidas.`);
        }

        const resultado = tipo === 'entrada'
            ? stock + cantidad
            : stock - cantidad;

        if (resultado < -0.000000001) {
            throw new Error(`Stock insuficiente de ${insumo.name}.`);
        }

        insumo.quantity = Math.max(0, Math.round(resultado * 1000) / 1000);
    }

    guardarColeccion('insumos', registros);
    return registros;
}

// Aumenta existencias según los detalles de una compra.
export function registrarEntradaCompra(compra) {
    if (!Array.isArray(compra.detalles)) {
        throw new Error('Los detalles de la compra no son válidos.');
    }

    const movimientos = compra.detalles.map(detalle => ({
        insumoId: detalle.insumoId,
        cantidad: cantidadPositiva(detalle.cantidadPaquete) *
            cantidadPositiva(detalle.unidadesPaquete),
    }));

    return aplicarMovimientos(movimientos, compra.sucursalId, 'entrada');
}

// Descuenta los ingredientes de los productos elaborados vendidos.
export function registrarSalidaVenta(detalles, sucursalId) {
    if (!Array.isArray(detalles) || !detalles.length) {
        throw new Error('La venta no contiene productos.');
    }

    const listaProductos = obtenerColeccion('productos');
    const listaRecetas = obtenerColeccion('recetas');
    const movimientos = [];

    for (const detalle of detalles) {
        const cantidad = cantidadPositiva(detalle.cantidad);
        const producto = listaProductos.find(
            item => mismoId(item.id, detalle.productoId)
        );

        if (!producto) throw new Error('El producto no existe.');

        if (producto.tipo === 'empacado') {
            throw new Error('El descuento de productos empacados requiere su propio control de existencias.');
        }

        if (producto.tipo !== 'elaborado') {
            throw new Error('El tipo de producto no es válido.');
        }

        const ingredientes = listaRecetas.filter(
            receta => mismoId(receta.productoId, producto.id)
        );

        if (!ingredientes.length) {
            throw new Error(`${producto.nombre} no tiene una receta registrada.`);
        }

        ingredientes.forEach(ingrediente => {
            movimientos.push({
                insumoId: ingrediente.insumoId,
                cantidad: cantidadPositiva(ingrediente.cantidad) * cantidad,
            });
        });
    }

    return aplicarMovimientos(movimientos, sucursalId, 'salida');
}
