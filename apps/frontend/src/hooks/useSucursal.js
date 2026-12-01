import { useSyncExternalStore } from 'react';

import {
    listarSucursales,
    cambiarSucursal
} from '../api/branches.js';

import {
    obtenerSesion,
    obtenerToken,
    EVENTO_SESION_ACTUALIZADA
} from '../api/session.js';

// valida los identificadores recibidos
function normalizarId(id) {
    const numero = Number(id);

    return Number.isSafeInteger(numero) && numero > 0
        ? numero
        : null;
}

// obtiene los datos de sucursal de la sesion
function obtenerDatosSesion() {

    const sesion = obtenerSesion();
    const usuario = sesion?.token ? sesion.user : null;

    // sucursal laboral del empleado
    const sucursalAsignadaId = normalizarId(
        usuario?.assignedBranchId ?? usuario?.id_sucursal
    );

    // sucursal que se esta consultando
    const sucursalId = normalizarId(
        usuario?.branchId ?? sucursalAsignadaId
    );

    const role = String(usuario?.role ?? '').toLowerCase();
    const puedeConsultarSucursales = ['admin', 'rrhh'].includes(role);
    const puedeCambiarSucursal =
        role === 'admin' &&
        normalizarId(usuario?.assignedBranchId) !== null &&
        normalizarId(usuario?.branchId) !== null;

    return {
        usuario,
        sucursalAsignadaId,
        sucursalId,
        nombreSucursal: usuario?.branchName ?? '',
        puedeConsultarSucursales,
        puedeCambiarSucursal
    };
}

// estado compartido de las sucursales
let estado = {
    ...obtenerDatosSesion(),
    sucursales: [],
    cargando: false,
    cambiando: false,
    error: ''
};

// identifica las solicitudes de cada sesion
let versionSesion = 0;

// componentes suscritos al estado
const suscriptores = new Set();

// actualiza el estado y notifica a los componentes
function actualizarEstado(cambios) {

    estado = {
        ...estado,
        ...cambios
    };

    suscriptores.forEach(notificar => notificar());
}

// registra los componentes interesados
function suscribir(notificar) {

    suscriptores.add(notificar);

    return () => {
        suscriptores.delete(notificar);
    };
}

// devuelve el estado actual
function obtenerEstado() {
    return estado;
}

// sincroniza los datos cuando cambia la sesion
function sincronizarSesion() {

    versionSesion++;

    actualizarEstado({
        ...obtenerDatosSesion(),
        sucursales: [],
        cargando: false,
        cambiando: false,
        error: ''
    });
}

// escucha los cambios de autenticacion
window.addEventListener(
    EVENTO_SESION_ACTUALIZADA,
    sincronizarSesion
);

// elimina el listener durante las actualizaciones de vite
if (import.meta.hot) {

    import.meta.hot.dispose(() => {

        window.removeEventListener(
            EVENTO_SESION_ACTUALIZADA,
            sincronizarSesion
        );

    });
}

// carga las sucursales autorizadas
async function cargarSucursales() {

    // evita solicitudes simultaneas
    if (estado.cargando || estado.cambiando) {
        return false;
    }

    const token = obtenerToken();

    // comprueba que exista una sesion activa
    if (!token) {

        actualizarEstado({
            sucursales: [],
            error: 'Debes iniciar sesión.'
        });

        return false;
    }

    // La consulta de opciones también se usa al asignar empleados a una sucursal.
    if (!estado.puedeConsultarSucursales) {

        actualizarEstado({
            sucursales: [],
            error: 'No tienes permiso para consultar sucursales.'
        });

        return false;
    }

    const versionActual = versionSesion;

    actualizarEstado({
        cargando: true,
        sucursales: [],
        error: ''
    });

    try {

        const sucursales = await listarSucursales();

        // descarta respuestas de sesiones anteriores
        if (
            versionSesion !== versionActual ||
            obtenerToken() !== token
        ) {
            return false;
        }

        actualizarEstado({
            sucursales
        });

        return true;

    } catch (error) {

        if (versionSesion === versionActual) {

            actualizarEstado({
                error: error.message ||
                    'No se pudieron cargar las sucursales.'
            });

        }

        return false;

    } finally {

        if (versionSesion === versionActual) {

            actualizarEstado({
                cargando: false
            });

        }
    }
}

// solicita el cambio de sucursal de consulta
async function seleccionarSucursal(id) {

    // evita solicitudes simultaneas
    if (estado.cargando || estado.cambiando) {
        return false;
    }

    actualizarEstado({
        error: ''
    });

    const token = obtenerToken();

    // comprueba que exista una sesion activa
    if (!token) {

        actualizarEstado({
            error: 'Debes iniciar sesión.'
        });

        return false;
    }

    // valida los permisos del usuario
    if (!estado.puedeCambiarSucursal) {

        actualizarEstado({
            error: 'No tienes permiso para cambiar de sucursal.'
        });

        return false;
    }

    const sucursalId = normalizarId(id);

    // valida el identificador seleccionado
    if (sucursalId === null) {

        actualizarEstado({
            error: 'Selecciona una sucursal válida.'
        });

        return false;
    }

    // evita seleccionar la sucursal actual
    if (sucursalId === estado.sucursalId) {
        return false;
    }

    // comprueba que la sucursal este autorizada y activa
    const sucursal = estado.sucursales.find(
        item => item.id === sucursalId && item.activa
    );

    if (!sucursal) {

        actualizarEstado({
            error: 'La sucursal seleccionada no está disponible.'
        });

        return false;
    }

    const versionActual = versionSesion;

    actualizarEstado({
        cambiando: true,
        error: ''
    });

    try {

        // solicita el cambio al backend
        const usuario = await cambiarSucursal(sucursalId);

        // obtiene los datos actualizados de la sesion
        const datosSesion = obtenerDatosSesion();

        // comprueba que la sesion corresponda al cambio realizado
        if (
            versionSesion !== versionActual + 1 ||
            !obtenerToken() ||
            datosSesion.sucursalId !== sucursalId ||
            normalizarId(
                datosSesion.usuario?.id ??
                datosSesion.usuario?.id_usuario
            ) !== normalizarId(
                usuario.id ?? usuario.id_usuario
            )
        ) {
            return false;
        }

        // actualiza la sucursal confirmada por el servidor
        actualizarEstado({
            ...datosSesion,
            nombreSucursal:
                datosSesion.nombreSucursal || sucursal.nombre,
            cambiando: false,
            error: ''
        });

        return true;

    } catch (error) {

        if (versionSesion === versionActual) {

            actualizarEstado({
                error: error.message ||
                    'No se pudo cambiar de sucursal.'
            });

        }

        return false;

    } finally {

        if (versionSesion === versionActual) {

            actualizarEstado({
                cambiando: false
            });

        }
    }
}

// limpia los mensajes de error
function limpiarError() {

    actualizarEstado({
        error: ''
    });
}

// hook que permite consultar la sucursal desde cualquier modulo
export default function useSucursal() {

    const datos = useSyncExternalStore(
        suscribir,
        obtenerEstado
    );

    // obtiene la informacion de la sucursal actual
    const sucursalActual = datos.sucursales.find(
        item => item.id === datos.sucursalId
    ) ?? null;

    // identifica si se esta consultando otra sucursal
    const consultandoOtraSucursal =
        datos.sucursalId !== null &&
        datos.sucursalAsignadaId !== null &&
        datos.sucursalId !== datos.sucursalAsignadaId;

    return {
        ...datos,
        sucursalActual,
        consultandoOtraSucursal,
        cargarSucursales,
        seleccionarSucursal,
        sincronizarSesion,
        limpiarError
    };
}