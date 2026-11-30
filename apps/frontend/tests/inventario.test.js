import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
    obtenerColeccion,
    crearRegistro,
    actualizarRegistro,
    eliminarRegistro,
    registrarEntradaCompra,
    registrarSalidaVenta,
} from '../src/mocks/inventarioStore.js';

// Simula el almacenamiento del navegador.
const almacenamiento = new Map();

Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
        getItem: clave => almacenamiento.get(clave) ?? null,
        setItem: (clave, valor) => almacenamiento.set(clave, String(valor)),
        removeItem: clave => almacenamiento.delete(clave),
        clear: () => almacenamiento.clear(),
    },
});

// Reinicia los datos antes de cada prueba.
beforeEach(() => almacenamiento.clear());

const buscarInsumo = id =>
    obtenerColeccion('insumos').find(insumo => insumo.id === id);

const buscarProducto = id =>
    obtenerColeccion('productos').find(producto => producto.id === id);

// Datos independientes del catálogo compartido.
function crearElaborado() {
    const producto = crearRegistro('productos', {
        nombre: 'Café de prueba',
        precio: 3,
        categoria: 'Cafés',
        tipo: 'elaborado',
        activo: true,
    });

    crearRegistro('recetas', {
        productoId: producto.id,
        insumoId: 1,
        cantidad: 18,
        unidad: 'g',
    });

    return producto;
}

function crearEmpacado() {
    return crearRegistro('productos', {
        nombre: 'Empacado de prueba',
        precio: 1,
        categoria: 'Empacados',
        tipo: 'empacado',
        activo: true,
        stock: 10,
    });
}

// GESTIÓN DE INSUMOS

test('Permite registrar un insumo', () => {
    const insumo = crearRegistro('insumos', {
        name: 'Canela',
        quantity: 500,
        minimumQuantity: 100,
        unit: 'g',
        branchId: 1,
    });

    assert.equal(buscarInsumo(insumo.id).name, 'Canela');
});

test('Rechaza crear o renombrar un insumo con un nombre ya existente', () => {
    assert.throws(() => crearRegistro('insumos', {
        name: '  cafe  ',
        quantity: 1,
        minimumQuantity: 0,
        unit: 'g',
        branchId: 1,
    }), /Ya existe un insumo con ese nombre/);

    assert.throws(() => actualizarRegistro('insumos', 2, {
        name: ' Cafe ',
    }), /Ya existe un insumo con ese nombre/);
});

test('Permite conservar el nombre de un insumo al editar otros campos', () => {
    assert.doesNotThrow(() => actualizarRegistro('insumos', 1, {
        name: 'Cafe',
        minimumQuantity: 60,
    }));
});

test('Permite actualizar un insumo', () => {
    actualizarRegistro('insumos', 1, { quantity: 250 });
    assert.equal(buscarInsumo(1).quantity, 250);
});

test('Permite eliminar un insumo sin recetas asociadas', () => {
    const insumo = crearRegistro('insumos', {
        name: 'Canela',
        quantity: 500,
        minimumQuantity: 100,
        unit: 'g',
        branchId: 1,
    });

    eliminarRegistro('insumos', insumo.id);
    assert.equal(buscarInsumo(insumo.id), undefined);
});

// GESTIÓN DE PRODUCTOS

test('Permite registrar productos empacados', () => {
    const producto = crearEmpacado();
    assert.equal(buscarProducto(producto.id).stock, 10);
});

test('Permite actualizar el precio de un producto', () => {
    const producto = crearEmpacado();

    actualizarRegistro('productos', producto.id, { precio: 2 });

    assert.equal(buscarProducto(producto.id).precio, 2);
    assert.equal(buscarProducto(producto.id).stock, 10);
});

test('Rechaza existencias negativas en productos empacados', () => {
    const producto = crearEmpacado();

    assert.throws(() =>
        actualizarRegistro('productos', producto.id, { stock: -5 })
    );
});

// GESTIÓN DE RECETAS

test('Permite registrar ingredientes de una receta', () => {
    const producto = crearElaborado();
    const receta = obtenerColeccion('recetas').find(
        item => item.productoId === producto.id
    );

    assert.equal(receta.insumoId, 1);
    assert.equal(receta.cantidad, 18);
});

test('Rechaza ingredientes duplicados en una receta', () => {
    const producto = crearElaborado();

    assert.throws(() => crearRegistro('recetas', {
        productoId: producto.id,
        insumoId: 1,
        cantidad: 20,
        unidad: 'g',
    }));
});

test('Rechaza cantidades inválidas en las recetas', () => {
    const producto = crearElaborado();

    assert.throws(() => crearRegistro('recetas', {
        productoId: producto.id,
        insumoId: 2,
        cantidad: 0,
        unidad: 'ml',
    }));
});

test('Rechaza recetas para productos empacados', () => {
    const producto = crearEmpacado();

    assert.throws(() => crearRegistro('recetas', {
        productoId: producto.id,
        insumoId: 1,
        cantidad: 18,
        unidad: 'g',
    }));
});

test('Impide eliminar insumos asociados a recetas', () => {
    crearElaborado();

    assert.throws(() => eliminarRegistro('insumos', 1));
});

test('Impide eliminar productos asociados a recetas', () => {
    const producto = crearElaborado();

    assert.throws(() =>
        eliminarRegistro('productos', producto.id)
    );
});

// MOVIMIENTOS POR COMPRAS

