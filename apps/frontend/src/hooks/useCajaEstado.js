// Estado compartido de Caja para que la página y el Navbar muestren la misma información.

import { useEffect, useSyncExternalStore } from 'react';
import { obtenerEstadoCaja } from '../api/caja.js';

// consulta la sesion y escucha sus cambios
import {
  obtenerSesion,
  obtenerToken,
  EVENTO_SESION_ACTUALIZADA
} from '../api/session.js';

// Almacén a nivel de módulo; todos los componentes suscritos comparten estos datos.
let estado = { caja: null, abierta: null, ultimoCierre: null, cargando: true, error: '' };
const suscriptores = new Set();
let pendiente;

// identifica las consultas de cada sesion
let versionSesion = 0;

// Actualiza el estado y notifica a los componentes suscritos.
function publicar(cambios) {
  estado = { ...estado, ...cambios };
  suscriptores.forEach(fn => fn());
}

// Registra la suscripción y devuelve la función para cancelarla.
function suscribir(fn) { suscriptores.add(fn); return () => suscriptores.delete(fn); }
function snapshot() { return estado; }

// obtiene la sucursal activa de la sesion
function obtenerSucursalId() {
  const usuario = obtenerSesion()?.user;

  const id = Number(
    usuario?.branchId ??
    usuario?.assignedBranchId ??
    usuario?.id_sucursal
  );

  return Number.isSafeInteger(id) && id > 0
    ? id
    : null;
}

// Consulta el estado; reutiliza la petición si ya hay una en curso.
export function refrescarCaja() {

  // comprueba que exista una sesion con sucursal
  const token = obtenerToken();
  const sucursalId = obtenerSucursalId();

  if (!token || !sucursalId) {
    publicar({
      caja: null,
      abierta: null,
      ultimoCierre: null,
      cargando: false,
      error: 'No existe una sesión con sucursal asignada.'
    });

    return Promise.resolve(false);
  }

  if (pendiente) return pendiente;

  const versionActual = versionSesion;

  // comprueba que la consulta pertenezca a la sesion actual
  const consultaVigente = () =>
    versionActual === versionSesion &&
    token === obtenerToken() &&
    sucursalId === obtenerSucursalId();

  publicar({ cargando: true, error: '' });

  pendiente = Promise.resolve().then(() => {

    // evita iniciar consultas de una sesion anterior
    if (!consultaVigente()) return null;

    return obtenerEstadoCaja();

  }).then(respuesta => {

    // descarta respuestas de otra sesion o sucursal
    if (!consultaVigente()) return false;

    // Acepta respuestas directas o envueltas en data y normaliza su estructura.
    const datos = respuesta?.data ?? respuesta;
    const sesion = datos?.caja ?? datos?.turno ?? datos?.session ?? null;
    const caja = sesion ? {
      ...sesion,
      id: sesion.id ?? sesion.sessionId,
      estado: sesion.estado ?? sesion.status,
      montoInicial: sesion.montoInicial ?? sesion.openingAmount,
      fechaApertura: sesion.fechaApertura ?? sesion.openedAt,
      cajeroNombre: sesion.cajeroNombre ?? sesion.user?.name,
    } : null;
    const texto = String(caja?.estado ?? datos?.estado ?? '').toLowerCase();
    const abierta = datos?.abierta ?? datos?.isOpen ?? (['abierta','cerrada'].includes(texto) ? texto === 'abierta' : null);

    // No acepta un estado de apertura desconocido ni un turno abierto sin ID.
    if (typeof abierta !== 'boolean' || (abierta && caja?.id == null)) throw new Error('Respuesta de estado de caja incompleta.');

    // verifica la sucursal si el backend envia su identificador
    const sucursalRespuesta =
      caja?.branchId ??
      caja?.id_sucursal ??
      datos?.branchId ??
      datos?.id_sucursal;

    if (
      sucursalRespuesta != null &&
      Number(sucursalRespuesta) !== sucursalId
    ) {
      throw new Error(
        'La información de caja no corresponde a la sucursal actual.'
      );
    }

    publicar({ caja, abierta, ultimoCierre: datos?.ultimoCierre ?? null, error: '' });
    return true;

  // Si falla la consulta, se marca el estado como desconocido, no como caja cerrada.
  }).catch(err => {

    // ignora errores de consultas anteriores
    if (!consultaVigente()) return false;

    publicar({ caja: null, abierta: null, ultimoCierre: null, error: err.message || 'No se pudo consultar la caja.' });
    return false;

  }).finally(() => {

    // evita modificar una consulta mas reciente
    if (consultaVigente()) {
      pendiente = null;
      publicar({ cargando: false });
    }

  });

  return pendiente;
}

// limpia el estado de caja cuando cambia la sesion o sucursal
function reiniciarCaja() {

  versionSesion++;
  pendiente = null;

  publicar({
    caja: null,
    abierta: null,
    ultimoCierre: null,
    cargando: false,
    error: ''
  });

  // consulta nuevamente si existe una sesion activa
  if (obtenerToken() && obtenerSucursalId()) {
    refrescarCaja();
  }
}

// escucha los cambios de sesion
window.addEventListener(
  EVENTO_SESION_ACTUALIZADA,
  reiniciarCaja
);

// elimina el evento durante las actualizaciones de vite
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener(
      EVENTO_SESION_ACTUALIZADA,
      reiniciarCaja
    );

    versionSesion++;
  });
}

// Conecta React con el almacén externo y consulta el estado al montar.
export default function useCajaEstado() {
  const actual = useSyncExternalStore(suscribir, snapshot);
  useEffect(() => { refrescarCaja(); }, []);
  return { ...actual, refrescar: refrescarCaja };
}