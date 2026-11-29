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
    email: proveedor.correo.trim().toLowerCase(),
    phone: proveedor.telefono?.trim() || null,
    address: proveedor.direccion?.trim() || null,
    active: proveedor.activo ?? true,
  };
}
export function calcularDiasCredito(fecha, fechaLimite) {
  const inicio = Date.parse(`${fecha}T00:00:00Z`);
  const fin = Date.parse(`${fechaLimite}T00:00:00Z`);

  const dias = (fin - inicio) / 86400000;

  if (!Number.isInteger(dias) || dias < 0) {
    throw new Error("La fecha límite de pago no es válida.");
  }

  return dias;
}

export function prepararCompra(compra) {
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
    items: compra.detalles.map((detalle) => {
      const paquetes = Number(detalle.cantidadPaquete);
      const unidades = Number(detalle.unidadesPaquete);
      const costo = Number(detalle.costoPaquete);

      if (
        !Number.isSafeInteger(paquetes) ||
        !Number.isSafeInteger(unidades) ||
        paquetes <= 0 ||
        unidades <= 0 ||
        !Number.isFinite(costo) ||
        costo <= 0
      ) {
        throw new Error("El detalle de la compra no es válido.");
      }

      return {
        inventoryItemId: Number(detalle.insumoId),
        quantity: paquetes * unidades,
        unitCost: costo / unidades,
      };
    }),
  };
}

export function normalizarCompra(compra) {
  return {
    id: Number(compra.id),
    proveedorId: Number(compra.supplierId),
    proveedor: compra.supplier?.name ?? "",
    sucursalId: compra.branchId ?? null,
    numeroFactura: compra.documentNumber,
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
    detalles: (compra.items ?? []).map((detalle) => ({
      insumoId: Number(detalle.inventoryItemId),
      cantidadPaquete: Number(detalle.quantity),
      unidadesPaquete: 1,
      costoPaquete: Number(detalle.unitCost),
      subtotal: Number(detalle.lineTotal),
    })),
  };
}
