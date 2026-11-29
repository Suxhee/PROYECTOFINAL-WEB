export function crearEncabezadoVacio() {
  const fecha = new Date();
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");

  return {
    proveedorId: "",
    numeroFactura: "",
    fecha: `${anio}-${mes}-${dia}`,
    tipoDocumento: "ccf",
    categoria: "costo",
    condicionPago: "CONTADO",
    fechaLimite: "",
  };
}

export const crearDetalleVacio = (id) => ({
  id,
  insumoId: "",
  cantidadPaquete: "1",
  unidadesPaquete: "1",
  costoPaquete: "",
});

export function hayCambiosCompra(encabezado, detalles, encabezadoInicial) {
  const { id, ...detalleInicial } = crearDetalleVacio(1);
  return Object.keys(encabezadoInicial).some((campo) => encabezado[campo] !== encabezadoInicial[campo]) ||
    detalles.length !== 1 ||
    Object.keys(detalleInicial).some((campo) => detalles[0][campo] !== detalleInicial[campo]);
}
