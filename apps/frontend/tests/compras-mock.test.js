import { test, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";

const almacenamiento = new Map();

let falloAlGuardar = false;

Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (clave) => almacenamiento.get(clave) ?? null,

    setItem: (clave, valor) => {
      if (falloAlGuardar) {
        throw new Error("Error simulado de almacenamiento.");
      }

      almacenamiento.set(clave, String(valor));
    },

    removeItem: (clave) => almacenamiento.delete(clave),

    clear: () => almacenamiento.clear(),
  },
});

beforeEach(() => {
  almacenamiento.clear();
  falloAlGuardar = false;
});
mock.module("../src/api/mode.js", {
  exports: {
    modoDemostracion: true,
    usarMock: () => true,
    seleccionarApi: (real, simulado) => async (...args) =>
      simulado(...args),
  },
});

const {
  crearCompra,
  listarCompras,
  crearProveedor,
  listarProveedores,
  actualizarProveedor,
} = await import("../src/api/compras.js");

const { obtenerColeccion } = await import(
  "../src/mocks/inventarioStore.js"
);
async function generarCompra(cambios = {}) {
  const proveedores = await listarProveedores();

  const proveedor = proveedores.find((item) => item.activo);

  assert.ok(proveedor, "Debe existir un proveedor activo.");

  return {
    proveedorId: proveedor.id,
    sucursalId: 1,
    numeroFactura: "PRUEBA-MOCK-001",
    fecha: "2026-11-29",
    tipoDocumento: "factura",
    categoria: "gasto",
    condicionPago: "CONTADO",
    fechaLimite: null,
    detalles: [
      {
        insumoId: 1,
        cantidadPaquete: 2,
        unidadesPaquete: 100,
        costoPaquete: 5,
      },
    ],
    ...cambios,
  };
}
test("Conserva el tipo de documento de la compra", async () => {
  const datos = await generarCompra();

  const compra = await crearCompra(datos);

  assert.equal(compra.tipoDocumento, "factura");

  const compras = await listarCompras();
  const guardada = compras.find((item) => item.id === compra.id);

  assert.ok(guardada);
  assert.equal(guardada.tipoDocumento, "factura");
});

test("Conserva la categoría de la compra", async () => {
  const datos = await generarCompra();

  const compra = await crearCompra(datos);

  assert.equal(compra.categoria, "gasto");

  const compras = await listarCompras();
  const guardada = compras.find((item) => item.id === compra.id);

  assert.ok(guardada);
  assert.equal(guardada.categoria, "gasto");
});

test("Rechaza un tipo de documento inválido", async () => {
  const datos = await generarCompra({
    tipoDocumento: "invalido",
  });

  await assert.rejects(
    () => crearCompra(datos),
    /El tipo de documento no es válido/
  );
});

test("Rechaza una categoría de compra inválida", async () => {
  const datos = await generarCompra({
    categoria: "invalida",
  });

  await assert.rejects(
    () => crearCompra(datos),
    /La categoría de compra no es válida/
  );
});
test("Una factura duplicada no incrementa nuevamente el inventario", async () => {
  const datos = await generarCompra();

  const stockInicial = obtenerColeccion("insumos").find(
    (item) => item.id === 1
  ).quantity;

  await crearCompra(datos);

  const stockActualizado = obtenerColeccion("insumos").find(
    (item) => item.id === 1
  ).quantity;

  assert.equal(stockActualizado, stockInicial + 200);

  await assert.rejects(
    () => crearCompra(datos),
    /El número de factura ya está registrado/
  );

  const stockFinal = obtenerColeccion("insumos").find(
    (item) => item.id === 1
  ).quantity;

  assert.equal(stockFinal, stockActualizado);

  const compras = await listarCompras();

  const coincidencias = compras.filter(
    (item) =>
      item.numeroFactura === datos.numeroFactura &&
      item.proveedorId === datos.proveedorId
  );

  assert.equal(coincidencias.length, 1);
});
test("Conserva la compra y el inventario en el almacenamiento", async () => {
  const datos = await generarCompra();

  const stockInicial = obtenerColeccion("insumos").find(
    (item) => item.id === 1
  ).quantity;

  const compra = await crearCompra(datos);

  const datosGuardados = [...almacenamiento.values()].map(
    (valor) => JSON.parse(valor)
  );

  const estadoGuardado = datosGuardados.find(
    (estado) =>
      Array.isArray(estado.compras) &&
      Array.isArray(estado.insumos)
  );

  assert.ok(estadoGuardado);

  const compraGuardada = estadoGuardado.compras.find(
    (item) => item.id === compra.id
  );

  assert.ok(compraGuardada);
  assert.equal(compraGuardada.tipoDocumento, "factura");
  assert.equal(compraGuardada.categoria, "gasto");
  assert.equal(compraGuardada.total, 11.30);

  const insumoGuardado = estadoGuardado.insumos.find(
    (item) => item.id === 1
  );

  assert.equal(insumoGuardado.quantity, stockInicial + 200);
});
test("Una compra fallida no modifica el historial ni el inventario", async () => {
  const datos = await generarCompra();

  const stockInicial = obtenerColeccion("insumos").find(
    (item) => item.id === 1
  ).quantity;

  const comprasIniciales = await listarCompras();

  falloAlGuardar = true;

  try {
    await assert.rejects(
      () => crearCompra(datos),
      /Error simulado de almacenamiento/
    );
  } finally {
    falloAlGuardar = false;
  }

  const stockFinal = obtenerColeccion("insumos").find(
    (item) => item.id === 1
  ).quantity;

  const comprasFinales = await listarCompras();

  assert.equal(stockFinal, stockInicial);
  assert.deepEqual(comprasFinales, comprasIniciales);
});
test("Un proveedor fallido no modifica los datos en memoria", async () => {
  const proveedoresIniciales = await listarProveedores();

  const nuevoProveedor = {
    compania: "Proveedor de prueba",
    nombreContacto: "Contacto de prueba",
    correo: "fallo-almacenamiento@prueba.com",
    telefono: "77778888",
    direccion: "San Salvador",
    activo: true,
  };

  falloAlGuardar = true;

  try {
    await assert.rejects(
      () => crearProveedor(nuevoProveedor),
      /Error simulado de almacenamiento/
    );
  } finally {
    falloAlGuardar = false;
  }

  const proveedoresFinales = await listarProveedores();

  assert.deepEqual(proveedoresFinales, proveedoresIniciales);

  assert.equal(
    proveedoresFinales.some(
      (item) => item.correo === nuevoProveedor.correo
    ),
    false
  );
});