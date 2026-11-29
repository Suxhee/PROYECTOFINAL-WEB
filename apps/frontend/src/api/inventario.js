import { get, post, put, del } from './client.js';
import { seleccionarApi, modoDemostracion } from './mode.js';
import {
    obtenerColeccion, crearRegistro, actualizarRegistro,
    eliminarRegistro, registrarEntradaCompra, registrarSalidaVenta,
} from '../mocks/inventarioStore.js';

// Rutas base de la API. La ruta de productos está prevista,
// pero todavía no se encuentra registrada en el backend.
const RUTAS = {
    insumos: '/inventory',
    productos: '/products',
    recetas: '/recipes',
};

export const modoInventarioMock = modoDemostracion;
export const EVENTO_INVENTARIO = 'origenes:insumos-actualizados';

// Notifica a los componentes cuando cambia el inventario.
export function notificarCambioInventario() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(EVENTO_INVENTARIO));
    }
}

function conNotificacion(operacion) {
    return async (...args) => {
        const resultado = await operacion(...args);
        notificarCambioInventario();
        return resultado;
    };
}

// Valida los valores numéricos recibidos.
function normalizarNumero(valor, campo) {
    const numero = Number(valor);

    if (valor == null || valor === '' || !Number.isFinite(numero) || numero < 0) {
        throw new Error(`El campo ${campo} contiene un valor inválido.`);
    }

    return numero;
}

// Adaptación de insumos recibidos del backend.
function normalizarInsumo(insumo) {
    const name = insumo.ingredientName ?? insumo.name;

    if (typeof name !== 'string' || !name.trim()) {
        throw new Error('El insumo recibido no tiene un nombre válido.');
    }

    return {
        ...insumo,
        name,
        quantity: normalizarNumero(
  insumo.stock ?? insumo.quantity,
  'quantity'
),
minimumQuantity: normalizarNumero(
  insumo.minStock ?? insumo.minimumQuantity,
  'minimumQuantity'
),
    };
}

// Convierte los datos del backend al formato del frontend.
function normalizarProducto(producto) {
    return {
        ...producto,
        nombre: producto.name ?? producto.nombre,
        precio: normalizarNumero(producto.price ?? producto.precio, 'price'),
        activo: producto.active ?? producto.activo ?? true,
        categoria: producto.category ?? producto.categoria,
        tipo: producto.type ?? producto.tipo,
    };
}

function normalizarReceta(receta) {
    return {
        ...receta,
        productoId: receta.productId ?? receta.productoId,
        insumoId: receta.inventoryId ?? receta.insumoId,
        cantidad: normalizarNumero(receta.quantity ?? receta.cantidad, 'quantity'),
        unidad: receta.unit ?? receta.unidad,
    };
}

// Adaptadores para enviar información al backend.
// Los campos adicionales de productos y recetas son contratos previstos.
function prepararProducto(producto) {
    return {
        name: producto.nombre,
        price: producto.precio,
        active: producto.activo,
        category: producto.categoria,
        type: producto.tipo,
        ...(producto.stock !== undefined && { stock: producto.stock }),
    };
}

function prepararReceta(receta) {
    return {
        productId: receta.productoId,
        inventoryId: receta.insumoId,
        quantity: receta.cantidad,
        unit: receta.unidad,
    };
}

function normalizarLista(datos, normalizar) {
    const lista = Array.isArray(datos) ? datos : datos?.data;

    if (!Array.isArray(lista)) {
        throw new Error('La respuesta del servidor no contiene una lista válida.');
    }

    return lista.map(normalizar);
}

// Gestión de insumos.
export const listarInsumos = seleccionarApi(
    async () => normalizarLista(await get(RUTAS.insumos), normalizarInsumo),
    () => normalizarLista(obtenerColeccion('insumos'), normalizarInsumo)
);

export const crearInsumo = conNotificacion(seleccionarApi(
    insumo => post(RUTAS.insumos, insumo),
    insumo => crearRegistro('insumos', insumo)
));

export const actualizarInsumo = conNotificacion(seleccionarApi(
    (id, insumo) => put(`${RUTAS.insumos}/${id}`, insumo),
    (id, insumo) => actualizarRegistro('insumos', id, insumo)
));

export const eliminarInsumo = conNotificacion(seleccionarApi(
    id => del(`${RUTAS.insumos}/${id}`),
    id => eliminarRegistro('insumos', id)
));

// Gestión de productos.
export const listarProductos = seleccionarApi(
    async () => normalizarLista(await get(RUTAS.productos), normalizarProducto),
    () => normalizarLista(obtenerColeccion('productos'), normalizarProducto)
);

export const crearProducto = conNotificacion(seleccionarApi(
    producto => post(RUTAS.productos, prepararProducto(producto)),
    producto => crearRegistro('productos', producto)
));

export const actualizarProducto = conNotificacion(seleccionarApi(
    (id, producto) => put(`${RUTAS.productos}/${id}`, prepararProducto(producto)),
    (id, producto) => actualizarRegistro('productos', id, producto)
));

export const eliminarProducto = conNotificacion(seleccionarApi(
    id => del(`${RUTAS.productos}/${id}`),
    id => eliminarRegistro('productos', id)
));

// Gestión de recetas.
export const listarRecetas = seleccionarApi(
    async () => normalizarLista(await get(RUTAS.recetas), normalizarReceta),
    () => normalizarLista(obtenerColeccion('recetas'), normalizarReceta)
);

export const crearReceta = conNotificacion(seleccionarApi(
    receta => post(RUTAS.recetas, prepararReceta(receta)),
    receta => crearRegistro('recetas', receta)
));

export const actualizarReceta = conNotificacion(seleccionarApi(
    (id, receta) => put(`${RUTAS.recetas}/${id}`, prepararReceta(receta)),
    (id, receta) => actualizarRegistro('recetas', id, receta)
));

export const eliminarReceta = conNotificacion(seleccionarApi(
    id => del(`${RUTAS.recetas}/${id}`),
    id => eliminarRegistro('recetas', id)
));

// En modo real, el backend modifica las existencias.
// El frontend únicamente notifica que debe consultar los datos nuevamente.
export const actualizarInventarioPorCompra = conNotificacion(seleccionarApi(
    () => undefined,
    (compra, guardarCompra = false) =>
    registrarEntradaCompra(compra, guardarCompra)
));

export const actualizarInventarioPorVenta = conNotificacion(seleccionarApi(
    () => undefined,
    (detalles, sucursalId, ventaId = null) =>
        registrarSalidaVenta(detalles, sucursalId, ventaId)
));