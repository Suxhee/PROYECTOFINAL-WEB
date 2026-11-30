import { esIdCompraValido, validarDatosCompra } from "../utils/validacionesCompras.js";
import { calcularDiasParaVencimiento } from "../utils/alertasCompras.js";

export function extraerDatos(respuesta) {
  if (respuesta?.success !== true || respuesta.data == null) {
    throw new Error(
      respuesta?.message || "La respuesta del servidor no es válida.",
    );
  }

  return respuesta.data;
}

export function extraerLista(respuesta) {
  const datos = extraerDatos(respuesta);

  if (!Array.isArray(datos)) {
    throw new Error("El servidor no devolvió una lista válida.");
  }

  return datos;
}

export function normalizarProveedor(proveedor) {
  if (!esIdCompraValido(proveedor?.id) || typeof proveedor.name !== "string" || !proveedor.name.trim()) {
    throw new Error("El servidor devolvió un proveedor inválido.");
  }
  return {
    id: Number(proveedor.id),
    compania: proveedor.name,
    nombreContacto: proveedor.contact ?? "",
    correo: proveedor.email ?? "",
    telefono: proveedor.phone ?? "",
    direccion: proveedor.address ?? "",
    activo: proveedor.active === true || proveedor.active === 1,
    nit: proveedor.nit ?? "",
    nrc: proveedor.nrc ?? "",
  };
}

export function prepararProveedor(proveedor) {
  return {
    name: proveedor.compania.trim(),
    contact: proveedor.nombreContacto.trim(),
    email: proveedor.correo.trim().toLowerCase(),
    phone: proveedor.telefono?.trim() || null,
    address: proveedor.direccion?.trim() || null,
    active: proveedor.activo ?? true,
  };
}
export function calcularDiasCredito(fecha, fechaLimite) {
  const dias = calcularDiasParaVencimiento(fechaLimite, fecha);

  if (dias === null || dias < 0) {
    throw new Error("La fecha límite de pago no es válida.");
  }

  return dias;
}

export function prepararCompra(compra) {
  validarDatosCompra(compra);
  const esCredito = compra.condicionPago === "CREDITO";

  return {
    supplierId: Number(compra.proveedorId),
    documentType: compra.tipoDocumento ?? "ccf",
    documentNumber: compra.numeroFactura.trim(),
    date: compra.fecha,
    category: compra.categoria ?? "costo",
    paymentCondition: esCredito ? "credito" : "contado",
    creditDays: esCredito
      ? calcularDiasCredito(compra.fecha, compra.fechaLimite)
      : 0,
    paymentMethod: esCredito ? null : compra.metodoPago,
    items: compra.detalles.map((detalle) => {
      return {
        inventoryItemId: Number(detalle.insumoId),
        quantityPackages: Number(detalle.cantidadPaquete),
        unitsPerPackage: Number(detalle.unidadesPaquete),
        packageCost: Number(detalle.costoPaquete),
      };
    }),
  };
}

export function normalizarCompra(compra) {
  if (!esIdCompraValido(compra?.id) || !esIdCompraValido(compra.supplierId) ||
    (compra.documentNumber != null && typeof compra.documentNumber !== "string") ||
    !["credito", "contado"].includes(compra.paymentCondition) ||
    !["pagada", "pendiente"].includes(compra.paymentStatus) ||
    ![compra.subtotal, compra.iva, compra.total].every((valor) =>
      ["number", "string"].includes(typeof valor) && String(valor).trim() &&
      Number.isFinite(Number(valor)) && Number(valor) >= 0) ||
    (compra.items != null && !Array.isArray(compra.items))) {
    throw new Error("El servidor devolvió una compra inválida.");
  }
  return {
    id: Number(compra.id),
    proveedorId: Number(compra.supplierId),
    proveedor: compra.supplier?.name ?? "",
    sucursalId: compra.branchId ?? null,
    numeroFactura: compra.documentNumber ?? "",
    fecha: compra.date,
    tipoDocumento: compra.documentType,
    categoria: compra.category,
    condicionPago:
      compra.paymentCondition === "credito" ? "CREDITO" : "CONTADO",
    fechaLimite: compra.paymentCondition === "credito" ? compra.dueDate : null,
    estado: "REGISTRADA",
    subtotal: Number(compra.subtotal),
    iva: Number(compra.iva),
    total: Number(compra.total),
    pagada: compra.paymentStatus === "pagada",
    saldoPendiente: Number(compra.balanceDue ?? (compra.paymentStatus === "pagada" ? 0 : compra.total)),
    detalles: (compra.items ?? []).map((detalle) => ({
      insumoId: Number(detalle.inventoryItemId),
      cantidadPaquete: Number(detalle.quantityPackages ?? detalle.quantity),
      unidadesPaquete: Number(detalle.unitsPerPackage ?? 1),
      costoPaquete: Number(detalle.packageCost ?? detalle.unitCost),
      subtotal: Number(detalle.lineTotal),
    })),
  };
}
