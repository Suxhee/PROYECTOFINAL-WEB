import { useEffect, useState } from 'react';

import {
    Modal,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Input,
    Button,
    Spinner,
    Alert
} from 'reactstrap';

import useSucursal from '../../hooks/useSucursal.js';
import './sucursal.css';

export default function SucursalModal({
    isOpen,
    toggle,
    motivoBloqueo = ''
}) {

    // obtiene los datos compartidos de las sucursales
    const {
        nombreSucursal,
        sucursales,
        sucursalId,
        puedeCambiarSucursal,
        cargando,
        cambiando,
        error,
        cargarSucursales,
        seleccionarSucursal,
        limpiarError
    } = useSucursal();

    // estados de la ventana
    const [busqueda, setBusqueda] = useState('');
    const [seleccionada, setSeleccionada] = useState(null);

    // prepara la ventana al abrirla
    useEffect(() => {

        if (!isOpen || !puedeCambiarSucursal) return;

        setBusqueda('');
        setSeleccionada(sucursalId);

        limpiarError();
        cargarSucursales();

    }, [
        isOpen,
        puedeCambiarSucursal,
        cargarSucursales,
        limpiarError
    ]);

    // actualiza la seleccion cuando cambia la sucursal
    useEffect(() => {

        setSeleccionada(sucursalId);

    }, [sucursalId]);

    // normaliza el texto para facilitar las busquedas
    const normalizarTexto = (valor) => {

        return String(valor ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    };

    const textoBusqueda = normalizarTexto(busqueda);

    // filtra las sucursales autorizadas y activas
    const sucursalesFiltradas = sucursales.filter(sucursal =>
        sucursal.activa &&
        [
            sucursal.nombre,
            sucursal.departamento,
            sucursal.direccion
        ].some(valor =>
            normalizarTexto(valor).includes(textoBusqueda)
        )
    );

    // valida que la sucursal seleccionada este disponible
    const seleccionValida = sucursales.some(sucursal =>
        sucursal.id === seleccionada &&
        sucursal.activa
    );

    // nombres para el resumen de la sucursal y la seleccion
    const actual = sucursales.find(s => s.id === sucursalId);
    const destino = sucursales.find(s => s.id === seleccionada);
    const nombreActual = nombreSucursal || actual?.nombre || 'Sucursal actual';

    // identifica si existe una operacion pendiente
    const cambioBloqueado = Boolean(motivoBloqueo);

    // determina si se puede confirmar el cambio
    const puedeConfirmar =
        puedeCambiarSucursal &&
        !cargando &&
        !cambiando &&
        !cambioBloqueado &&
        seleccionValida &&
        seleccionada !== sucursalId;

    // selecciona una sucursal
    const manejarSeleccion = (id) => {

        if (
            cargando ||
            cambiando ||
            !puedeCambiarSucursal ||
            cambioBloqueado
        ) {
            return;
        }

        setSeleccionada(id);
        limpiarError();
    };

    // cierra la ventana sin modificar la sucursal
    const manejarCerrar = () => {

        if (cambiando) return;

        setBusqueda('');
        setSeleccionada(sucursalId);
        limpiarError();

        toggle();
    };

    // confirma el cambio de sucursal
    const manejarConfirmar = async () => {

        if (!puedeConfirmar) return;

        const cambioExitoso = await seleccionarSucursal(
            seleccionada
        );

        // cierra la ventana si el servidor confirma el cambio
        if (cambioExitoso) {
            toggle();
        }
    };

    // evita mostrar el selector a usuarios sin permiso
    if (!puedeCambiarSucursal) {
        return null;
    }

    return (

        <Modal
            isOpen={isOpen}
            toggle={manejarCerrar}
            centered
            scrollable
            size="md"
            backdrop={cambiando ? 'static' : true}
            keyboard={!cambiando}
            className="sucursal-modal"
        >

            <ModalHeader
                toggle={
                    cambiando
                        ? undefined
                        : manejarCerrar
                }
            >
                Cambiar sucursal
            </ModalHeader>

            <ModalBody aria-busy={cargando || cambiando}>

                <p className="sucursal-descripcion">
                    Selecciona la sucursal que deseas consultar.
                </p>

                {/* informacion de la sucursal consultada */}
                <section className="sucursal-contexto" aria-label="Sucursal actual">
                    <div className="sucursal-contexto-principal">
                        <div className="sucursal-contexto-icono" aria-hidden="true">
                            <svg
                                width="24"
                                height="24"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                >
                                <path d="M3 9l2-5h14l2 5" />
                                <path d="M3 9v2a3 3 0 0 0 6 0V9" />
                                <path d="M9 9v2a3 3 0 0 0 6 0V9" />
                                <path d="M15 9v2a3 3 0 0 0 6 0V9" />
                                <path d="M5 14v7h14v-7" />
                                <path d="M10 21v-5h4v5" />
                            </svg>
                        </div>
                        <div className="sucursal-contexto-datos">
                            <span className="sucursal-contexto-label">SUCURSAL ACTUAL</span>
                            <strong>{nombreActual}</strong>
                            {actual?.departamento && <small>{actual.departamento}</small>}
                        </div>
                        <span className="sucursal-contexto-estado">Activa</span>
                    </div>
                </section>

                {/* mensaje de operaciones pendientes */}
                {cambioBloqueado && (

                    <Alert color="warning" role="alert">
                        {motivoBloqueo}
                    </Alert>

                )}

                {/* mensaje de error */}
                {error && (

                    <Alert color="danger" role="alert">

                        {error}

                        {!cambiando && (

                            <Button
                                color="link"
                                size="sm"
                                onClick={cargarSucursales}
                                disabled={cargando}
                            >
                                Reintentar
                            </Button>

                        )}

                    </Alert>

                )}

                {/* buscador de sucursales */}
                <div className="sucursal-buscador">

                    <Input
                        type="search"
                        placeholder="Buscar sucursal..."
                        aria-label="Buscar sucursal"
                        value={busqueda}
                        onChange={(e) =>
                            setBusqueda(e.target.value)
                        }
                        disabled={cargando || cambiando}
                    />

                </div>

                {/* estado de carga */}
                {cargando ? (

                    <div
                        className="sucursal-estado"
                        role="status"
                    >

                        <Spinner size="sm" />

                        <span>
                            Cargando sucursales...
                        </span>

                    </div>

                ) : (

                    <div
                        className="sucursal-lista"
                        role="group"
                        aria-label="Sucursales disponibles"
                    >

                        {sucursalesFiltradas.map(sucursal => {

                            const esActual =
                                sucursal.id === sucursalId;


                            const esSeleccionada =
                                sucursal.id === seleccionada;

                            return (

                                <button
                                    key={sucursal.id}
                                    type="button"
                                    className={
                                        `sucursal-tarjeta ${
                                            esSeleccionada
                                                ? 'seleccionada'
                                                : ''
                                        }`
                                    }
                                    onClick={() =>
                                        manejarSeleccion(sucursal.id)
                                    }
                                    aria-pressed={esSeleccionada}
                                    disabled={
                                        cambiando ||
                                        cambioBloqueado
                                    }
                                >

                                    {/* icono de la sucursal */}
                                    <div
                                        className="sucursal-icono"
                                        aria-hidden="true"
                                    >

                                        <svg
                                            width="24"
                                            height="24"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.7"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M3 9l2-5h14l2 5" />
                                            <path d="M3 9v2a3 3 0 0 0 6 0V9" />
                                            <path d="M9 9v2a3 3 0 0 0 6 0V9" />
                                            <path d="M15 9v2a3 3 0 0 0 6 0V9" />
                                            <path d="M5 14v7h14v-7" />
                                            <path d="M10 21v-5h4v5" />
                                        </svg>

                                    </div>

                                    {/* datos de la sucursal */}
                                    <div className="sucursal-informacion">

                                        <span className="sucursal-nombre">
                                            {sucursal.nombre}
                                        </span>

                                        {sucursal.departamento && (

                                            <span className="sucursal-departamento">
                                                {sucursal.departamento}
                                            </span>

                                        )}

                                        {sucursal.direccion && (

                                            <span className="sucursal-direccion">
                                                {sucursal.direccion}
                                            </span>

                                        )}


                                        {/* identifica la sucursal consultada */}
                                        {esActual && (

                                            <span className="sucursal-actual">
                                                Consultando actualmente
                                            </span>

                                        )}

                                    </div>

                                    {/* indicador de seleccion */}
                                    <span
                                        className={
                                            `sucursal-indicador ${
                                                esSeleccionada
                                                    ? 'activo'
                                                    : ''
                                            }`
                                        }
                                        aria-hidden="true"
                                    >
                                        {esSeleccionada ? '✓' : ''}
                                    </span>

                                </button>

                            );
                        })}

                        {/* mensaje cuando no hay resultados */}
                        {!error &&
                            sucursalesFiltradas.length === 0 && (

                                <div className="sucursal-estado">

                                    {textoBusqueda
                                        ? 'No se encontraron sucursales.'
                                        : 'No tienes sucursales disponibles.'
                                    }

                                </div>

                            )}

                    </div>

                )}

                {/* aviso sobre la asignacion laboral */}
                <div className="sucursal-aviso">

                    <span
                        className="sucursal-aviso-icono"
                        aria-hidden="true"
                    >
                        i
                    </span>

                    <p>
                        <strong>Antes de cambiar</strong>
                        Cambiar de sucursal modifica el contexto
                        de consulta del sistema, pero no cambia
                        tu asignación laboral. Las operaciones
                        estarán sujetas a tus permisos.
                    </p>

                </div>

            </ModalBody>

            <ModalFooter>
                {/* resumen del cambio antes de confirmar */}
                {seleccionValida && seleccionada !== sucursalId && (
                    <div className="sucursal-resumen" aria-live="polite">
                            <strong>{nombreActual}</strong>
                            <span aria-hidden="true">→</span>
                            <strong>{destino?.nombre}</strong>
                    </div>
                )}

                <Button
                    className="sucursal-cancelar"
                    onClick={manejarCerrar}
                    disabled={cambiando}
                >
                    Cancelar
                </Button>

                <Button
                    className="sucursal-confirmar"
                    onClick={manejarConfirmar}
                    disabled={!puedeConfirmar}
                >

                    {cambiando ? (

                        <>
                            <Spinner
                                size="sm"
                                className="me-2"
                            />

                            Cambiando sucursal...
                        </>

                    ) : (

                        'Cambiar sucursal'

                    )}

                </Button>

            </ModalFooter>

        </Modal>
    );
}
