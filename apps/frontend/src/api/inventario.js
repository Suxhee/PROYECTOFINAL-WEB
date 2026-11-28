
import { get, post, put, del } from './client.js';
import { seleccionarApi, modoDemostracion } from './mode.js';
import {
    obtenerColeccion, crearRegistro, actualizarRegistro,
    eliminarRegistro, registrarEntradaCompra, registrarSalidaVenta,
} from '../mocks/inventarioStore.js';

// Configuración compartida y notificaciones de inventario.
export const modoInventarioMock = modoDemostracion;
export const EVENTO_INVENTARIO = 'origenes:insumos-actualizados';

export function notificarCambioInventario() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(EVENTO_INVENTARIO));
    }
}

// Notifica únicamente cuando la operación termina correctamente.
function conNotificacion(operacion) {
    return async (...args) => {
        const resultado = await operacion(...args);
        notificarCambioInventario();
        return resultado;
    };
}

function operacionPendiente(operacion) {
    return async () => {
        throw new Error(
            `La operación "${operacion}" todavía no está disponible en la API real.`
        );
    };
}

// ==================== NORMALIZACIÓN ====================

function normalizarNumero(valor, campo) {
    const numero = Number(valor);

    if (valor == null || valor === '' ||
        !Number.isFinite(numero) || numero < 0) {
        throw new Error(`El campo ${campo} contiene un valor inválido.`);
    }

    return numero;
}

// Adapta los nombres y cantidades recibidos del backend.
function normalizarInsumo(insumo) {
    const name = insumo.ingredientName ?? insumo.name;

    if (typeof name !== 'string' || !name.trim()) {
        throw new Error('El insumo recibido no tiene un nombre válido.');
    }

    return {
        ...insumo,
        name,
        quantity: normalizarNumero(insumo.quantity, 'quantity'),
        minimumQuantity: normalizarNumero(
            insumo.minimumQuantity, 'minimumQuantity'
        ),
    };
}

function normalizarProducto(producto) {
    return {
        ...producto,
        nombre: producto.name ?? producto.nombre,
        precio: normalizarNumero(
            producto.price ?? producto.precio, 'price'
        ),
        activo: producto.active ?? producto.activo ?? true,
    };
}

function normalizarLista(datos, normalizar) {
    if (!Array.isArray(datos)) {
        throw new Error('La respuesta del servidor no contiene una lista válida.');
    }

    return datos.map(normalizar);
}

// ==================== INSUMOS ====================

export const listarInsumos = seleccionarApi(
    async () => normalizarLista(await get('/inventory'), normalizarInsumo),
    () => normalizarLista(obtenerColeccion('insumos'), normalizarInsumo)
);

export const crearInsumo = conNotificacion(seleccionarApi(
    insumo => post('/inventory', insumo),
    insumo => crearRegistro('insumos', insumo)
));

export const actualizarInsumo = conNotificacion(seleccionarApi(
    (id, insumo) => put(`/inventory/${id}`, insumo),
    (id, insumo) => actualizarRegistro('insumos', id, insumo)
));

export const eliminarInsumo = conNotificacion(seleccionarApi(
    id => del(`/inventory/${id}`),
    id => eliminarRegistro('insumos', id)
));

// ==================== PRODUCTOS ====================

export const listarProductos = seleccionarApi(
    operacionPendiente('Consultar productos'),
    () => normalizarLista(obtenerColeccion('productos'), normalizarProducto)
);

export const crearProducto = conNotificacion(seleccionarApi(
    operacionPendiente('Registrar producto'),
    producto => crearRegistro('productos', producto)
));

export const actualizarProducto = conNotificacion(seleccionarApi(
    operacionPendiente('Actualizar producto'),
    (id, producto) => actualizarRegistro('productos', id, producto)
));

export const eliminarProducto = conNotificacion(seleccionarApi(
    operacionPendiente('Eliminar producto'),
    id => eliminarRegistro('productos', id)
));

// ==================== RECETAS ====================

export const listarRecetas = seleccionarApi(
    () => get('/recipes'),
    () => obtenerColeccion('recetas')
);

export const crearReceta = conNotificacion(seleccionarApi(
    operacionPendiente('Registrar receta'),
    receta => crearRegistro('recetas', receta)
));

export const actualizarReceta = conNotificacion(seleccionarApi(
    operacionPendiente('Actualizar receta'),
    (id, receta) => actualizarRegistro('recetas', id, receta)
));

export const eliminarReceta = conNotificacion(seleccionarApi(
    operacionPendiente('Eliminar receta'),
    id => eliminarRegistro('recetas', id)
));

// ==================== MOVIMIENTOS ====================

// En modo real, el backend modifica las existencias.
// En modo mock, se actualiza el almacenamiento local.
export const actualizarInventarioPorCompra = conNotificacion(seleccionarApi(
    () => undefined,
    compra => registrarEntradaCompra(compra)
));

// El identificador de venta permite evitar descuentos duplicados.
export const actualizarInventarioPorVenta = conNotificacion(seleccionarApi(
    () => undefined,
    (detalles, sucursalId, ventaId = null) =>
        registrarSalidaVenta(detalles, sucursalId, ventaId)
));