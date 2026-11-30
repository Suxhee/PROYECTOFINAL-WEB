import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
    listarInsumos, crearInsumo, actualizarInsumo, eliminarInsumo,
    listarProductos, crearProducto, actualizarProducto, eliminarProducto,
    listarRecetas, crearReceta, actualizarReceta, eliminarReceta,
    actualizarInventarioPorCompra, actualizarInventarioPorVenta,
} from '../src/api/inventario.js';

const fetchOriginal = globalThis.fetch;
let peticiones;
let respuesta;

// Simula las respuestas del backend y registra las peticiones HTTP.
beforeEach(() => {
    peticiones = [];
    respuesta = [];

    globalThis.fetch = async (url, opciones = {}) => {
        peticiones.push({
            url: String(url),
            metodo: opciones.method ?? 'GET',
            datos: opciones.body ? JSON.parse(opciones.body) : undefined,
        });

        return new Response(JSON.stringify(respuesta), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    };
});

afterEach(() => {
    globalThis.fetch = fetchOriginal;
});

// Comprueba la ruta y el método de la última petición.
function verificarPeticion(metodo, ruta) {
    const peticion = peticiones.at(-1);

    assert.ok(peticion);
    assert.equal(peticion.metodo, metodo);
    assert.ok(peticion.url.endsWith(ruta));

    return peticion;
}

const insumo = {
    name: 'Café',
    quantity: 180,
    minimumQuantity: 50,
    unit: 'g',
    branchId: 1,
};

const producto = {
    nombre: 'Cappuccino',
    precio: 3,
    categoria: 'Cafés',
    tipo: 'elaborado',
    activo: true,
};

const receta = {
    productoId: 2,
    insumoId: 1,
    cantidad: 18,
    unidad: 'g',
};

// SERVICIOS DE INSUMOS

test('Consulta y normaliza los insumos del backend', async () => {
    respuesta = [{
        id: 1,
        ingredientName: 'Café',
        quantity: '180.000',
        minimumQuantity: '50.000',
        unit: 'g',
        branchId: 1,
    }];

    const datos = await listarInsumos();

    verificarPeticion('GET', '/inventory');
    assert.equal(datos[0].name, 'Café');
    assert.equal(datos[0].quantity, 180);
    assert.equal(datos[0].minimumQuantity, 50);
});

test('Envía correctamente un nuevo insumo', async () => {
    await crearInsumo(insumo);

    const peticion = verificarPeticion('POST', '/inventory');
    assert.deepEqual(peticion.datos, {
        name: 'Café',
        unit: 'g',
        stock: 180,
        minStock: 50,
    });
});

test('Envía la actualización de un insumo', async () => {
    await actualizarInsumo(1, {
        name: 'Café',
        minimumQuantity: 50,
        unit: 'g',
    });

    const peticion = verificarPeticion('PUT', '/inventory/1');
    assert.deepEqual(peticion.datos, {
        name: 'Café',
        unit: 'g',
        minStock: 50,
    });
});

test('Solicita la eliminación de un insumo', async () => {
    await eliminarInsumo(1);
    verificarPeticion('DELETE', '/inventory/1');
});

// SERVICIOS DE PRODUCTOS

test('Consulta y normaliza los productos del backend', async () => {
    respuesta = {
        data: [{
            id: 2,
            name: 'Cappuccino',
            price: '3.00',
            category: 'Cafés',
            type: 'elaborado',
            active: true,
        }],
    };

    const datos = await listarProductos();

    verificarPeticion('GET', '/recipes/products');
    assert.equal(datos[0].nombre, 'Cappuccino');
    assert.equal(datos[0].precio, 3);
    assert.equal(datos[0].categoria, 'Cafés');
    assert.equal(datos[0].tipo, 'elaborado');
    assert.equal(datos[0].activo, true);
});

test('Adapta los productos de reventa al tipo empaquetado del frontend', async () => {
    respuesta = {
        data: [{
            id: 3,
            name: 'Agua',
            price: '1.00',
            category: 'Bebidas',
            type: 'reventa',
            inventoryItemId: 8,
            active: true,
        }],
    };

    const [dato] = await listarProductos();

    assert.equal(dato.tipo, 'empacado');
    assert.equal(dato.inventoryItemId, 8);
});

test('Transforma los datos al registrar un producto', async () => {
    await crearProducto(producto);

    const peticion = verificarPeticion('POST', '/recipes/products');

    assert.deepEqual(peticion.datos, {
        name: 'Cappuccino',
        price: 3,
        category: 'Cafés',
        type: 'elaborado',
        active: true,
    });
});

test('Envía la actualización de un producto', async () => {
    await actualizarProducto(2, { ...producto, precio: 4 });

    const peticion = verificarPeticion('PUT', '/recipes/products/2');
    assert.equal(peticion.datos.price, 4);
});

test('Solicita la eliminación de un producto', async () => {
    await eliminarProducto(2);
    verificarPeticion('DELETE', '/recipes/products/2');
});

// SERVICIOS DE RECETAS

test('Consulta y normaliza las recetas del backend', async () => {
    respuesta = [{
        id: 1,
        productId: 2,
        inventoryId: 1,
        quantity: '18.000',
        unit: 'g',
    }];

    const datos = await listarRecetas();

    verificarPeticion('GET', '/recipes');
    assert.equal(datos[0].productoId, 2);
    assert.equal(datos[0].insumoId, 1);
    assert.equal(datos[0].cantidad, 18);
    assert.equal(datos[0].unidad, 'g');
});

test('Transforma los datos al registrar una receta', async () => {
    await crearReceta(receta);

    const peticion = verificarPeticion('POST', '/recipes');

    assert.deepEqual(peticion.datos, {
        productId: 2,
        items: [{ inventoryItemId: 1, quantity: 18 }],
    });
});

test('Envía la actualización de una receta', async () => {
    respuesta = {
        id: 1,
        productId: 2,
        notes: 'Receta',
        items: [{ inventoryItemId: 1, quantity: 18 }],
    };
    await actualizarReceta('1:1', { ...receta, cantidad: 20 });

    const peticion = verificarPeticion('PUT', '/recipes/1');
    assert.deepEqual(peticion.datos, {
        notes: 'Receta',
        items: [{ inventoryItemId: 1, quantity: 20 }],
    });
});

test('Solicita la eliminación de una receta', async () => {
    respuesta = {
        id: 1,
        productId: 2,
        items: [{ inventoryItemId: 1, quantity: 18 }],
    };
    await eliminarReceta('1:1');
    verificarPeticion('DELETE', '/recipes/1');
});

test('Añade ingredientes a la receta del producto sin reemplazar los existentes', async () => {
    respuesta = [{
        id: 1,
        productId: 2,
        items: [{ inventoryItemId: 7, quantity: 10 }],
    }];
    await crearReceta({ ...receta, insumoId: 1 });

    const peticion = verificarPeticion('PUT', '/recipes/1');
    assert.deepEqual(peticion.datos.items, [
        { inventoryItemId: 7, quantity: 10 },
        { inventoryItemId: 1, quantity: 18 },
    ]);
});

// VALIDACIONES DE RESPUESTAS

test('Rechaza respuestas que no contienen una lista válida', async () => {
    respuesta = { mensaje: 'Respuesta incorrecta' };

    await assert.rejects(() => listarInsumos(), /lista válida/);
});

test('Rechaza cantidades inválidas recibidas del backend', async () => {
    respuesta = [{ ...insumo, quantity: -10 }];

    await assert.rejects(() => listarInsumos(), /quantity/);
});

test('Propaga los errores HTTP sin recurrir a los mocks', async () => {
    globalThis.fetch = async () => new Response(
        JSON.stringify({ message: 'Servicio no disponible' }),
        {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
        }
    );

    await assert.rejects(() => listarInsumos());
});

// RESPONSABILIDAD DEL BACKEND SOBRE LAS EXISTENCIAS
test('No duplica movimientos de stock por compras o ventas', async () => {
    await actualizarInventarioPorCompra({});
    await actualizarInventarioPorVenta([], 1);

    assert.equal(peticiones.length, 0);
});