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

test("Valida proveedores al guardar y conserva la edición anterior si falla", async () => {
  const original = (await listarProveedores())[0];
  const datos = { ...original, correo: " Nuevo@example.com " };
  for (const cambio of [
    { compania: "   " },
    { nombreContacto: " " },
    { correo: "invalido@" },
    { telefono: "12A45678" },
    { compania: "x".repeat(51) },
    { direccion: "x".repeat(101) },
  ]) {
    await assert.rejects(crearProveedor({ ...datos, ...cambio }));
  }

  await assert.rejects(crearProveedor({ ...datos, correo: " CAFE@EXAMPLE.COM " }), /correo ya/);
  const actualizado = await actualizarProveedor(original.id, { ...datos, activo: false });
  assert.equal(actualizado.correo, "nuevo@example.com");
  assert.equal(actualizado.activo, false);
  const guardado = almacenamiento.get("origenes-proveedores-v1");
  falloAlGuardar = true;
  await assert.rejects(actualizarProveedor(original.id, { ...datos, activo: true }), /almacenamiento/);
  assert.equal(almacenamiento.get("origenes-proveedores-v1"), guardado);
  assert.deepEqual((await listarProveedores())[0], actualizado);
});

test("Rechaza proveedores guardados dañados y conserva los datos originales", async () => {
  const [proveedor] = await listarProveedores();
  const clave = "origenes-proveedores-v1";
  for (const datos of ["{", JSON.stringify([proveedor, proveedor])]) {
    almacenamiento.set(clave, datos);
    await assert.rejects(listarProveedores(), /datos guardados de proveedores/);
    await assert.rejects(crearProveedor({ ...proveedor, correo: "otro@example.com" }), /datos guardados/);
    assert.equal(almacenamiento.get(clave), datos);
  }
});

test("Rechaza compras inválidas antes de modificar el almacenamiento", async () => {
  const compra = await generarCompra();
  const [detalle] = compra.detalles;
  const casos = [
    { numeroFactura: " " },
    { proveedorId: 99999 },
    { proveedorId: 4 },
    { detalles: [] },
    { detalles: [{ ...detalle, insumoId: 99999 }] },
    { detalles: [detalle, { ...detalle, insumoId: String(detalle.insumoId) }] },
    { fecha: "2026-02-30" },
    { condicionPago: "OTRA" },
    { condicionPago: "CREDITO", fechaLimite: "2026-11-28" },
    ...[-1, 0, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER].map((cantidadPaquete) =>
      ({ detalles: [{ ...detalle, cantidadPaquete }] })),
    ...[0, -1, NaN, Infinity, 1.001, "1e2"].map((costoPaquete) =>
      ({ detalles: [{ ...detalle, costoPaquete }] })),
  ];
  for (const caso of casos) await assert.rejects(crearCompra({ ...compra, ...caso }));
  assert.equal(almacenamiento.size, 0);
});

test("Dos registros concurrentes de la misma factura generan una sola entrada", async () => {
  const compra = await generarCompra();
  const resultados = await Promise.allSettled([
    crearCompra(compra),
    crearCompra({ ...compra, numeroFactura: ` ${compra.numeroFactura.toLowerCase()} ` }),
  ]);
  assert.equal(resultados.filter((resultado) => resultado.status === "fulfilled").length, 1);
  assert.equal(obtenerColeccion("movimientos").length, 1);
  const compras = await listarCompras();
  assert.equal(compras.filter((item) => item.numeroFactura === compra.numeroFactura).length, 1);
});

test("Calcula subtotal, IVA y total en centavos para una compra a crédito", async () => {
  const compra = await generarCompra({
    condicionPago: "CREDITO",
    fechaLimite: "2026-12-01",
    detalles: [
      { insumoId: 1, cantidadPaquete: 3, unidadesPaquete: 7, costoPaquete: 0.10 },
      { insumoId: 2, cantidadPaquete: 2, unidadesPaquete: 3, costoPaquete: 0.04 },
    ],
  });
  const guardada = await crearCompra(compra);
  assert.deepEqual(guardada.detalles.map((detalle) => detalle.subtotal), [0.30, 0.08]);
  assert.equal(guardada.subtotal, 0.38);
  assert.equal(guardada.iva, 0.05);
  assert.equal(guardada.total, 0.43);
  assert.equal(guardada.pagada, false);
});

test("Lee historial antiguo y bloquea identificadores repetidos sin sobrescribirlo", async () => {
  const compra = await generarCompra();
  await crearCompra(compra);
  const [clave, json] = [...almacenamiento.entries()].find(([nombre]) =>
    nombre.startsWith("origenes_inventario_v4_"));
  const estado = JSON.parse(json);
  const { compras } = estado;
  delete estado.compras;
  almacenamiento.set("origenes-compras-v1", JSON.stringify(compras));
  almacenamiento.set(clave, JSON.stringify(estado));
  assert.deepEqual(await listarCompras(), compras);

  const danado = JSON.stringify([...compras, compras.at(-1)]);
  almacenamiento.set("origenes-compras-v1", danado);
  await assert.rejects(listarCompras(), /datos guardados de compras/);
  await assert.rejects(crearCompra({ ...compra, numeroFactura: "OTRA" }), /datos guardados de compras/);
  assert.equal(almacenamiento.get("origenes-compras-v1"), danado);
});
