import { insumos } from './insumos.js';
import { productos } from './productos.js';
import { recetas } from './recetas.js';
import { compras as mockCompras } from './compras.js';
import { esFechaCompraValida, esIdCompraValido } from '../utils/validacionesCompras.js';
import { esNumeroValido } from '../utils/validaciones.js';

// Identifica la versión del catálogo compartido.
const versionCatalogo = encodeURIComponent(
    JSON.stringify(productos.map(({ id, nombre }) => [id, nombre]))
);

const CLAVE = `origenes_inventario_v4_${versionCatalogo}`;
const CLAVE_COMPRAS_ANTIGUAS = 'origenes-compras-v1';
const mismoId = (a, b) => String(a) === String(b);

function leerJSONGuardado(clave, mensaje) {
    try {
        const valor = localStorage.getItem(clave);
        return valor === null ? undefined : JSON.parse(valor);
    } catch (error) {
        throw new Error(mensaje, { cause: error });
    }
}

// Almacenamiento conjunto para guardar los movimientos en una sola operación.
function obtenerEstado() {
    const estado = leerJSONGuardado(CLAVE, 'No se pudieron leer los datos guardados de inventario.');
    if (estado !== undefined) {
        if (!['insumos', 'productos', 'recetas', 'movimientos']
            .every(nombre => Array.isArray(estado?.[nombre]))) {
            throw new Error('Los datos guardados de inventario no son válidos.');
        }
        return estado;
    }

    return {
        insumos: structuredClone(insumos),
        productos: productos.map(producto => ({
            ...producto,
            ...(producto.tipo === 'empacado' && {
                stock: producto.stock ??
                    (producto.nombre === 'Agua embotellada' ? 10 : 0),
            }),
        })),
        recetas: structuredClone(recetas),
        movimientos: [],
    };
}

function validarHistorialCompras(compras) {
    if (!Array.isArray(compras) || compras.some(compra =>
        !esIdCompraValido(compra?.id) || !esIdCompraValido(compra.proveedorId) ||
        typeof compra.numeroFactura !== 'string' || !compra.numeroFactura.trim() ||
        !esFechaCompraValida(compra.fecha) ||
        !['CONTADO', 'CREDITO'].includes(compra.condicionPago) ||
        typeof compra.pagada !== 'boolean' ||
        ![compra.subtotal, compra.iva, compra.total].every(valor =>
            esNumeroValido(valor) && Number(valor) >= 0) ||
        (compra.detalles != null && (!Array.isArray(compra.detalles) ||
            compra.detalles.some(detalle => !esIdCompraValido(detalle?.insumoId)))))) {
        throw new Error('Los datos guardados de compras no son válidos.');
    }

    const ids = new Set();
    const facturas = new Set();
    for (const compra of compras) {
        const id = Number(compra.id);
        const factura = `${Number(compra.proveedorId)}:${compra.numeroFactura.trim().toUpperCase()}`;
        if (ids.has(id) || facturas.has(factura)) {
            throw new Error('Los datos guardados de compras contienen identificadores o facturas repetidos.');
        }
        ids.add(id);
        facturas.add(factura);
    }
    return compras;
}

function obtenerHistorialCompras(estado) {
    if (Object.hasOwn(estado, 'compras')) {
        return validarHistorialCompras(estado.compras);
    }

    const antiguo = leerJSONGuardado(CLAVE_COMPRAS_ANTIGUAS, 'No se pudieron leer los datos guardados de compras.');
    return validarHistorialCompras(antiguo === undefined ? structuredClone(mockCompras) : antiguo);
}

function guardarEstado(estado) {
    localStorage.setItem(CLAVE, JSON.stringify(estado));
}

export function obtenerColeccion(nombre) {
    const estado = obtenerEstado();
    if (nombre === 'compras') return obtenerHistorialCompras(estado);

    if (!Array.isArray(estado[nombre])) {
        throw new Error('La colección solicitada no existe.');
    }

    return estado[nombre];
}

export function guardarColeccion(nombre, datos) {
    const estado = obtenerEstado();

    if (nombre === 'compras') {
        obtenerHistorialCompras(estado);
        validarHistorialCompras(datos);
    } else if (!Array.isArray(estado[nombre]) || !Array.isArray(datos)) {
        throw new Error('No se puede guardar la colección.');
    }

    estado[nombre] = datos;
    guardarEstado(estado);
}

// Validaciones generales de cantidades.
function cantidadPositiva(valor) {
    const cantidad = Number(valor);

    if (!Number.isFinite(cantidad) || cantidad <= 0) {
        throw new Error('La cantidad debe ser mayor que cero.');
    }

    return cantidad;
}

