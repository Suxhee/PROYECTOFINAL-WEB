import { get, post } from './client.js';

import {
    obtenerSesion,
    obtenerToken,
    guardarSesion
} from './session.js';

// rutas para la gestion de sucursales
const RUTAS = {
    sucursales: '/branches',
    cambiarSucursal: '/auth/switch-branch'
};

// valida el identificador de la sucursal
function validarIdSucursal(id) {
    const numero = Number(id);

    if (
        !Number.isSafeInteger(numero) ||
        numero <= 0
    ) {
        throw new Error(
            'El identificador de la sucursal no es válido.'
        );
    }

    return numero;
}

// comprueba que exista una sesion
function validarSesion() {
    const sesion = obtenerSesion();

    if (!sesion?.token || !sesion?.user) {
        throw new Error(
            'Debes iniciar sesión para consultar las sucursales.'
        );
    }

    return sesion;
}

// comprueba los permisos del usuario
function validarPermisoCambio(usuario) {
    if (String(usuario?.role ?? '').toLowerCase() !== 'admin') {
        throw new Error(
            'No tienes permiso para cambiar de sucursal.'
        );
    }
}

// adapta los datos recibidos del backend
function normalizarSucursal(sucursal) {
    if (
        !sucursal ||
        typeof sucursal !== 'object' ||
        Array.isArray(sucursal)
    ) {
        throw new Error(
            'Los datos de la sucursal no son válidos.'
        );
    }

    const id = validarIdSucursal(
        sucursal.id ?? sucursal.id_sucursal
    );

    const nombre = sucursal.name ?? sucursal.nombre;
    const activa = sucursal.active ?? sucursal.activa;

    if (typeof nombre !== 'string' || !nombre.trim()) {
        throw new Error(
            'La sucursal no tiene un nombre válido.'
        );
    }

    if (typeof activa !== 'boolean') {
        throw new Error(
            'El estado de la sucursal no es válido.'
        );
    }

    return {
        id,
        nombre: nombre.trim(),
        direccion:
            sucursal.address ?? sucursal.direccion ?? '',
        departamento:
            sucursal.department ?? sucursal.departamento ?? '',
        activa
    };
}

// obtiene las sucursales autorizadas para el usuario
export async function listarSucursales() {

    const sesion = validarSesion();

    const respuesta = await get(RUTAS.sucursales);

    // evita utilizar datos de una sesion anterior
    if (obtenerToken() !== sesion.token) {
        throw new Error(
            'La sesión cambió durante la consulta.'
        );
    }

    if (
        respuesta?.success !== true ||
        !Array.isArray(respuesta.data)
    ) {
        throw new Error(
            'No se pudieron obtener las sucursales.'
        );
    }

    return respuesta.data
        .map(normalizarSucursal)
        .filter(sucursal => sucursal.activa);
}

// obtiene la informacion de una sucursal especifica
export async function obtenerSucursal(id) {

    const sesion = validarSesion();
    const sucursalId = validarIdSucursal(id);

    const respuesta = await get(
        `${RUTAS.sucursales}/${sucursalId}`
    );

    if (obtenerToken() !== sesion.token) {
        throw new Error(
            'La sesión cambió durante la consulta.'
        );
    }

    if (respuesta?.success !== true || !respuesta.data) {
        throw new Error(
            'No se pudo obtener la sucursal.'
        );
    }

    const sucursal = normalizarSucursal(respuesta.data);

    if (
        sucursal.id !== sucursalId ||
        !sucursal.activa
    ) {
        throw new Error(
            'La sucursal solicitada no está disponible.'
        );
    }

    return sucursal;
}

// evita solicitudes simultaneas de cambio
let cambioEnProceso = false;

// solicita el cambio de sucursal de consulta
export async function cambiarSucursal(id) {

    const sesionAnterior = validarSesion();
    const usuarioAnterior = sesionAnterior.user;

    validarPermisoCambio(usuarioAnterior);

    const sucursalId = validarIdSucursal(id);

    const sucursalActual = validarIdSucursal(
        usuarioAnterior.branchId
    );

    const sucursalAsignada = validarIdSucursal(
        usuarioAnterior.assignedBranchId
    );

    // evita cambiar a la misma sucursal
    if (sucursalActual === sucursalId) {
        throw new Error(
            'Ya estás trabajando con esta sucursal.'
        );
    }

    // evita solicitudes duplicadas
    if (cambioEnProceso) {
        throw new Error(
            'Ya existe un cambio de sucursal en proceso.'
        );
    }

    cambioEnProceso = true;

    try {

        const respuesta = await post(
            RUTAS.cambiarSucursal,
            {
                branchId: sucursalId
            }
        );

        // evita recuperar una sesion que ya fue cerrada
        if (obtenerToken() !== sesionAnterior.token) {
            throw new Error(
                'La sesión cambió durante la solicitud.'
            );
        }

        const nuevaSesion = respuesta?.data;
        const nuevoUsuario = nuevaSesion?.user;

        // valida los datos recibidos
        if (
            respuesta?.success !== true ||
            typeof nuevaSesion?.token !== 'string' ||
            !nuevaSesion.token.trim() ||
            !nuevoUsuario ||
            typeof nuevoUsuario !== 'object' ||
            Array.isArray(nuevoUsuario)
        ) {
            throw new Error(
                'No se pudo actualizar la sesión.'
            );
        }

        // comprueba que se conserve el mismo usuario
        const idAnterior = validarIdSucursal(
            usuarioAnterior.id ?? usuarioAnterior.id_usuario
        );

        const idNuevo = validarIdSucursal(
            nuevoUsuario.id ?? nuevoUsuario.id_usuario
        );

        if (idAnterior !== idNuevo) {
            throw new Error(
                'El usuario recibido no coincide con la sesión actual.'
            );
        }

        // comprueba la sucursal de consulta
        const nuevaSucursal = validarIdSucursal(
            nuevoUsuario.branchId
        );

        if (nuevaSucursal !== sucursalId) {
            throw new Error(
                'La sucursal recibida no coincide con la solicitada.'
            );
        }

        // comprueba que no cambie la asignacion laboral
        const nuevaSucursalAsignada = validarIdSucursal(
            nuevoUsuario.assignedBranchId
        );

        if (nuevaSucursalAsignada !== sucursalAsignada) {
            throw new Error(
                'El cambio no debe modificar la sucursal laboral.'
            );
        }

        // valida la informacion de permisos
        if (
            typeof nuevoUsuario.canSwitchBranch !== 'boolean'
        ) {
            throw new Error(
                'No se pudieron verificar los permisos del usuario.'
            );
        }

        // guarda la sesion confirmada por el servidor
        guardarSesion(nuevaSesion);

        return nuevoUsuario;

    } finally {

        cambioEnProceso = false;

    }
}