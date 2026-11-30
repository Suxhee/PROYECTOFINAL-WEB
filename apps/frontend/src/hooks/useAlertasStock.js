import { useCallback, useEffect, useState, useRef } from 'react';

import {
    listarInsumos,
    EVENTO_INVENTARIO,
} from '../api/inventario.js';

import {
    obtenerSesion,
    obtenerToken,
    EVENTO_SESION_ACTUALIZADA
} from '../api/session.js';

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

// Hook encargado de calcular y mantener actualizadas las alertas.
export default function useAlertasStock() {
    const [estado, setEstado] = useState({
        loading: true,
        alertas: [],
        totalInsumos: 0,
        error: null,
    });

    // identifica la solicitud mas reciente
    const versionConsulta = useRef(0);

    // Consulta las existencias y determina cuáles requieren reposición.
    const cargarAlertas = useCallback(async () => {

        const versionActual = ++versionConsulta.current;

        const token = obtenerToken();
        const sucursalId = obtenerSucursalId();

        // evita realizar consultas sin una sesion valida
        if (!token || !sucursalId) {

            setEstado({
                loading: false,
                alertas: [],
                totalInsumos: 0,
                error: 'No existe una sesión con sucursal asignada.',
            });

            return;
        }

        // comprueba que la consulta siga siendo valida
        const consultaVigente = () =>
            versionConsulta.current === versionActual &&
            obtenerToken() === token &&
            obtenerSucursalId() === sucursalId;

        setEstado((actual) => ({
            ...actual,
            loading: true,
            error: null,
        }));

        try {
            const insumos = await listarInsumos();

            // descarta respuestas de consultas anteriores
            if (!consultaVigente()) return;

            if (!Array.isArray(insumos)) {
                throw new Error(
                    'La respuesta de inventario no tiene un formato válido.'
                );
            }

            // verifica que los insumos tengan una sucursal identificada
            const insumosSinSucursal = insumos.some((item) => {

                const id = Number(
                    item.branchId ?? item.id_sucursal
                );

                return !Number.isSafeInteger(id) || id <= 0;
            });

            if (insumosSinSucursal) {
                throw new Error(
                    'No se pudo identificar la sucursal de los insumos.'
                );
            }

            // obtiene los insumos de la sucursal consultada
            const insumosSucursal = insumos.filter(
                (item) => Number(
                    item.branchId ?? item.id_sucursal
                ) === sucursalId
            );

            // Identifica los insumos agotados o con stock bajo.
            const alertas = insumosSucursal
                .map((item) => {
                    const cantidad = Number(item.quantity);
                    const minimo = Number(item.minimumQuantity);

                    return {
                        ...item,
                        quantity: cantidad,
                        minimumQuantity: minimo,
                        estado: cantidad <= 0
                            ? 'agotado'
                            : 'bajo',
                    };
                })
                .filter((item) =>
                    Number.isFinite(item.quantity) &&
                    Number.isFinite(item.minimumQuantity) &&
                    item.quantity <= item.minimumQuantity
                );

            setEstado({
                loading: false,
                alertas,
                totalInsumos: insumosSucursal.length,
                error: null,
            });

        } catch (error) {

            // ignora errores de consultas anteriores
            if (!consultaVigente()) return;

            setEstado({
                loading: false,
                alertas: [],
                totalInsumos: 0,
                error:
                    error.message ||
                    'No se pudieron cargar las alertas de stock.',
            });
        }
    }, []);

    useEffect(() => {
        // Consulta las alertas al montar el componente.
        cargarAlertas();

        const actualizarAlertas = () => cargarAlertas();

        // limpia las alertas cuando cambia la sesion o sucursal
        const reiniciarAlertas = () => {

            versionConsulta.current++;

            setEstado({
                loading: true,
                alertas: [],
                totalInsumos: 0,
                error: null,
            });

            cargarAlertas();
        };

        // Escucha las notificaciones de cambios en inventario.
        window.addEventListener(
            EVENTO_INVENTARIO,
            actualizarAlertas
        );

        // escucha los cambios de sesion y sucursal
        window.addEventListener(
            EVENTO_SESION_ACTUALIZADA,
            reiniciarAlertas
        );

        // Detecta cambios realizados desde otras pestañas.
        window.addEventListener(
            'storage',
            actualizarAlertas
        );

        // Actualiza las alertas al regresar a la aplicación.
        window.addEventListener(
            'focus',
            actualizarAlertas
        );

        // Elimina los eventos al desmontar el componente.
        return () => {

            // invalida las consultas pendientes
            versionConsulta.current++;

            window.removeEventListener(
                EVENTO_INVENTARIO,
                actualizarAlertas
            );

            window.removeEventListener(
                EVENTO_SESION_ACTUALIZADA,
                reiniciarAlertas
            );

            window.removeEventListener(
                'storage',
                actualizarAlertas
            );

            window.removeEventListener(
                'focus',
                actualizarAlertas
            );
        };
    }, [cargarAlertas]);

    // Conserva la interfaz pública del hook compartido.
    return {
        ...estado,
        recargar: cargarAlertas,
    };
}