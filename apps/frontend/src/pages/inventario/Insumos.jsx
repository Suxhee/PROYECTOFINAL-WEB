import { useMemo, useState } from 'react';
import {
    Alert, Badge, Button, Card, CardBody,
    Input, Spinner, Table, Form, FormGroup,
    Label, Row, Col,
} from 'reactstrap';

import InsumoForm from './InsumoForm.jsx';
import useInsumos from '../../hooks/useInsumos.js';

import { obtenerSesion } from '../../api/session.js';

import {
    puedeAdministrarInventario,
    puedeAjustarInventario,
} from '../../utils/permisos.js';

export default function Insumos() {

    // obtiene los permisos del usuario
    const usuario = obtenerSesion()?.user;

    const puedeAdministrar =
        puedeAdministrarInventario(usuario);

    const puedeAjustar =
        puedeAjustarInventario(usuario);

    const mostrarAcciones =
        puedeAdministrar || puedeAjustar;

    const {
        loading, data, error, guardando,
        agregar, actualizar, eliminar,
        ajustar, recargar,
    } = useInsumos();

    const [busqueda, setBusqueda] = useState('');
    const [insumoSeleccionado, setInsumoSeleccionado] = useState(null);
    const [mostrarFormulario, setMostrarFormulario] = useState(false);
    const [mensaje, setMensaje] = useState('');

    // estados del formulario de ajuste
    const [insumoAjuste, setInsumoAjuste] = useState(null);
    const [cantidadReal, setCantidadReal] = useState('');
    const [notaAjuste, setNotaAjuste] = useState('');
    const [errorAjuste, setErrorAjuste] = useState('');

    // Filtra los registros según el nombre del insumo.
    const insumosFiltrados = useMemo(() => {
        const texto = busqueda.toLowerCase().trim();

        return data.filter(item =>
            item.name?.toLowerCase().includes(texto)
        );
    }, [data, busqueda]);

    // cierra el formulario de ajuste
    const cerrarAjuste = () => {
        setInsumoAjuste(null);
        setCantidadReal('');
        setNotaAjuste('');
        setErrorAjuste('');
    };

    // Abre el formulario para registrar o editar.
    const abrirFormulario = (insumo = null) => {
        if (!puedeAdministrar) return;

        cerrarAjuste();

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
        if (!puedeAdministrar) return;

        if (insumoSeleccionado) {
            await actualizar(insumoSeleccionado.id, datos);

            setMensaje(
                'El insumo se actualizó correctamente.'
            );
        } else {
            await agregar(datos);

            setMensaje(
                'El insumo se registró correctamente.'
            );
        }

        cerrarFormulario();
    };

    const eliminarRegistro = async (insumo) => {
        if (!puedeAdministrar) return;

        if (!window.confirm(
            `¿Deseas eliminar el insumo "${insumo.name}"?`
        )) {
            return;
        }

        setMensaje('');

        try {
            await eliminar(insumo.id);

            setMensaje(
                'El insumo se eliminó correctamente.'
            );
        } catch (err) {
            setMensaje(
                `No se pudo eliminar el insumo: ${err.message}`
            );
        }
    };

    // abre el formulario de ajuste dentro de la pagina
    const abrirAjuste = (insumo) => {
        if (!puedeAjustar) return;

        cerrarFormulario();

        setInsumoAjuste(insumo);
        setCantidadReal(String(insumo.quantity ?? 0));
        setNotaAjuste('');
        setErrorAjuste('');
        setMensaje('');
    };

    // valida y registra el conteo fisico
    const confirmarAjuste = async (event) => {
        event.preventDefault();

        if (!puedeAjustar || !insumoAjuste || guardando) {
            return;
        }

        setErrorAjuste('');

        const cantidad = Number(cantidadReal);

        if (
            !cantidadReal.trim() ||
            !Number.isFinite(cantidad) ||
            cantidad < 0 ||
            cantidad > 99999999999
        ) {
            return setErrorAjuste(
                'Ingresa una existencia válida.'
            );
        }

        if (!/^\d+(\.\d{1,3})?$/.test(cantidadReal)) {
            return setErrorAjuste(
                'La cantidad debe tener como máximo tres decimales.'
            );
        }

        if (cantidad === Number(insumoAjuste.quantity)) {
            return setErrorAjuste(
                'La cantidad ingresada es igual a la existencia actual.'
            );
        }

        if (!notaAjuste.trim()) {
            return setErrorAjuste(
                'El motivo del ajuste es obligatorio.'
            );
        }

        if (notaAjuste.trim().length > 300) {
            return setErrorAjuste(
                'El motivo no puede superar los 300 caracteres.'
            );
        }

        try {
            await ajustar(
                insumoAjuste.id,
                cantidad,
                notaAjuste.trim()
            );

            cerrarAjuste();

            setMensaje(
                'Las existencias se ajustaron correctamente.'
            );
        } catch (err) {
            setErrorAjuste(
                err.message || 'No se pudo ajustar el stock.'
            );
        }
    };

    // Estados de carga y error de la consulta.
    if (loading && !insumoAjuste) {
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

    if (error && !insumoAjuste) {
        return (
            <Alert color="danger">
                <p className="mb-2">{error}</p>

                <Button
                    color="danger"
                    outline
                    size="sm"
                    onClick={recargar}
                >
                    Reintentar
                </Button>
            </Alert>
        );
    }

    return (
        <section>
            {mensaje && (
                <Alert
                    color={
                        mensaje.startsWith('No se pudo')
                            ? 'danger'
                            : 'success'
                    }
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
                                {puedeAdministrar
                                    ? 'Gestiona las existencias del restaurante.'
                                    : puedeAjustar
                                        ? 'Consulta y ajusta las existencias del restaurante.'
                                        : 'Consulta las existencias del restaurante.'}
                            </p>
                        </div>

                        {puedeAdministrar && (
                            <Button
                                color="primary"
                                onClick={() => abrirFormulario()}
                                disabled={guardando}
                            >
                                + Nuevo insumo
                            </Button>
                        )}
                    </div>

                    {/* Formulario de registro y edición. */}
                    {puedeAdministrar && mostrarFormulario && (
                        <Card className="mb-4">
                            <CardBody>
                                <h3 className="mb-3">
                                    {insumoSeleccionado
                                        ? 'Editar insumo'
                                        : 'Nuevo insumo'}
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

                    {/* formulario de ajuste dentro de la pagina */}
                    {puedeAjustar && insumoAjuste && (
                        <Card className="mb-4">
                            <CardBody>
                                <h3 className="mb-3">
                                    Ajustar existencias
                                </h3>

                                <Form onSubmit={confirmarAjuste}>

                                    {errorAjuste && (
                                        <Alert color="danger">
                                            {errorAjuste}
                                        </Alert>
                                    )}

                                    <Row>
                                        <Col xs={12}>
                                            <FormGroup>
                                                <Label for="ajuste-nombre">
                                                    Nombre del insumo
                                                </Label>

                                                <Input
                                                    id="ajuste-nombre"
                                                    value={insumoAjuste.name}
                                                    readOnly
                                                />
                                            </FormGroup>
                                        </Col>

                                        <Col xs={12} md={6}>
                                            <FormGroup>
                                                <Label for="ajuste-existencia">
                                                    Existencia actual
                                                </Label>

                                                <Input
                                                    id="ajuste-existencia"
                                                    value={insumoAjuste.quantity}
                                                    readOnly
                                                />
                                            </FormGroup>
                                        </Col>

                                        <Col xs={12} md={6}>
                                            <FormGroup>
                                                <Label for="ajuste-cantidad">
                                                    Existencia real
                                                </Label>

                                                <Input
                                                    id="ajuste-cantidad"
                                                    type="number"
                                                    min="0"
                                                    max="99999999999"
                                                    step="0.001"
                                                    value={cantidadReal}
                                                    disabled={guardando}
                                                    onChange={event => {
                                                        setCantidadReal(
                                                            event.target.value
                                                        );
                                                        setErrorAjuste('');
                                                    }}
                                                    required
                                                />
                                            </FormGroup>
                                        </Col>

                                        <Col xs={12} md={6}>
                                            <FormGroup>
                                                <Label for="ajuste-unidad">
                                                    Unidad de medida
                                                </Label>

                                                <Input
                                                    id="ajuste-unidad"
                                                    value={insumoAjuste.unit}
                                                    readOnly
                                                />
                                            </FormGroup>
                                        </Col>

                                        <Col xs={12} md={6}>
                                            <FormGroup>
                                                <Label for="ajuste-minimo">
                                                    Existencia mínima
                                                </Label>

                                                <Input
                                                    id="ajuste-minimo"
                                                    value={
                                                        insumoAjuste.minimumQuantity ??
                                                        insumoAjuste.minimunQuantity ?? 0
                                                    }
                                                    readOnly
                                                />
                                            </FormGroup>
                                        </Col>

                                        <Col xs={12}>
                                            <FormGroup>
                                                <Label for="ajuste-nota">
                                                    Motivo del ajuste
                                                </Label>

                                                <Input
                                                    id="ajuste-nota"
                                                    type="textarea"
                                                    rows={2}
                                                    maxLength={300}
                                                    placeholder="Describe el motivo del ajuste..."
                                                    value={notaAjuste}
                                                    disabled={guardando}
                                                    onChange={event => {
                                                        setNotaAjuste(
                                                            event.target.value
                                                        );
                                                        setErrorAjuste('');
                                                    }}
                                                    required
                                                />
                                            </FormGroup>
                                        </Col>
                                    </Row>

                                    <div className="d-flex flex-wrap justify-content-end gap-2 mt-2">
                                        <Button
                                            color="secondary"
                                            outline
                                            type="button"
                                            onClick={cerrarAjuste}
                                            disabled={guardando}
                                        >
                                            Cancelar
                                        </Button>

                                        <Button
                                            color="primary"
                                            type="submit"
                                            disabled={guardando}
                                        >
                                            {guardando
                                                ? 'Guardando...'
                                                : 'Guardar cambios'}
                                        </Button>
                                    </div>
                                </Form>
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
                            onChange={event =>
                                setBusqueda(event.target.value)
                            }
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

                                    {mostrarAcciones && (
                                        <th>Acciones</th>
                                    )}
                                </tr>
                            </thead>

                            <tbody>
                                {insumosFiltrados.map(insumo => {
                                    const cantidad = Number(
                                        insumo.quantity ?? 0
                                    );

                                    const minimo = Number(
                                        insumo.minimumQuantity ??
                                        insumo.minimunQuantity ?? 0
                                    );

                                    const cantidadSegura =
                                        Number.isFinite(cantidad)
                                            ? cantidad : 0;

                                    const minimoSeguro =
                                        Number.isFinite(minimo)
                                            ? minimo : 0;

                                    // Diferencia existencias normales, bajas y agotadas.
                                    const agotado =
                                        cantidadSegura <= 0;

                                    const bajoStock =
                                        cantidadSegura <= minimoSeguro;

                                    const color = agotado
                                        ? 'danger'
                                        : bajoStock
                                            ? 'warning'
                                            : 'success';

                                    const estado = agotado
                                        ? 'Agotado'
                                        : bajoStock
                                            ? 'Stock bajo'
                                            : 'Disponible';

                                    return (
                                        <tr key={insumo.id}>
                                            <td className="fw-medium">
                                                {insumo.name}
                                            </td>

                                            <td>{cantidadSegura}</td>
                                            <td>{insumo.unit}</td>
                                            <td>{minimoSeguro}</td>

                                            <td>
                                                <Badge color={color}>
                                                    {estado}
                                                </Badge>
                                            </td>

                                            {mostrarAcciones && (
                                                <td>
                                                    <div className="d-flex flex-wrap gap-2">

                                                        {puedeAdministrar && (
                                                            <Button
                                                                color="secondary"
                                                                size="sm"
                                                                disabled={guardando}
                                                                onClick={() =>
                                                                    abrirFormulario(insumo)
                                                                }
                                                            >
                                                                Editar
                                                            </Button>
                                                        )}

                                                        {puedeAjustar && (
                                                            <Button
                                                                color="primary"
                                                                outline
                                                                size="sm"
                                                                disabled={guardando}
                                                                onClick={() =>
                                                                    abrirAjuste(insumo)
                                                                }
                                                            >
                                                                Ajustar stock
                                                            </Button>
                                                        )}

                                                        {puedeAdministrar && (
                                                            <Button
                                                                color="danger"
                                                                size="sm"
                                                                outline
                                                                disabled={guardando}
                                                                onClick={() =>
                                                                    eliminarRegistro(insumo)
                                                                }
                                                            >
                                                                Eliminar
                                                            </Button>
                                                        )}

                                                    </div>
                                                </td>
                                            )}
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