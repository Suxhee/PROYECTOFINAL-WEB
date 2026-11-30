import { get, patch, post } from './client.js';
export const listarVentas = () => get('/sales');
export const crearVenta = (venta) => post('/sales', venta);
export const obtenerVenta = id => get(`/sales/${encodeURIComponent(id)}`);
export const anularVenta = id => patch(`/sales/${encodeURIComponent(id)}/void`, {});
export const obtenerResumenDiarioVentas = () => get('/sales/summary/daily');
