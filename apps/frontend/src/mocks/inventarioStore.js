
import { insumos } from './insumos.js';
import { productos } from './productos.js';
import { recetas } from './recetas.js';

// Identifica el catálogo base para evitar reutilizar recetas
// asociadas a productos de un catálogo diferente.
const versionCatalogo = encodeURIComponent(JSON.stringify(
    productos.map(({ id, nombre }) => [id, nombre])
));

// Claves independientes para los datos de demostración.
const COLECCIONES = {
    insumos: {
        clave: 'origenes_inventario_insumos_v2',
        iniciales: insumos,
    },
    productos: {
        clave: `origenes_inventario_productos_v2_${versionCatalogo}`,
        iniciales: productos,
    },
    recetas: {
        clave: `origenes_inventario_recetas_v2_${versionCatalogo}`,
        iniciales: recetas,
    },
};

// Consulta los registros guardados o devuelve los datos iniciales.
export function obtenerColeccion(nombre) {
    const coleccion = COLECCIONES[nombre];

    if (!coleccion) {
        throw new Error('La colección solicitada no existe.');
    }

    const guardados = localStorage.getItem(coleccion.clave);

    if (guardados === null) {
        return structuredClone(coleccion.iniciales);
    }

    const datos = JSON.parse(guardados);

    if (!Array.isArray(datos)) {
        throw new Error(`Los datos de ${nombre} no son válidos.`);
    }

    return datos;
}

// Guarda una colección en el almacenamiento del navegador.
export function guardarColeccion(nombre, datos) {
    const coleccion = COLECCIONES[nombre];

    if (!coleccion || !Array.isArray(datos)) {
        throw new Error('No se puede guardar la colección.');
    }

    localStorage.setItem(coleccion.clave, JSON.stringify(datos));
}

// Compara identificadores numéricos o de texto.
const mismoId = (a, b) => String(a) === String(b);

// Valida las relaciones antes de guardar un registro.
function validarRegistro(nombre, datos, id = null) {
    if (nombre === 'productos' && datos.tipo === 'empacado') {
        const tieneRecetas = obtenerColeccion('recetas').some(
            receta => mismoId(receta.productoId, id)
        );

        if (tieneRecetas) {
            throw new Error(
                'Elimina los ingredientes de la receta antes de cambiar el tipo del producto.'
            );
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

        if (!insumo) {
            throw new Error('El insumo seleccionado no existe.');
        }

        const cantidad = Number(datos.cantidad);

        if (!Number.isFinite(cantidad) || cantidad < 0.001) {
            throw new Error('La cantidad del ingrediente no es válida.');
        }

        const duplicado = obtenerColeccion('recetas').some(receta =>
            mismoId(receta.productoId, datos.productoId) &&
            mismoId(receta.insumoId, datos.insumoId) &&
            !mismoId(receta.id, id)
        );

        if (duplicado) {
            throw new Error('Este ingrediente ya pertenece a la receta.');
        }
    }
}

// Registra un elemento con un identificador único.
export function crearRegistro(nombre, datos) {
    const registros = obtenerColeccion(nombre);

    validarRegistro(nombre, datos);

    let id = Date.now();

    while (registros.some(item => mismoId(item.id, id))) {
        id++;
    }

    const nuevo = { ...datos, id };

    guardarColeccion(nombre, [...registros, nuevo]);

    return nuevo;
}

// Actualiza un registro conservando su identificador original.
export function actualizarRegistro(nombre, id, datos) {
    const registros = obtenerColeccion(nombre);
    const existente = registros.find(item => mismoId(item.id, id));

    if (!existente) {
        throw new Error('El registro que deseas actualizar no existe.');
    }

    const actualizado = { ...existente, ...datos, id: existente.id };

    validarRegistro(nombre, actualizado, id);

    const nuevos = registros.map(item =>
        mismoId(item.id, id) ? actualizado : item
    );

    guardarColeccion(nombre, nuevos);

    return actualizado;
}

// Elimina registros protegiendo las relaciones con las recetas.
export function eliminarRegistro(nombre, id) {
    const registros = obtenerColeccion(nombre);

    if (!registros.some(item => mismoId(item.id, id))) {
        throw new Error('El registro que deseas eliminar no existe.');
    }

    if (nombre === 'insumos') {
        const asociado = obtenerColeccion('recetas').some(
            receta => mismoId(receta.insumoId, id)
        );

        if (asociado) {
            throw new Error('No puedes eliminar un insumo asociado a una receta.');
        }
    }

    if (nombre === 'productos') {
        const asociado = obtenerColeccion('recetas').some(
            receta => mismoId(receta.productoId, id)
        );

        if (asociado) {
            throw new Error('No puedes eliminar un producto que tiene una receta.');
        }
    }

    guardarColeccion(
        nombre,
        registros.filter(item => !mismoId(item.id, id))
    );
}