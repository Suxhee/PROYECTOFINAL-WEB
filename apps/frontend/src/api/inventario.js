import { get, post, put, del } from './client.js';
import { seleccionarApi, modoDemostracion } from './mode.js';
import {
    obtenerColeccion,
    crearRegistro,
    actualizarRegistro,
    eliminarRegistro,
    registrarEntradaCompra,
    registrarSalidaVenta,
} from '../mocks/inventarioStore.js';

// Selección del modo de funcionamiento compartido.
export const modoInventarioMock = modoDemostracion;
export const EVENTO_INVENTARIO = 'origenes:insumos-actualizados';

// Notifica a los componentes que deben consultar nuevamente las existencias.
export function notificarCambioInventario() {
    window.dispatchEvent(new Event(EVENTO_INVENTARIO));
}

// Notifica únicamente después de una operación exitosa.
function conNotificacion(operacion) {
    return async (...args) => {
        const resultado = await operacion(...args);
        notificarCambioInventario();
        return resultado;
    };
}

// Operaciones pendientes de implementación en el backend.
function operacionPendiente(operacion) {
    return async () => {
        throw new Error(`La operación "${operacion}" todavía no está disponible en la API real.`);
    };
}

// ==================== INSUMOS ====================

export const listarInsumos = seleccionarApi(
    () => get('/inventory'),
    () => obtenerColeccion('insumos')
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
    () => obtenerColeccion('productos')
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
// El frontend únicamente notifica que deben consultarse nuevamente.
export const actualizarInventarioPorCompra = conNotificacion(seleccionarApi(
    () => undefined,
    compra => registrarEntradaCompra(compra)
));

export const actualizarInventarioPorVenta = conNotificacion(seleccionarApi(
    () => undefined,
    (detalles, sucursalId) => registrarSalidaVenta(detalles, sucursalId)
));