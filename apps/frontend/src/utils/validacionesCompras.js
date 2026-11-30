import { esCorreoValido, esTelefonoValido } from "./validaciones.js";
import { calcularDiasParaVencimiento } from "./alertasCompras.js";
import { IVA } from "./impuestos.js";

export function limpiarProveedor(proveedor) {
  const texto = (valor) => typeof valor === "string" ? valor.trim() : "";

  return {
    compania: texto(proveedor?.compania),
    nombreContacto: texto(proveedor?.nombreContacto),
    correo: texto(proveedor?.correo).toLowerCase(),
    telefono: texto(proveedor?.telefono),
    direccion: texto(proveedor?.direccion),
    activo: proveedor?.activo ?? true,
  };
}

export function validarProveedor(proveedor) {
  const datos = limpiarProveedor(proveedor);
  const errores = {};

  if (!datos.compania) errores.compania = "La compañía es obligatoria.";
  else if (datos.compania.length > 50) errores.compania = "Máximo 50 caracteres.";

  if (!datos.nombreContacto) {
    errores.nombreContacto = "El contacto es obligatorio.";
  } else if (datos.nombreContacto.length > 50) {
    errores.nombreContacto = "Máximo 50 caracteres.";
  }

  if (!esCorreoValido(datos.correo)) errores.correo = "Ingresa un correo válido.";
  else if (datos.correo.length > 50) errores.correo = "Máximo 50 caracteres.";

  if (datos.telefono && !esTelefonoValido(datos.telefono)) {
    errores.telefono = "Ingresa un teléfono de 8 dígitos.";
  }
  if (datos.direccion.length > 100) errores.direccion = "Máximo 100 caracteres.";
  if (typeof datos.activo !== "boolean") errores.activo = "El estado del proveedor no es válido.";

  return errores;
}

export function esFechaCompraValida(fecha) {
  return calcularDiasParaVencimiento(fecha, fecha) === 0;
}

export function esIdCompraValido(valor) {
  return ["number", "string"].includes(typeof valor) &&
    Number.isSafeInteger(Number(valor)) && Number(valor) > 0;
}

export function esCantidadCompraValida(paquetes, unidades) {
  return esIdCompraValido(paquetes) && esIdCompraValido(unidades) &&
    Number.isSafeInteger(Number(paquetes) * Number(unidades));
}

export function esCostoCompraValido(costo) {
  return esIdCompraValido(Math.round(Number(costo) * 100)) &&
    /^(?:\d+)(?:\.\d{1,2})?$/.test(String(costo));
}

export function calcularSubtotalCentavos(detalle) {
  return Number(detalle.cantidadPaquete) * Math.round(Number(detalle.costoPaquete) * 100);
}

export function calcularTotalesCompra(detalles) {
  const subtotal = detalles.reduce((suma, detalle) => suma + calcularSubtotalCentavos(detalle), 0);
  const iva = Math.round(subtotal * IVA);

  return { subtotal, iva, total: subtotal + iva };
}

export function validarDatosCompra(compra) {
  if (!esIdCompraValido(compra?.proveedorId)) throw new Error("Selecciona un proveedor válido.");
  if (typeof compra.numeroFactura !== "string" || !compra.numeroFactura.trim()) {
    throw new Error("El número de factura es obligatorio.");
  }
  if (!esFechaCompraValida(compra.fecha)) throw new Error("La fecha de compra no es válida.");
  if (!["factura", "ccf"].includes(compra.tipoDocumento ?? "ccf")) {
    throw new Error("El tipo de documento no es válido.");
  }
  if (!["costo", "gasto"].includes(compra.categoria ?? "costo")) {
    throw new Error("La categoría de compra no es válida.");
  }
  if (!["CONTADO", "CREDITO"].includes(compra.condicionPago)) {
    throw new Error("La condición de pago no es válida.");
  }
  if (compra.condicionPago === "CONTADO" &&
    !["efectivo", "transferencia", "tarjeta", "cheque"].includes(compra.metodoPago)) {
    throw new Error("Selecciona un medio de pago válido para la compra de contado.");
  }
  if (compra.condicionPago === "CREDITO" &&
    (calcularDiasParaVencimiento(compra.fechaLimite, compra.fecha) ?? -1) < 0) {
    throw new Error("La fecha límite de pago no es válida.");
  }
  if (!Array.isArray(compra.detalles) || !compra.detalles.length) {
    throw new Error("Agrega al menos un insumo.");
  }

  const ids = new Set();
  for (const detalle of compra.detalles) {
    if (!esIdCompraValido(detalle?.insumoId)) throw new Error("Selecciona un insumo válido.");
    const id = Number(detalle.insumoId);
    if (ids.has(id)) throw new Error("No se permiten insumos duplicados.");
    ids.add(id);
    if (!esCantidadCompraValida(detalle.cantidadPaquete, detalle.unidadesPaquete)) {
      throw new Error("Las cantidades deben ser enteros positivos dentro del rango permitido.");
    }
    if (!esCostoCompraValido(detalle.costoPaquete)) {
      throw new Error("Ingresa un costo positivo con máximo dos decimales.");
    }
  }

  const { total } = calcularTotalesCompra(compra.detalles);
  if (!Number.isSafeInteger(total) || total <= 0) {
    throw new Error("El total de la compra está fuera del rango permitido.");
  }
}
