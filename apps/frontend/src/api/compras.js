import {
  extraerDatos,
  extraerLista,
  normalizarProveedor,
  prepararProveedor,
  prepararCompra,
  normalizarCompra,
} from "./comprasAdaptadores.js";
import { get, post, put } from "./client.js";
import { mockProveedores } from "../mocks/proveedores.js";
import { actualizarInventarioPorCompra } from "./inventario.js";
import { modoDemostracion } from "./mode.js";
import { cargarDatos, guardarDatos } from "../mocks/comprasStore.js";
import { obtenerColeccion } from "../mocks/inventarioStore.js";

const USE_MOCK = modoDemostracion;

const CLAVE_PROVEEDORES = "origenes-proveedores-v1";

let proveedores = USE_MOCK
  ? cargarDatos(CLAVE_PROVEEDORES, mockProveedores)
  : [];

let registrosCompras = [];

const esperar = () => new Promise((resolve) => setTimeout(resolve, 300));

// Servicios de compras
// Listar compras
export const listarCompras = async ({ incluirDetalles = false } = {}) => {
  if (USE_MOCK) {
    await esperar();

    registrosCompras = obtenerColeccion("compras");

    return registrosCompras.map((compra) => ({
      ...compra,
      detalles: compra.detalles.map((detalle) => ({
        ...detalle,
      })),
    }));
  }

  const compras = [];
  let pagina = 1;
  let totalPaginas = 1;

  do {
    const respuesta = await get(`/purchases?page=${pagina}&limit=100`);

    compras.push(...extraerLista(respuesta));

    totalPaginas = Number(respuesta.pagination?.pages);

    if (!Number.isSafeInteger(totalPaginas) || totalPaginas < 0) {
      throw new Error("La paginación del servidor no es válida.");
    }

    pagina++;
  } while (pagina <= totalPaginas);

  if (!incluirDetalles) {
    return compras.map(normalizarCompra);
  }

  const comprasCompletas = [];

  for (let i = 0; i < compras.length; i += 10) {
    const grupo = compras.slice(i, i + 10);

    const detalles = await Promise.all(
      grupo.map(async (compra) => {
        const respuesta = await get(`/purchases/${compra.id}`);

        return normalizarCompra(extraerDatos(respuesta));
      }),
    );

    comprasCompletas.push(...detalles);
  }

  return comprasCompletas;
};

// Registrar compra
export const crearCompra = async (compra) => {
  if (USE_MOCK) {
    await esperar();

    registrosCompras = obtenerColeccion("compras");

    const proveedor = proveedores.find(
      (item) => item.id === Number(compra.proveedorId) && item.activo,
    );

    if (!proveedor) {
      throw new Error("El proveedor no existe o está inactivo.");
    }

    const numeroFactura = compra.numeroFactura.trim();
    const tipoDocumento = compra.tipoDocumento ?? "ccf";
    const categoria = compra.categoria ?? "costo";

    if (!["factura", "ccf"].includes(tipoDocumento)) {
      throw new Error("El tipo de documento no es válido.");
    }

    if (!["costo", "gasto"].includes(categoria)) {
      throw new Error("La categoría de compra no es válida.");
    }

    const facturaDuplicada = registrosCompras.some(
      (item) =>
        item.proveedorId === proveedor.id &&
        item.numeroFactura.toUpperCase() === numeroFactura.toUpperCase(),
    );

    if (facturaDuplicada) {
      throw new Error(
        "El número de factura ya está registrado para este proveedor.",
      );
    }

    const detalles = compra.detalles.map((detalle) => ({
      insumoId: Number(detalle.insumoId),
      cantidadPaquete: Number(detalle.cantidadPaquete),
      unidadesPaquete: Number(detalle.unidadesPaquete),
      costoPaquete: Number(detalle.costoPaquete),
      subtotal:
        Math.round(
          Number(detalle.cantidadPaquete) * Number(detalle.costoPaquete) * 100,
        ) / 100,
    }));

    const subtotal =
      Math.round(
        detalles.reduce(
          (acumulado, detalle) => acumulado + detalle.subtotal,
          0,
        ) * 100,
      ) / 100;

    const iva = Math.round(subtotal * 0.13 * 100) / 100;

    const total = Math.round((subtotal + iva) * 100) / 100;

    const nuevaCompra = {
      id: Math.max(Date.now(), ...registrosCompras.map((item) => item.id + 1)),
      proveedorId: proveedor.id,
      proveedor: proveedor.compania,
      sucursalId: Number(compra.sucursalId),
      numeroFactura,
      fecha: compra.fecha,
      tipoDocumento,
      categoria,
      condicionPago: compra.condicionPago,
      fechaLimite:
        compra.condicionPago === "CREDITO" ? compra.fechaLimite : null,
      estado: "REGISTRADA",
      subtotal,
      iva,
      total,
      pagada: compra.condicionPago === "CONTADO",
      detalles,
    };

    await actualizarInventarioPorCompra(nuevaCompra, true);

    registrosCompras = obtenerColeccion("compras");

    return {
      ...nuevaCompra,
      detalles: nuevaCompra.detalles.map((detalle) => ({ ...detalle })),
    };
  }

  const respuesta = await post("/purchases", prepararCompra(compra));

  const compraRegistrada = normalizarCompra(extraerDatos(respuesta));

  await actualizarInventarioPorCompra(compraRegistrada);

  return compraRegistrada;
};

