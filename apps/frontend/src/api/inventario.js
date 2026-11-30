import { get, post, put, del } from './client.js';
import { seleccionarApi, modoDemostracion } from './mode.js';
import {
    obtenerColeccion, crearRegistro, actualizarRegistro,
    eliminarRegistro, registrarEntradaCompra, registrarSalidaVenta,
} from '../mocks/inventarioStore.js';

const RUTAS = {
    insumos: '/inventory',
    productos: '/recipes/products',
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

    if (
        valor == null ||
        valor === '' ||
        !Number.isFinite(numero) ||
        numero < 0
    ) {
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
    const tipo = producto.type ?? producto.tipo;

    return {
        ...producto,
        nombre: producto.name ?? producto.nombre,
        precio: normalizarNumero(
            producto.price ?? producto.precio,
            'price'
        ),
        activo: producto.active ?? producto.activo ?? true,
        categoria: producto.category ?? producto.categoria,
        tipo: tipo === 'reventa' ? 'empacado' : tipo,
        inventoryItemId:
            producto.inventoryItemId ?? producto.inventoryItem?.id,
    };
}

function normalizarReceta(receta) {
    return {
        ...receta,
        id: receta.id,
        recipeId: receta.recipeId ?? receta.id,
        productoId: receta.productId ?? receta.productoId,
        insumoId:
            receta.inventoryItemId ??
            receta.inventoryItem?.id ??
            receta.inventoryId ??
            receta.insumoId,
        cantidad: normalizarNumero(
            receta.quantity ?? receta.cantidad,
            'quantity'
        ),
        unidad:
            receta.unit ??
            receta.inventoryItem?.unit ??
            receta.unidad,
    };
}

function normalizarRecetas(datos) {
    const lista = Array.isArray(datos) ? datos : datos?.data;

    if (!Array.isArray(lista)) {
        throw new Error(
            'La respuesta del servidor no contiene una lista válida.'
        );
    }

    return lista.flatMap(receta => {
        if (!Array.isArray(receta.items)) {
            return [normalizarReceta(receta)];
        }

        return receta.items.map(item =>
            normalizarReceta({
                ...item,
                id: `${receta.id}:${item.inventoryItemId ?? item.inventoryItem?.id}`,
                recipeId: receta.id,
                productId: receta.productId,
            })
        );
    });
}

function extraerDatos(respuesta) {
    return respuesta?.data ?? respuesta;
}

function prepararInsumo(insumo) {
    return {
        name: insumo.name,
        sku: insumo.sku,
        category: insumo.category,
        unit: insumo.unit,

        ...(insumo.quantity !== undefined && {
            stock: insumo.quantity,
        }),

        ...(insumo.minimumQuantity !== undefined && {
            minStock: insumo.minimumQuantity,
        }),

        ...(insumo.cost !== undefined && {
            cost: insumo.cost,
        }),

        ...(insumo.active !== undefined && {
            active: insumo.active,
        }),
    };
}

function prepararProducto(producto) {
    return {
        name: producto.nombre,
        price: producto.precio,
        active: producto.activo,
        category: producto.categoria,
        type: producto.tipo === 'empacado'
            ? 'reventa'
            : producto.tipo,

        ...(producto.inventoryItemId !== undefined && {
            inventoryItemId: producto.inventoryItemId,
        }),
    };
}

function prepararItemReceta(receta) {
    return {
        inventoryItemId: Number(
            receta.inventoryItemId ?? receta.insumoId
        ),
        quantity: Number(receta.quantity ?? receta.cantidad),
    };
}

function obtenerIdReceta(id) {
    return String(id).split(':', 1)[0];
}

function obtenerIdInsumoReceta(id) {
    const partes = String(id).split(':');

    return partes.length > 1
        ? partes.slice(1).join(':')
        : null;
}

function normalizarLista(datos, normalizar) {
    const lista = Array.isArray(datos) ? datos : datos?.data;

    if (!Array.isArray(lista)) {
        throw new Error(
            'La respuesta del servidor no contiene una lista válida.'
        );
    }

    return lista.map(normalizar);
}

// Gestión de insumos.
export const listarInsumos = seleccionarApi(
    async () => normalizarLista(
        await get(RUTAS.insumos),
        normalizarInsumo
    ),

    () => normalizarLista(
        obtenerColeccion('insumos'),
        normalizarInsumo
    )
);

export const crearInsumo = conNotificacion(seleccionarApi(
    insumo => post(
        RUTAS.insumos,
        prepararInsumo(insumo)
    ),

    insumo => crearRegistro('insumos', insumo)
));

export const actualizarInsumo = conNotificacion(seleccionarApi(
    (id, insumo) => put(
        `${RUTAS.insumos}/${id}`,
        prepararInsumo(insumo)
    ),

    (id, insumo) => actualizarRegistro(
        'insumos',
        id,
        insumo
    )
));

export const eliminarInsumo = conNotificacion(seleccionarApi(
    id => del(`${RUTAS.insumos}/${id}`),

    id => eliminarRegistro('insumos', id)
));

// valida los datos del conteo fisico
function prepararAjuste(cantidadReal, nota) {
    const cantidad = Number(cantidadReal);
    const motivo = typeof nota === 'string' ? nota.trim() : '';

    if (
        cantidadReal == null ||
        typeof cantidadReal === 'boolean' ||
        String(cantidadReal).trim() === '' ||
        !Number.isFinite(cantidad) ||
        cantidad < 0 ||
        cantidad > 99999999999
    ) {
        throw new Error('Ingresa una cantidad real válida.');
    }

    if (!motivo || motivo.length > 300) {
        throw new Error(
            'El motivo es obligatorio y no puede superar los 300 caracteres.'
        );
    }

    return {
        type: 'conteo',
        cantidadReal: Math.round(cantidad * 1000) / 1000,
        nota: motivo,
    };
}

// ajusta las existencias mediante un conteo fisico
export const ajustarStock = conNotificacion(seleccionarApi(
    (id, cantidadReal, nota) => post(
        `${RUTAS.insumos}/${id}/adjust`,
        prepararAjuste(cantidadReal, nota)
    ),

    (id, cantidadReal, nota) => {
        const ajuste = prepararAjuste(cantidadReal, nota);

        return actualizarRegistro(
            'insumos',
            id,
            { quantity: ajuste.cantidadReal }
        );
    }
));

// Gestión de productos.
export const listarProductos = seleccionarApi(
    async () => normalizarLista(
        await get(RUTAS.productos),
        normalizarProducto
    ),

    () => normalizarLista(
        obtenerColeccion('productos'),
        normalizarProducto
    )
);

export const crearProducto = conNotificacion(seleccionarApi(
    producto => post(
        RUTAS.productos,
        prepararProducto(producto)
    ),

    producto => crearRegistro('productos', producto)
));

export const actualizarProducto = conNotificacion(seleccionarApi(
    (id, producto) => put(
        `${RUTAS.productos}/${id}`,
        prepararProducto(producto)
    ),

    (id, producto) => actualizarRegistro(
        'productos',
        id,
        producto
    )
));

export const eliminarProducto = conNotificacion(seleccionarApi(
    id => del(`${RUTAS.productos}/${id}`),

    id => eliminarRegistro('productos', id)
));

// Gestión de recetas.
export const listarRecetas = seleccionarApi(
    async () => normalizarRecetas(
        await get(RUTAS.recetas)
    ),

    () => normalizarLista(
        obtenerColeccion('recetas'),
        normalizarReceta
    )
);

export const crearReceta = conNotificacion(seleccionarApi(
    async receta => {
        const recetas = extraerDatos(
            await get(RUTAS.recetas)
        );

        if (!Array.isArray(recetas)) {
            throw new Error(
                'La respuesta del servidor no contiene una lista válida.'
            );
        }

        const existente = recetas.find(item =>
            Number(item.productId) === Number(receta.productoId)
        );

        if (existente) {
            const items = (existente.items ?? [])
                .map(prepararItemReceta);

            if (items.some(item =>
                item.inventoryItemId === Number(receta.insumoId)
            )) {
                throw new Error(
                    'Este insumo ya pertenece a la receta.'
                );
            }

            items.push(prepararItemReceta(receta));

            return put(`${RUTAS.recetas}/${existente.id}`, {
                notes: existente.notes,
                items,
            });
        }

        return post(RUTAS.recetas, {
            productId: receta.productoId,
            items: [prepararItemReceta(receta)],
        });
    },

    receta => crearRegistro('recetas', receta)
));

export const actualizarReceta = conNotificacion(seleccionarApi(
    async (id, receta) => {
        const recipeId = obtenerIdReceta(id);

        const existente = extraerDatos(
            await get(`${RUTAS.recetas}/${recipeId}`)
        );

        if (
            Number(existente.productId) !==
            Number(receta.productoId)
        ) {
            throw new Error(
                'No se puede cambiar el producto asociado a una receta.'
            );
        }

        const inventoryItemId = obtenerIdInsumoReceta(id);
        let encontrado = false;

        const items = (existente.items ?? []).map(item => {
            const idInsumo =
                item.inventoryItemId ?? item.inventoryItem?.id;

            if (
                Number(idInsumo) !==
                Number(inventoryItemId ?? receta.insumoId)
            ) {
                return prepararItemReceta(item);
            }

            encontrado = true;

            return prepararItemReceta(receta);
        });

        if (!encontrado) {
            throw new Error(
                'No se encontró el insumo de la receta que se desea editar.'
            );
        }

        return put(`${RUTAS.recetas}/${recipeId}`, {
            notes: existente.notes,
            items,
        });
    },

    (id, receta) => actualizarRegistro(
        'recetas',
        id,
        receta
    )
));

export const eliminarReceta = conNotificacion(seleccionarApi(
    async id => {
        const recipeId = obtenerIdReceta(id);

        const existente = extraerDatos(
            await get(`${RUTAS.recetas}/${recipeId}`)
        );

        const inventoryItemId = obtenerIdInsumoReceta(id);

        const items = (existente.items ?? [])
            .filter(item =>
                Number(
                    item.inventoryItemId ??
                    item.inventoryItem?.id
                ) !== Number(inventoryItemId)
            )
            .map(prepararItemReceta);

        if (items.length === 0) {
            return del(`${RUTAS.recetas}/${recipeId}`);
        }

        return put(`${RUTAS.recetas}/${recipeId}`, {
            notes: existente.notes,
            items,
        });
    },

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
        registrarSalidaVenta(
            detalles,
            sucursalId,
            ventaId
        )
));