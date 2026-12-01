import { get, patch, post } from './client.js';
export const listarVentas = ({ page = 1, limit = 50 } = {}) => {
  const parametros = new URLSearchParams({ page: String(page), limit: String(limit) });
  return get(`/sales?${parametros}`);
};
export const crearVenta = (venta) => post('/sales', venta);
export const obtenerVenta = id => get(`/sales/${encodeURIComponent(id)}`);
export const anularVenta = id => patch(`/sales/${encodeURIComponent(id)}/void`, {});
export const obtenerResumenDiarioVentas = () => get('/sales/summary/daily');
