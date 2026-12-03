import { useEffect, useSyncExternalStore } from 'react';
import { obtenerEstadoCaja } from '../api/caja.js';

import {
  obtenerSesion,
  obtenerToken,
  EVENTO_SESION_ACTUALIZADA
} from '../api/session.js';

// Estado compartido entre Caja, Navbar y POS.
let estado = {
  caja: null,
  abierta: null,
  ultimoCierre: null,
  turnosVenta: [],
  turnoVenta: null,
  turnoSeleccionadoId: null,
  cargando: true,
  error: ''
};

const suscriptores = new Set();
let pendiente;
let versionSesion = 0;

// Actualiza el estado compartido.
function publicar(cambios) {
  estado = { ...estado, ...cambios };
  suscriptores.forEach(fn => fn());
}

function suscribir(fn) {
  suscriptores.add(fn);
  return () => suscriptores.delete(fn);
}

function snapshot() {
  return estado;
}

// Obtiene la sucursal activa.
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

// Normaliza la información de un turno.
function normalizarTurno(turno) {
  if (!turno) return null;

  return {
    ...turno,
    id: Number(turno.id ?? turno.sessionId),
    estado: turno.estado ?? turno.status,
    montoInicial:
      turno.montoInicial ?? turno.openingAmount,
    fechaApertura:
      turno.fechaApertura ?? turno.openedAt,
    cajeroNombre:
      turno.cajeroNombre ?? turno.user?.name
  };
}

// Obtiene los turnos disponibles para realizar ventas.
export function obtenerTurnosVenta(datos) {
  const turnos = Array.isArray(datos?.turnosVenta)
    ? datos.turnosVenta
    : datos?.abierta && datos?.caja
      ? [datos.caja]
      : [];

  return turnos
    .map(normalizarTurno)
    .filter(turno =>
      turno &&
      Number.isSafeInteger(turno.id) &&
      turno.id > 0 &&
      String(turno.estado).toLowerCase() === 'abierta'
    );
}

// Selecciona un turno disponible para el POS.
export function seleccionarTurnoVenta(turnoId) {
  if (estado.cargando || estado.error) return false;

  const turno = estado.turnosVenta.find(
    item => item.id === Number(turnoId)
  );

  if (!turno) return false;

  publicar({
    turnoSeleccionadoId: turno.id,
    turnoVenta: turno
  });

  return true;
}

// Consulta el estado actualizado de caja.
export function refrescarCaja() {
  const token = obtenerToken();
  const sucursalId = obtenerSucursalId();

  if (!token || !sucursalId) {
    publicar({
      caja: null,
      abierta: null,
      ultimoCierre: null,
      turnosVenta: [],
      turnoVenta: null,
      turnoSeleccionadoId: null,
      cargando: false,
      error: 'No existe una sesión con sucursal asignada.'
    });

    return Promise.resolve(false);
  }

  if (pendiente) return pendiente;

  const versionActual = versionSesion;

  // Evita utilizar información de otra sesión o sucursal.
  const consultaVigente = () =>
    versionActual === versionSesion &&
    token === obtenerToken() &&
    sucursalId === obtenerSucursalId();

  publicar({ cargando: true, error: '' });

  pendiente = Promise.resolve()

    .then(() => {
      if (!consultaVigente()) return null;

      return obtenerEstadoCaja();
    })

    .then(respuesta => {
      if (!consultaVigente()) return false;

      const datos = respuesta?.data ?? respuesta;

      const sesion =
        datos?.caja ??
        datos?.turno ??
        datos?.session ??
        null;

      const caja = normalizarTurno(sesion);

      const texto = String(
        caja?.estado ?? datos?.estado ?? ''
      ).toLowerCase();

      const abierta =
        datos?.abierta ??
        datos?.isOpen ??
        (
          ['abierta', 'cerrada'].includes(texto)
            ? texto === 'abierta'
            : null
        );

      if (
        typeof abierta !== 'boolean' ||
        (
          abierta &&
          (!Number.isSafeInteger(caja?.id) || caja.id <= 0)
        )
      ) {
        throw new Error(
          'Respuesta de estado de caja incompleta.'
        );
      }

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

      const turnosVenta = obtenerTurnosVenta({
        ...datos,
        caja,
        abierta
      });

      // Conserva el turno seleccionado si sigue disponible.
      let turnoVenta = turnosVenta.find(
        turno => turno.id === estado.turnoSeleccionadoId
      ) ?? null;

      // Si solo existe un turno disponible, se selecciona.
      if (!turnoVenta && turnosVenta.length === 1) {
        turnoVenta = turnosVenta[0];
      }

      publicar({
        caja,
        abierta,
        ultimoCierre: datos?.ultimoCierre ?? null,
        turnosVenta,
        turnoVenta,
        turnoSeleccionadoId: turnoVenta?.id ?? null,
        error: ''
      });

      return true;
    })

    .catch(err => {
      if (!consultaVigente()) return false;

      publicar({
        caja: null,
        abierta: null,
        ultimoCierre: null,
        turnosVenta: [],
        turnoVenta: null,
        turnoSeleccionadoId: null,
        error:
          err.message ||
          'No se pudo consultar la caja.'
      });

      return false;
    })

    .finally(() => {
      if (consultaVigente()) {
        pendiente = null;
        publicar({ cargando: false });
      }
    });

  return pendiente;
}

// Limpia los datos al cambiar de sesión o sucursal.
function reiniciarCaja() {
  versionSesion++;
  pendiente = null;

  publicar({
    caja: null,
    abierta: null,
    ultimoCierre: null,
    turnosVenta: [],
    turnoVenta: null,
    turnoSeleccionadoId: null,
    cargando: false,
    error: ''
  });

  if (obtenerToken() && obtenerSucursalId()) {
    refrescarCaja();
  }
}

// Escucha los cambios de sesión.
window.addEventListener(
  EVENTO_SESION_ACTUALIZADA,
  reiniciarCaja
);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener(
      EVENTO_SESION_ACTUALIZADA,
      reiniciarCaja
    );

    versionSesion++;
  });
}

// Conecta los componentes con el estado compartido.
export default function useCajaEstado() {
  const actual = useSyncExternalStore(
    suscribir,
    snapshot
  );

  useEffect(() => {
    refrescarCaja();
  }, []);

  return {
    ...actual,
    refrescar: refrescarCaja,
    seleccionarTurnoVenta
  };
}