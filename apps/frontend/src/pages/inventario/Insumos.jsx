import { useMemo, useState } from 'react';
import {
    Alert, Badge, Button, Card, CardBody,
    Input, Spinner, Table,
} from 'reactstrap';

import InsumoForm from './InsumoForm.jsx';
import useInsumos from '../../hooks/useInsumos.js';

export default function Insumos() {
    const {
        loading, data, error, guardando,
        agregar, actualizar, eliminar, recargar,
    } = useInsumos();

    const [busqueda, setBusqueda] = useState('');
    const [insumoSeleccionado, setInsumoSeleccionado] = useState(null);
    const [mostrarFormulario, setMostrarFormulario] = useState(false);
    const [mensaje, setMensaje] = useState('');

    // Filtra los registros según el nombre del insumo.
    const insumosFiltrados = useMemo(() => {
        const texto = busqueda.toLowerCase().trim();
        return data.filter(item =>
            item.name?.toLowerCase().includes(texto)
        );
    }, [data, busqueda]);

    // Abre el formulario para registrar o editar.
    const abrirFormulario = (insumo = null) => {
        setInsumoSeleccionado(insumo);
        setMostrarFormulario(true);
        setMensaje('');
    };

    const cerrarFormulario = () => {
        setMostrarFormulario(false);
        setInsumoSeleccionado(null);
    };

    // Guarda los datos mediante las operaciones del hook.
    const guardar = async (datos) => {
        if (insumoSeleccionado) {
            await actualizar(insumoSeleccionado.id, datos);
            setMensaje('El insumo se actualizó correctamente.');
        } else {
            await agregar(datos);
            setMensaje('El insumo se registró correctamente.');
        }

        cerrarFormulario();
    };

    const eliminarRegistro = async (insumo) => {
        if (!window.confirm(`¿Deseas eliminar el insumo "${insumo.name}"?`)) {
            return;
        }

        setMensaje('');

        try {
            await eliminar(insumo.id);
            setMensaje('El insumo se eliminó correctamente.');
        } catch (err) {
            setMensaje(`No se pudo eliminar el insumo: ${err.message}`);
        }
    };

    // Estados de carga y error de la consulta.
    if (loading) {
        return (
            <Card>
                <CardBody className="text-center py-4">
                    <Spinner color="primary" />
                    <p className="text-secondary mt-2 mb-0">
                        Cargando insumos...
                    </p>
                </CardBody>
            </Card>
        );
    }

    if (error) {
        return (
            <Alert color="danger">
                <p className="mb-2">{error}</p>
                <Button color="danger" outline size="sm" onClick={recargar}>
                    Reintentar
                </Button>
            </Alert>
        );
    }

    return (
        <section>
            {mensaje && (
                <Alert
                    color={mensaje.startsWith('No se pudo') ? 'danger' : 'success'}
                    toggle={() => setMensaje('')}
                >
                    {mensaje}
                </Alert>
            )}

            <Card>
                <CardBody>
                    {/* Encabezado y acción principal de la sección. */}
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                        <div>
                            <h2 className="mb-1">Insumos</h2>
                            <p className="text-secondary mb-0">
                                Gestiona las existencias del restaurante.
                            </p>
                        </div>

                        <Button
                            color="primary"
                            onClick={() => abrirFormulario()}
                            disabled={guardando}
                        >
                            + Nuevo insumo
                        </Button>
                    </div>

                    {/* Formulario de registro y edición. */}
                    {mostrarFormulario && (
                        <Card className="mb-4">
                            <CardBody>
                                <h3 className="mb-3">
                                    {insumoSeleccionado ? 'Editar insumo' : 'Nuevo insumo'}
                                </h3>

                                <InsumoForm
                                    insumo={insumoSeleccionado}
                                    insumos={data}
                                    onSubmit={guardar}
                                    onCancel={cerrarFormulario}
                                    loading={guardando}
                                />
                            </CardBody>
                        </Card>
                    )}

                    {/* Buscador y cantidad de registros. */}
                    <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
                        <Input
                            className="flex-grow-1 w-auto"
                            type="search"
                            aria-label="Buscar insumo"
                            placeholder="Buscar por nombre..."
                            value={busqueda}
                            onChange={event => setBusqueda(event.target.value)}
                        />

                        <span className="text-secondary small">
                            {insumosFiltrados.length} registro(s)
                        </span>
                    </div>

                    {insumosFiltrados.length === 0 ? (
                        <div className="inventario-empty">
                            {busqueda
                                ? 'No se encontraron insumos con ese nombre.'
                                : 'Todavía no hay insumos registrados.'}
                        </div>
                    ) : (
                        <Table responsive hover className="mb-0">
                            <thead>
                                <tr>
                                    <th>Insumo</th>
                                    <th>Existencia</th>
                                    <th>Unidad</th>
                                    <th>Mínimo</th>
                                    <th>Estado</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>

                            <tbody>
                                {insumosFiltrados.map(insumo => {
                                    const cantidad = Number(insumo.quantity ?? 0);
                                    const minimo = Number(
                                        insumo.minimumQuantity ??
                                        insumo.minimunQuantity ?? 0
                                    );

                                    const cantidadSegura = Number.isFinite(cantidad) ? cantidad : 0;
                                    const minimoSeguro = Number.isFinite(minimo) ? minimo : 0;

                                    // Diferencia existencias normales, bajas y agotadas.
                                    const agotado = cantidadSegura <= 0;
                                    const bajoStock = cantidadSegura <= minimoSeguro;

                                    const color = agotado
                                        ? 'danger' : bajoStock ? 'warning' : 'success';

                                    const estado = agotado
                                        ? 'Agotado' : bajoStock ? 'Stock bajo' : 'Disponible';

                                    return (
                                        <tr key={insumo.id}>
                                            <td className="fw-medium">{insumo.name}</td>
                                            <td>{cantidadSegura}</td>
                                            <td>{insumo.unit}</td>
                                            <td>{minimoSeguro}</td>
                                            <td>
                                                <Badge color={color}>{estado}</Badge>
                                            </td>
                                            <td>
                                                <div className="d-flex gap-2">
                                                    <Button
                                                        color="secondary"
                                                        size="sm"
                                                        disabled={guardando}
                                                        onClick={() => abrirFormulario(insumo)}
                                                    >
                                                        Editar
                                                    </Button>

                                                    <Button
                                                        color="danger"
                                                        size="sm"
                                                        outline
                                                        disabled={guardando}
                                                        onClick={() => eliminarRegistro(insumo)}
                                                    >
                                                        Eliminar
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                    )}
                </CardBody>
            </Card>
        </section>
    );
}