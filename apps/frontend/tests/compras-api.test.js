import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  listarProveedores,
  crearProveedor,
  actualizarProveedor,
  listarCompras,
  crearCompra,
  listarCuentasPorPagar,
  pagarCompra,
} from '../src/api/compras.js';

import {
  iniciarSesion,
  cerrarSesion,
  obtenerUsuarioActual,
} from '../src/api/auth.js';

import { get, patch } from '../src/api/client.js';

const fetchOriginal = globalThis.fetch;
const storageOriginal = Object.getOwnPropertyDescriptor(
  globalThis,
  'sessionStorage'
);
const windowOriginal = Object.getOwnPropertyDescriptor(globalThis, 'window');

let peticiones;
let respuestas;

beforeEach(() => {
  peticiones = [];
  respuestas = [];

  const almacenamiento = new Map();

  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (clave) => almacenamiento.get(clave) ?? null,
      setItem: (clave, valor) =>
        almacenamiento.set(clave, valor),
      removeItem: (clave) => almacenamiento.delete(clave),
    },
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: new EventTarget(),
  });

  globalThis.fetch = async (url, opciones = {}) => {
    peticiones.push({
      url: String(url),
      metodo: opciones.method ?? 'GET',
      headers: opciones.headers,
      datos: opciones.body
        ? JSON.parse(opciones.body)
        : undefined,
    });

    const respuesta = respuestas.shift();

    if (!respuesta) {
      throw new Error('Petición HTTP inesperada.');
    }

    return new Response(JSON.stringify(respuesta.datos), {
      status: respuesta.status ?? 200,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  };
});

afterEach(() => {
  globalThis.fetch = fetchOriginal;

  if (storageOriginal) {
    Object.defineProperty(
      globalThis,
      'sessionStorage',
      storageOriginal
    );
  } else {
    delete globalThis.sessionStorage;
  }

  if (windowOriginal) {
    Object.defineProperty(globalThis, 'window', windowOriginal);
  } else {
    delete globalThis.window;
  }
});

function responder(datos, status = 200) {
  respuestas.push({ datos, status });
}

function verificarPeticion(indice, metodo, ruta) {
  const peticion = peticiones[indice];

  assert.ok(peticion);
  assert.equal(peticion.metodo, metodo);
  assert.ok(peticion.url.endsWith(ruta));

  return peticion;
}

test('Propaga estados HTTP y fallos de conexión sin reintentar', async () => {
  for (const codigo of [400, 401, 403, 404, 409, 500, 503]) {
    responder({}, codigo);
    await assert.rejects(listarCompras(), new RegExp(`HTTP ${codigo}`));
  }
  assert.equal(peticiones.length, 7);
  await assert.rejects(listarCompras(), /comunicación con el servidor/);
  assert.equal(peticiones.length, 8);
});

test('Rechaza JSON inválido en una respuesta HTTP', async () => {
  globalThis.fetch = async () => new Response('{', {
    headers: { 'Content-Type': 'application/json' },
  });
  await assert.rejects(listarCompras(), /interpretar la respuesta/);
});

const proveedorBackend = {
  id: 1,
  name: 'Proveedor de café',
  email: 'cafe@example.com',
  phone: '77778888',
  active: true,
};

const proveedorFrontend = {
  compania: 'Proveedor de café',
  nombreContacto: 'Contacto principal',
  correo: 'cafe@example.com',
  telefono: '77778888',
  direccion: 'San Salvador',
  activo: true,
};

const compraBackend = {
  id: 1,
  supplierId: 1,
  supplier: proveedorBackend,
  documentNumber: 'FAC-001',
  documentType: 'ccf',
  category: 'costo',
  date: '2026-11-28',
  paymentCondition: 'credito',
  paymentStatus: 'pendiente',
  dueDate: '2026-12-28',
  subtotal: 40,
  iva: 5.20,
  total: 45.20,
  items: [
    {
      inventoryItemId: 1,
      quantityPackages: 5,
      unitsPerPackage: 100,
      packageCost: 8,
      quantity: 500,
      unitCost: 0.08,
      lineTotal: 40,
    },
  ],
};

