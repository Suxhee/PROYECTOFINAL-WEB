// Servicio de Caja: cada operación usa la API real o su simulación según mode.js.

import { get, post } from './client.js';
import { seleccionarApi } from './mode.js';
import { estadoCajaMock, abrirCajaMock, resumenCajaMock, cerrarCajaMock, registrarVentaCajaMock } from '../mocks/caja.js';
export const listarCajasDisponibles = () => get('/cash-register/available');
// Consulta si hay un turno abierto y el último cierre disponible.
export const obtenerEstadoCaja = seleccionarApi(() => get('/cash-register/status'), estadoCajaMock);
// Envía el cajero responsable y el monto inicial del turno.
export const abrirCaja = seleccionarApi(
  datos => post('/cash-register/open', {
    cajeroId: datos.cajeroId,
    cajaId: datos.cajaId,
    montoInicial: Number(datos.montoInicial ?? datos.openingAmount),
  }),
  abrirCajaMock
);
// Consulta los montos esperados por cada medio de pago.
export const obtenerResumenCaja = seleccionarApi(() => get('/cash-register/summary'), resumenCajaMock);
// Envía los conteos y la observación para registrar el cierre.
export const cerrarCaja = seleccionarApi(
  datos => post('/cash-register/close', {
    turnoId: datos.turnoId,
    efectivoContado: Number(datos.efectivoContado),
    tarjetaContada: Number(datos.tarjetaContada),
    digitalContado: Number(datos.digitalContado),
    observacion: datos.observacion,
  }),
  cerrarCajaMock
);

// Punto de integración para POS durante la demostración. En modo real, el
// backend de ventas debe actualizar caja en la misma transacción de la venta.
export const registrarVentaCajaSimulada = seleccionarApi(
  async () => { throw new Error('El ingreso real debe registrarse mediante la API de ventas.'); },
  registrarVentaCajaMock
);

// Contratos reales; no se sustituyen errores de red por datos simulados.
import { listarMovimientosCajaMock, listarCierresCajaMock, registrarMovimientoCajaMock } from '../mocks/caja.js';
async function lista(path) {
  const respuesta = await get(path);
  const datos = respuesta?.data ?? respuesta;
  if (!Array.isArray(datos)) throw new Error('Respuesta de caja inválida.');
  return datos;
}
export const listarMovimientosCaja = seleccionarApi(() => lista('/cash-register/movements'), listarMovimientosCajaMock);
export const listarActividadTurno = id => lista(`/cash-register/${id}/activity`);
export const listarCierresCaja = seleccionarApi(() => lista('/cash-register/history'), listarCierresCajaMock);
export const listarCajasActivas = seleccionarApi(() => lista('/cash-register/active'), () => { const estado = estadoCajaMock(); return estado.abierta ? [estado.caja] : []; });
export const registrarMovimientoCaja = seleccionarApi(datos => post('/cash-register/movements', datos), registrarMovimientoCajaMock);
