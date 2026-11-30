import { get, post, obtenerDatos } from './client.js';
export const listarVentas = () => get('/sales');
export async function crearVenta(venta) {
  const comprobante = await obtenerDatos(post('/sales', venta));
  if (comprobante.saleId == null ||
      !comprobante.correlativo || !Array.isArray(comprobante.productos) || !comprobante.productos.length ||
      ![comprobante.subtotal, comprobante.iva, comprobante.total].every(Number.isFinite)) {
    throw new Error('No se recibió un comprobante de venta válido.');
  }
  return comprobante;
}