function cantidadEntera(valor, permitirCero = false) {
    const cantidad = Number(valor);

    if (valor == null || valor === '' ||
        !Number.isSafeInteger(cantidad) ||
        cantidad < (permitirCero ? 0 : 1)) {
        throw new Error('La cantidad debe ser un número entero válido.');
    }

    return cantidad;
}

// Protege las relaciones entre productos, insumos y recetas.
function validarRegistro(nombre, datos, estado, id = null) {
    if (nombre === 'insumos') {
        const nombreNormalizado = datos.name?.trim().toLowerCase();
        const nombreOriginal = estado.insumos.find(item =>
            mismoId(item.id, id)
        )?.name?.trim().toLowerCase();

        if (nombreNormalizado && nombreNormalizado !== nombreOriginal &&
            estado.insumos.some(item =>
                !mismoId(item.id, id) &&
                item.name?.trim().toLowerCase() === nombreNormalizado
            )) {
            throw new Error('Ya existe un insumo con ese nombre.');
        }
    }

    if (nombre === 'productos' && datos.tipo === 'empacado') {
        const tieneRecetas = estado.recetas.some(
            receta => mismoId(receta.productoId, id)
        );

        if (tieneRecetas) {
            throw new Error(
                'Elimina los ingredientes antes de cambiar el tipo del producto.'
            );
        }

        datos.stock = cantidadEntera(datos.stock ?? 0, true);
    }

    if (nombre === 'recetas') {
        const producto = estado.productos.find(
            item => mismoId(item.id, datos.productoId)
        );
        const insumo = estado.insumos.find(
            item => mismoId(item.id, datos.insumoId)
        );

        if (!producto || producto.tipo !== 'elaborado') {
            throw new Error('Selecciona un producto elaborado válido.');
        }

        if (!insumo) {
            throw new Error('El insumo seleccionado no existe.');
        }

        if (cantidadPositiva(datos.cantidad) < 0.001) {
            throw new Error('La cantidad mínima del ingrediente es 0.001.');
        }

        const duplicado = estado.recetas.some(receta =>
            mismoId(receta.productoId, datos.productoId) &&
            mismoId(receta.insumoId, datos.insumoId) &&
            !mismoId(receta.id, id)
        );

        if (duplicado) {
            throw new Error('Este ingrediente ya pertenece a la receta.');
        }
    }
}

// ==================== OPERACIONES CRUD ====================

export function crearRegistro(nombre, datos) {
    const estado = obtenerEstado();
    const registros = estado[nombre];

    if (!Array.isArray(registros)) {
        throw new Error('La colección solicitada no existe.');
    }

    let id = Date.now();
    while (registros.some(item => mismoId(item.id, id))) id++;

    const nuevo = { ...datos, id };
    validarRegistro(nombre, nuevo, estado);

    registros.push(nuevo);
    guardarEstado(estado);

    return nuevo;
}

export function actualizarRegistro(nombre, id, datos) {
    const estado = obtenerEstado();
    const registros = estado[nombre];
    const indice = registros.findIndex(item => mismoId(item.id, id));

    if (indice === -1) {
        throw new Error('El registro que deseas actualizar no existe.');
    }

    const actualizado = {
        ...registros[indice], ...datos, id: registros[indice].id,
    };

    validarRegistro(nombre, actualizado, estado, id);

    registros[indice] = actualizado;
    guardarEstado(estado);

    return actualizado;
}

export function eliminarRegistro(nombre, id) {
    const estado = obtenerEstado();
    const registros = estado[nombre];

    if (!registros.some(item => mismoId(item.id, id))) {
        throw new Error('El registro que deseas eliminar no existe.');
    }

    if (nombre === 'insumos' || nombre === 'productos') {
        const campo = nombre === 'insumos' ? 'insumoId' : 'productoId';

        if (estado.recetas.some(receta => mismoId(receta[campo], id))) {
            throw new Error(
                'No puedes eliminar un registro asociado a una receta.'
            );
        }
    }

    estado[nombre] = registros.filter(item => !mismoId(item.id, id));
    guardarEstado(estado);
}

// ==================== MOVIMIENTOS ====================

