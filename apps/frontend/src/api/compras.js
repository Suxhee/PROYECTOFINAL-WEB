import {
  extraerDatos,
  extraerLista,
  normalizarProveedor,
  prepararProveedor,
  prepararCompra,
  normalizarCompra,
} from "./comprasAdaptadores.js";
import { get, patch, post, put } from "./client.js";
import { mockProveedores } from "../mocks/proveedores.js";
import { actualizarInventarioPorCompra } from "./inventario.js";
import { modoDemostracion } from "./mode.js";
import { cargarDatos, guardarDatos } from "../mocks/comprasStore.js";
import {
  calcularSubtotalCentavos,
  calcularTotalesCompra,
  esIdCompraValido,
  limpiarProveedor,
  validarDatosCompra,
  validarProveedor,
} from "../utils/validacionesCompras.js";
import { obtenerColeccion } from "../mocks/inventarioStore.js";

const USE_MOCK = modoDemostracion;

const CLAVE_PROVEEDORES = "origenes-proveedores-v1";

function leerProveedores() {
  const registros = cargarDatos(CLAVE_PROVEEDORES, mockProveedores);
  if (registros.some((item) => !esIdCompraValido(item?.id) ||
    typeof item.compania !== "string" || typeof item.correo !== "string" ||
    typeof item.activo !== "boolean") ||
    new Set(registros.map((item) => Number(item.id))).size !== registros.length) {
    throw new Error("Los datos guardados de proveedores no son válidos.");
  }
  return registros;
}

function comprobarProveedor(proveedor) {
  const errores = validarProveedor(proveedor);
  if (Object.keys(errores).length) throw new Error(Object.values(errores).join(" "));
  return limpiarProveedor(proveedor);
}

const esperar = () => new Promise((resolve) => setTimeout(resolve, 300));

// Servicios de compras
// Listar compras
export const listarCompras = async ({ incluirDetalles = false } = {}) => {
  if (USE_MOCK) {
    await esperar();

    const registrosCompras = obtenerColeccion("compras");

    return registrosCompras.map((compra) => ({
      ...compra,
      detalles: (compra.detalles ?? []).map((detalle) => ({
        ...detalle,
      })),
    }));
  }

  const compras = [];
  let pagina = 1;
  let totalPaginas = 1;
  const ids = new Set();

  do {
    const respuesta = await get(`/purchases?page=${pagina}&limit=100`);

    const lista = extraerLista(respuesta);
    const valorPaginas = respuesta.pagination?.pages;
    const paginas = valorPaginas === 0 || valorPaginas === "0"
      ? 0
      : esIdCompraValido(valorPaginas) ? Number(valorPaginas) : NaN;
    if (!Number.isSafeInteger(paginas) || paginas < 0 ||
      (pagina > 1 && paginas !== totalPaginas) ||
      (lista.length === 0 && paginas > 0 && pagina < paginas) ||
      (paginas === 0 && lista.length > 0)) {
      throw new Error("La paginación del servidor no es válida.");
    }

    for (const compra of lista) {
      const id = Number(compra?.id);
      if (!esIdCompraValido(compra?.id) || ids.has(id)) {
        throw new Error("La paginación contiene compras inválidas o repetidas.");
      }
      ids.add(id);
      compras.push(compra);
    }
    totalPaginas = paginas;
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
    validarDatosCompra(compra);
    await esperar();

    const registrosCompras = obtenerColeccion("compras");

    const proveedor = leerProveedores().find(
      (item) => Number(item.id) === Number(compra.proveedorId) && item.activo,
    );

    if (!proveedor) {
      throw new Error("El proveedor no existe o está inactivo.");
    }

    const numeroFactura = compra.numeroFactura.trim();
    const tipoDocumento = compra.tipoDocumento ?? "ccf";
    const categoria = compra.categoria ?? "costo";

    const facturaDuplicada = registrosCompras.some(
      (item) =>
        Number(item.proveedorId) === Number(proveedor.id) &&
        item.numeroFactura.trim().toUpperCase() === numeroFactura.toUpperCase(),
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
      subtotal: calcularSubtotalCentavos(detalle) / 100,
    }));

    const totales = calcularTotalesCompra(detalles);
    const id = registrosCompras.reduce(
      (siguiente, item) => Math.max(siguiente, Number(item.id) + 1),
      Date.now(),
    );
    if (!esIdCompraValido(id) || !esIdCompraValido(compra.sucursalId)) {
      throw new Error("El identificador de la compra o sucursal no es válido.");
    }

    const nuevaCompra = {
      id,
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
      subtotal: totales.subtotal / 100,
      iva: totales.iva / 100,
      total: totales.total / 100,
      pagada: compra.condicionPago === "CONTADO",
      detalles,
    };

    await actualizarInventarioPorCompra(nuevaCompra, true);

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

    return leerProveedores().map((proveedor) => ({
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
  const datos = comprobarProveedor(proveedor);
  if (USE_MOCK) {
    await esperar();

    const proveedores = leerProveedores();
    const { correo } = datos;

    const existeCorreo = proveedores.some(
      (item) => item.correo.trim().toLowerCase() === correo,
    );

    if (existeCorreo) {
      throw new Error("El correo ya está registrado.");
    }

    const nuevoProveedor = {
      ...datos,
      id: proveedores.reduce((siguiente, item) => Math.max(siguiente, Number(item.id) + 1), Date.now()),
    };

    if (!esIdCompraValido(nuevoProveedor.id)) throw new Error("No se pudo asignar un identificador al proveedor.");
    const proveedoresActualizados = [...proveedores, nuevoProveedor];

    guardarDatos(CLAVE_PROVEEDORES, proveedoresActualizados);

    return { ...nuevoProveedor };
  }

  const respuesta = await post(
    "/purchases/suppliers",
    prepararProveedor(datos),
  );

  return normalizarProveedor(extraerDatos(respuesta));
};

// Actualizar proveedor
export const actualizarProveedor = async (id, proveedor) => {
  if (!esIdCompraValido(id)) throw new Error("El identificador del proveedor no es válido.");
  const datos = comprobarProveedor(proveedor);
  if (USE_MOCK) {
    await esperar();

    const proveedores = leerProveedores();
    const existeProveedor = proveedores.some((item) => Number(item.id) === Number(id));

    if (!existeProveedor) {
      throw new Error("Proveedor no encontrado.");
    }

    const { correo } = datos;

    const existeCorreo = proveedores.some(
      (item) => Number(item.id) !== Number(id) && item.correo.trim().toLowerCase() === correo,
    );

    if (existeCorreo) {
      throw new Error("El correo ya está registrado.");
    }

    const proveedoresActualizados = proveedores.map((item) =>
      Number(item.id) === Number(id) ? { ...item, ...datos } : item,
    );

    guardarDatos(CLAVE_PROVEEDORES, proveedoresActualizados);

    return {
      ...proveedoresActualizados.find((item) => Number(item.id) === Number(id)),
    };
  }

  const respuesta = await put(
    `/purchases/suppliers/${id}`,
    prepararProveedor(datos),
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

export const pagarCompra = async (id, { metodoPago, monto } = {}) => {
  if (!esIdCompraValido(id)) throw new Error("El identificador de la compra no es válido.");
  if (USE_MOCK) throw new Error("El registro de pagos a proveedores no está disponible en modo de demostración.");
  const respuesta = await patch(`/purchases/${encodeURIComponent(id)}/pay`, {
    paymentMethod: metodoPago,
    ...(monto !== undefined && { amount: Number(monto) }),
  });
  return normalizarCompra(extraerDatos(respuesta));
};