function compraPrueba() {
    return {
        id: 100,
        sucursalId: 1,
        detalles: [{
            insumoId: 1,
            cantidadPaquete: 5,
            unidadesPaquete: 10,
        }],
    };
}

test('Una compra incrementa las existencias del insumo', () => {
    const inicial = buscarInsumo(1).quantity;

    registrarEntradaCompra(compraPrueba());

    assert.equal(buscarInsumo(1).quantity, inicial + 50);
});

test('Una compra duplicada no incrementa nuevamente el stock', () => {
    const inicial = buscarInsumo(1).quantity;

    registrarEntradaCompra(compraPrueba());
    registrarEntradaCompra(compraPrueba());

    assert.equal(buscarInsumo(1).quantity, inicial + 50);
});

// MOVIMIENTOS POR VENTAS

test('Una venta descuenta los ingredientes de la receta', () => {
    const producto = crearElaborado();
    const inicial = buscarInsumo(1).quantity;

    registrarSalidaVenta([
        { productoId: producto.id, cantidad: 2 },
    ], 1, 200);

    assert.equal(buscarInsumo(1).quantity, inicial - 36);
});

test('Una venta descuenta unidades de productos empacados', () => {
    const producto = crearEmpacado();

    registrarSalidaVenta([
        { productoId: producto.id, cantidad: 2 },
    ], 1, 201);

    assert.equal(buscarProducto(producto.id).stock, 8);
});

test('Una venta duplicada no descuenta nuevamente el stock', () => {
    const producto = crearEmpacado();
    const detalles = [{ productoId: producto.id, cantidad: 2 }];

    registrarSalidaVenta(detalles, 1, 202);
    registrarSalidaVenta(detalles, 1, 202);

    assert.equal(buscarProducto(producto.id).stock, 8);
});

test('Permite ventas mixtas de elaborados y empacados', () => {
    const elaborado = crearElaborado();
    const empacado = crearEmpacado();
    const inicial = buscarInsumo(1).quantity;

    registrarSalidaVenta([
        { productoId: elaborado.id, cantidad: 2 },
        { productoId: empacado.id, cantidad: 3 },
    ], 1, 203);

    assert.equal(buscarInsumo(1).quantity, inicial - 36);
    assert.equal(buscarProducto(empacado.id).stock, 7);
});

test('Rechaza ventas con stock insuficiente', () => {
    const producto = crearEmpacado();

    assert.throws(() => registrarSalidaVenta([
        { productoId: producto.id, cantidad: 11 },
    ], 1, 204));

    assert.equal(buscarProducto(producto.id).stock, 10);
});

test('Una venta fallida no modifica parcialmente el inventario', () => {
    const elaborado = crearElaborado();
    const empacado = crearEmpacado();
    const inicial = buscarInsumo(1).quantity;

    assert.throws(() => registrarSalidaVenta([
        { productoId: empacado.id, cantidad: 2 },
        { productoId: elaborado.id, cantidad: 1000 },
    ], 1, 205));

    assert.equal(buscarInsumo(1).quantity, inicial);
    assert.equal(buscarProducto(empacado.id).stock, 10);
});

test('Rechaza ventas de productos inactivos', () => {
    const producto = crearEmpacado();

    actualizarRegistro('productos', producto.id, { activo: false });

    assert.throws(() => registrarSalidaVenta([
        { productoId: producto.id, cantidad: 1 },
    ], 1, 206));
});

test('Rechaza cantidades decimales en las ventas', () => {
    const producto = crearEmpacado();

    assert.throws(() => registrarSalidaVenta([
        { productoId: producto.id, cantidad: 1.5 },
    ], 1, 207));
});

test('Rechaza movimientos en sucursales inexistentes', () => {
    const producto = crearEmpacado();

    assert.throws(() => registrarSalidaVenta([
        { productoId: producto.id, cantidad: 1 },
    ], 999, 208));
});

// CONDICIONES DE ALERTAS DE STOCK

test('Identifica insumos con existencias inferiores al mínimo', () => {
    actualizarRegistro('insumos', 2, { quantity: 250 });

    const alertas = obtenerColeccion('insumos').filter(
        insumo => insumo.quantity <= insumo.minimumQuantity
    );

    assert.ok(alertas.some(insumo => insumo.id === 2));
});

test('Identifica insumos con existencias iguales al mínimo', () => {
    const minimo = buscarInsumo(2).minimumQuantity;

    actualizarRegistro('insumos', 2, { quantity: minimo });

    const alertas = obtenerColeccion('insumos').filter(
        insumo => insumo.quantity <= insumo.minimumQuantity
    );

    assert.ok(alertas.some(insumo => insumo.id === 2));
});

test('Identifica insumos agotados', () => {
    actualizarRegistro('insumos', 2, { quantity: 0 });

    assert.equal(buscarInsumo(2).quantity, 0);
});

// NOTIFICACIONES DEL SERVICIO

test('El servicio emite una notificación de cambio de inventario', async () => {
    const ventanaOriginal = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const ventana = new EventTarget();

    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: ventana,
    });

    try {
        const {
            EVENTO_INVENTARIO,
            notificarCambioInventario,
        } = await import('../src/api/inventario.js');

        let notificaciones = 0;

        ventana.addEventListener(EVENTO_INVENTARIO, () => {
            notificaciones++;
        });

        notificarCambioInventario();

        assert.equal(notificaciones, 1);
    } finally {
        if (ventanaOriginal) {
            Object.defineProperty(globalThis, 'window', ventanaOriginal);
        } else {
            delete globalThis.window;
        }
    }
});