// Modifica el estado temporal sin guardar hasta validar todo.
function modificarInsumos(estado, movimientos, sucursalId, tipo) {
    if (!Array.isArray(movimientos) || !movimientos.length) {
        throw new Error('No hay movimientos de inventario.');
    }

    if (!['entrada', 'salida'].includes(tipo)) {
        throw new Error('El tipo de movimiento no es válido.');
    }

    for (const movimiento of movimientos) {
        const cantidad = cantidadPositiva(movimiento.cantidad);
        const insumo = estado.insumos.find(item =>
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
            ? stock + cantidad : stock - cantidad;

        if (resultado < -0.000000001) {
            throw new Error(`Stock insuficiente de ${insumo.name}.`);
        }

        insumo.quantity = Math.max(0, Math.round(resultado * 1000) / 1000);
    }
}

export function aplicarMovimientos(movimientos, sucursalId, tipo) {
    const estado = obtenerEstado();

    modificarInsumos(estado, movimientos, sucursalId, tipo);
    guardarEstado(estado);

    return estado.insumos;
}

// Evita repetir operaciones que tengan una referencia identificable.
function movimientoDuplicado(estado, tipo, referencia, sucursalId) {
    return referencia != null && estado.movimientos.some(movimiento =>
        movimiento.tipo === tipo &&
        mismoId(movimiento.referencia, referencia) &&
        mismoId(movimiento.sucursalId, sucursalId)
    );
}

function registrarMovimiento(estado, tipo, referencia, sucursalId) {
    if (referencia != null) {
        estado.movimientos.push({
            tipo, referencia, sucursalId,
            fecha: new Date().toISOString(),
        });
    }

    guardarEstado(estado);
}

// Aumenta las existencias según los paquetes de una compra.
export function registrarEntradaCompra(compra, guardarCompra = false) {
    const estado = obtenerEstado();
    const compras = guardarCompra ? obtenerHistorialCompras(estado) : null;
    const { id, sucursalId, detalles } = compra;

    if (movimientoDuplicado(estado, 'compra', id, sucursalId)) {
        return estado.insumos;
    }

    if (!Array.isArray(detalles) || !detalles.length) {
        throw new Error('Los detalles de la compra no son válidos.');
    }

    const movimientos = detalles.map(detalle => ({
        insumoId: detalle.insumoId,
        cantidad: cantidadPositiva(detalle.cantidadPaquete) *
            cantidadPositiva(detalle.unidadesPaquete),
    }));

    if (compras) {
        const duplicada = compras.some(item =>
            mismoId(item.proveedorId, compra.proveedorId) &&
            item.numeroFactura.trim().toUpperCase() === compra.numeroFactura.trim().toUpperCase()
        );
        if (duplicada) throw new Error('El número de factura ya está registrado.');
    }

    modificarInsumos(estado, movimientos, sucursalId, 'entrada');
    if (compras) estado.compras = [...compras, structuredClone(compra)];
    registrarMovimiento(estado, 'compra', id, sucursalId);

    return estado.insumos;
}

// Descuenta directamente el stock de un producto empacado.
function descontarEmpacado(producto, cantidad) {
    const stock = cantidadEntera(producto.stock ?? 0, true);

    if (stock < cantidad) {
        throw new Error(`Stock insuficiente de ${producto.nombre}.`);
    }

    producto.stock = stock - cantidad;
}

// Procesa productos elaborados y empacados en una misma venta.
export function registrarSalidaVenta(detalles, sucursalId, ventaId = null) {
    const estado = obtenerEstado();

    if (movimientoDuplicado(estado, 'venta', ventaId, sucursalId)) {
        return estado.insumos;
    }

    if (!Array.isArray(detalles) || !detalles.length) {
        throw new Error('La venta no contiene productos.');
    }

    if (!estado.insumos.some(item => mismoId(item.branchId, sucursalId))) {
        throw new Error('La sucursal seleccionada no existe.');
    }

    const movimientos = [];

    for (const detalle of detalles) {
        const cantidad = cantidadEntera(detalle.cantidad);
        const producto = estado.productos.find(
            item => mismoId(item.id, detalle.productoId)
        );

        if (!producto || producto.activo === false) {
            throw new Error('El producto no existe o está inactivo.');
        }

        if (producto.tipo === 'empacado') {
            descontarEmpacado(producto, cantidad);
            continue;
        }

        if (producto.tipo !== 'elaborado') {
            throw new Error('El tipo de producto no es válido.');
        }

        const ingredientes = estado.recetas.filter(
            receta => mismoId(receta.productoId, producto.id)
        );

        if (!ingredientes.length) {
            throw new Error(`${producto.nombre} no tiene una receta registrada.`);
        }

        ingredientes.forEach(ingrediente => movimientos.push({
            insumoId: ingrediente.insumoId,
            cantidad: cantidadPositiva(ingrediente.cantidad) * cantidad,
        }));
    }

    if (movimientos.length) {
        modificarInsumos(estado, movimientos, sucursalId, 'salida');
    }

    registrarMovimiento(estado, 'venta', ventaId, sucursalId);

    return estado.insumos;
}