test('Rechaza páginas que repiten compras antes de pedir sus detalles', async () => {
  const pagina = { success: true, data: [compraBackend], pagination: { pages: 2 } };
  responder(pagina);
  responder(pagina);
  await assert.rejects(listarCompras({ incluirDetalles: true }), /repetidas/);
  assert.equal(peticiones.length, 2);
});

test('Rechaza importes no numéricos en el historial', async () => {
  responder({
    success: true,
    data: [{ ...compraBackend, total: 'Infinity' }],
    pagination: { pages: 1 },
  });
  await assert.rejects(listarCompras(), /compra inválida/);
});

const compraFrontend = {
  proveedorId: 1,
  sucursalId: 1,
  numeroFactura: 'FAC-001',
  fecha: '2026-11-28',
  condicionPago: 'CREDITO',
  fechaLimite: '2026-12-28',
  detalles: [
    {
      insumoId: 1,
      cantidadPaquete: 5,
      unidadesPaquete: 100,
      costoPaquete: 8,
    },
  ],
};

test('Consulta proveedores activos e inactivos', async () => {
  responder({
    success: true,
    data: [proveedorBackend],
  });

  responder({
    success: true,
    data: [
      {
        ...proveedorBackend,
        id: 2,
        name: 'Proveedor inactivo',
        active: false,
      },
    ],
  });

  const datos = await listarProveedores();

  verificarPeticion(
    0,
    'GET',
    '/purchases/suppliers?active=true'
  );

  verificarPeticion(
    1,
    'GET',
    '/purchases/suppliers?active=false'
  );

  assert.equal(datos.length, 2);
  assert.equal(datos.filter((p) => p.activo).length, 1);
});

test('Envía correctamente un nuevo proveedor', async () => {
  responder({
    success: true,
    data: proveedorBackend,
  }, 201);

  const resultado = await crearProveedor(proveedorFrontend);

  const peticion = verificarPeticion(
    0,
    'POST',
    '/purchases/suppliers'
  );

  assert.equal(peticion.datos.name, 'Proveedor de café');
  assert.equal(peticion.datos.email, 'cafe@example.com');
  assert.equal(resultado.id, 1);
});

test('Actualiza correctamente un proveedor', async () => {
  responder({
    success: true,
    data: {
      ...proveedorBackend,
      active: false,
    },
  });

  const resultado = await actualizarProveedor(1, {
    ...proveedorFrontend,
    activo: false,
  });

  const peticion = verificarPeticion(
    0,
    'PUT',
    '/purchases/suppliers/1'
  );

  assert.equal(peticion.datos.active, false);
  assert.equal(resultado.activo, false);
});

test('Recupera todas las páginas del historial', async () => {
  responder({
    success: true,
    data: [compraBackend],
    pagination: { pages: 2 },
  });

  responder({
    success: true,
    data: [{ ...compraBackend, id: 2 }],
    pagination: { pages: 2 },
  });

  const compras = await listarCompras();

  verificarPeticion(
    0,
    'GET',
    '/purchases?page=1&limit=100'
  );

  verificarPeticion(
    1,
    'GET',
    '/purchases?page=2&limit=100'
  );

  assert.equal(compras.length, 2);
});

test('Consulta los detalles históricos de las compras', async () => {
  responder({
    success: true,
    data: [{ ...compraBackend, items: undefined }],
    pagination: { pages: 1 },
  });

  responder({
    success: true,
    data: compraBackend,
  });

  const compras = await listarCompras({
    incluirDetalles: true,
  });

  verificarPeticion(1, 'GET', '/purchases/1');

  assert.equal(compras[0].detalles.length, 1);
  assert.equal(compras[0].detalles[0].costoPaquete, 8);
});

test('Acepta un historial vacío', async () => {
  responder({
    success: true,
    data: [],
    pagination: { pages: 0 },
  });

  assert.deepEqual(await listarCompras(), []);
  assert.equal(peticiones.length, 1);
});