// Listar proveedores
export const listarProveedores = async () => {
  if (USE_MOCK) {
    await esperar();

    return proveedores.map((proveedor) => ({
      ...proveedor,
    }));
  }

  const [activos, inactivos] = await Promise.all([
    get("/purchases/suppliers?active=true"),
    get("/purchases/suppliers?active=false"),
  ]);

  return [...extraerLista(activos), ...extraerLista(inactivos)]
    .map(normalizarProveedor)
    .sort((a, b) => a.compania.localeCompare(b.compania, "es"));
};

// Registrar proveedor
export const crearProveedor = async (proveedor) => {
  if (USE_MOCK) {
    await esperar();

    const correo = proveedor.correo.trim().toLowerCase();

    const existeCorreo = proveedores.some(
      (item) => item.correo.toLowerCase() === correo,
    );

    if (existeCorreo) {
      throw new Error("El correo ya está registrado.");
    }

    const nuevoProveedor = {
      ...proveedor,
      id: Math.max(Date.now(), ...proveedores.map((item) => item.id + 1)),
      correo,
      activo: proveedor.activo ?? true,
    };

    const proveedoresActualizados = [...proveedores, nuevoProveedor];

    guardarDatos(CLAVE_PROVEEDORES, proveedoresActualizados);

    proveedores = proveedoresActualizados;

    return { ...nuevoProveedor };
  }

  const respuesta = await post(
    "/purchases/suppliers",
    prepararProveedor(proveedor),
  );

  return normalizarProveedor(extraerDatos(respuesta));
};

// Actualizar proveedor
export const actualizarProveedor = async (id, proveedor) => {
  if (USE_MOCK) {
    await esperar();

    const existeProveedor = proveedores.some((item) => item.id === id);

    if (!existeProveedor) {
      throw new Error("Proveedor no encontrado.");
    }

    const correo = proveedor.correo.trim().toLowerCase();

    const existeCorreo = proveedores.some(
      (item) => item.id !== id && item.correo.toLowerCase() === correo,
    );

    if (existeCorreo) {
      throw new Error("El correo ya está registrado.");
    }

    const proveedoresActualizados = proveedores.map((item) =>
      item.id === id ? { ...item, ...proveedor, id, correo } : item,
    );

    guardarDatos(CLAVE_PROVEEDORES, proveedoresActualizados);

    proveedores = proveedoresActualizados;

    return {
      ...proveedores.find((item) => item.id === id),
    };
  }

  const respuesta = await put(
    `/purchases/suppliers/${id}`,
    prepararProveedor(proveedor),
  );

  return normalizarProveedor(extraerDatos(respuesta));
};
export const listarCuentasPorPagar = async () => {
  if (USE_MOCK) {
    const compras = await listarCompras();

    return compras.filter(
      (compra) => compra.condicionPago === "CREDITO" && !compra.pagada,
    );
  }

  const respuesta = await get("/purchases/payables");

  return extraerLista(respuesta).map(normalizarCompra);
};