test('Rechaza una paginación inválida', async () => {
  responder({
    success: true,
    data: [],
    pagination: { pages: -1 },
  });

  await assert.rejects(
    () => listarCompras(),
    /paginación/
  );
});

test('Registra una compra sin duplicar movimientos de inventario', async () => {
  responder({
    success: true,
    data: compraBackend,
  }, 201);

  const resultado = await crearCompra(compraFrontend);

  const peticion = verificarPeticion(
    0,
    'POST',
    '/purchases'
  );

  assert.equal(peticion.datos.creditDays, 30);
  assert.equal(peticion.datos.items[0].quantityPackages, 5);
  assert.equal(peticion.datos.items[0].unitsPerPackage, 100);
  assert.equal(peticion.datos.items[0].packageCost, 8);
  assert.equal(resultado.total, 45.20);
  assert.equal(peticiones.length, 1);
});

test('Consulta las cuentas por pagar', async () => {
  responder({
    success: true,
    data: [compraBackend],
    summary: {
      count: 1,
      totalPending: 45.20,
      totalOverdue: 0,
    },
  });

  const cuentas = await listarCuentasPorPagar();

  verificarPeticion(0, 'GET', '/purchases/payables');

  assert.equal(cuentas.length, 1);
  assert.equal(cuentas[0].pagada, false);
});

test('Registra el pago del saldo de una compra', async () => {
  responder({
    success: true,
    data: {
      ...compraBackend,
      paymentStatus: 'pagada',
      balanceDue: 0,
    },
  });

  const compra = await pagarCompra(1, { metodoPago: 'transferencia', monto: 45.20 });
  const peticion = verificarPeticion(0, 'PATCH', '/purchases/1/pay');

  assert.deepEqual(peticion.datos, { paymentMethod: 'transferencia', amount: 45.2 });
  assert.equal(compra.pagada, true);
  assert.equal(compra.saldoPendiente, 0);
});

test('Propaga errores HTTP sin recurrir a los mocks', async () => {
  responder({
    success: false,
    message: 'Servicio no disponible',
  }, 503);

  await assert.rejects(
    () => listarCuentasPorPagar(),
    /Servicio no disponible/
  );
});

test('Propaga el error de factura duplicada', async () => {
  responder({
    success: false,
    message: 'La factura ya está registrada',
  }, 409);

  await assert.rejects(
    () => crearCompra(compraFrontend),
    /factura ya está registrada/
  );
});

test('Inicia sesión y envía el token de autenticación', async () => {
  responder({
    success: true,
    data: {
      user: { id: 1, role: 'admin' },
      token: 'token-de-prueba',
    },
  });

  const usuario = await iniciarSesion(
    'admin@example.com',
    'clave-prueba'
  );

  verificarPeticion(0, 'POST', '/auth/login');

  assert.equal(usuario.role, 'admin');

  responder({
    success: true,
    data: [],
  });

  await listarCuentasPorPagar();

  assert.equal(
    peticiones[1].headers.Authorization,
    'Bearer token-de-prueba'
  );
});

test('Elimina la sesión al cerrar sesión', async () => {
  responder({
    success: true,
    data: {
      user: { id: 1, role: 'admin' },
      token: 'token-de-prueba',
    },
  });

  await iniciarSesion(
    'admin@example.com',
    'clave-prueba'
  );

  responder({ success: true, data: null });
  await cerrarSesion();
  assert.equal(peticiones[1].url, "/api/auth/logout");
  assert.equal(peticiones[1].headers.Authorization, "Bearer token-de-prueba");

  assert.equal(obtenerUsuarioActual(), null);

  responder({ success: true, data: [] });

  await get('/purchases/payables');

  assert.equal(
    peticiones[2].headers.Authorization,
    undefined
  );
});

test('El cliente HTTP permite realizar peticiones PATCH', async () => {
  responder({
    success: true,
    data: { id: 1 },
  });

  await patch('/purchases/1/pay', {
    paymentMethod: 'efectivo',
  });

  const peticion = verificarPeticion(
    0,
    'PATCH',
    '/purchases/1/pay'
  );

  assert.equal(
    peticion.datos.paymentMethod,
    'efectivo'
  );
});
