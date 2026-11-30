import { obtenerSesion } from '../../api/session.js';
import { puedeAdministrarProductos } from '../../utils/permisos.js';
import { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Card, CardBody, Form,
    FormGroup, Input, Label, Spinner, Table,
} from 'reactstrap';

import {
    listarInsumos, listarProductos, listarRecetas,
    crearReceta, actualizarReceta, eliminarReceta,
    EVENTO_INVENTARIO,
} from '../../api/inventario.js';

const FORMULARIO_INICIAL = {
    productoId: '',
    insumoId: '',
    cantidad: '',
};

// Administración de los ingredientes necesarios para elaborar productos.
export default function RecetaEditor() {
    // verifica si el usuario puede modificar productos y recetas
    const puedeAdministrar = puedeAdministrarProductos(obtenerSesion()?.user);

    const [productos, setProductos] = useState([]);
    const [insumos, setInsumos] = useState([]);
    const [listaRecetas, setListaRecetas] = useState([]);

    const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
    const [recetaEditando, setRecetaEditando] = useState(null);
    const [filtroProducto, setFiltroProducto] = useState('');

    const [loading, setLoading] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [errorCarga, setErrorCarga] = useState('');
    const [error, setError] = useState('');
    const [mensaje, setMensaje] = useState('');

    // Consulta simultáneamente los datos necesarios para las recetas.
    const cargarDatos = useCallback(async () => {
        setLoading(true);
        setErrorCarga('');

        try {
            const datos = await Promise.all([
                listarProductos(), listarInsumos(), listarRecetas(),
            ]);

            if (!datos.every(Array.isArray)) {
                throw new Error('Los datos recibidos no tienen un formato válido.');
            }

            setProductos(datos[0]);
            setInsumos(datos[1]);
            setListaRecetas(datos[2]);
        } catch (err) {
            setErrorCarga(err.message || 'No se pudieron cargar las recetas.');
        } finally {
            setLoading(false);
        }
    }, []);

    // Actualiza los datos cuando se producen cambios en inventario.
    useEffect(() => {
        cargarDatos();

        const eventos = [EVENTO_INVENTARIO, 'storage', 'focus'];

        eventos.forEach(evento => window.addEventListener(evento, cargarDatos));

        return () => {
            eventos.forEach(evento => window.removeEventListener(evento, cargarDatos));
        };
    }, [cargarDatos]);

    const productosElaborados = productos.filter(
        producto => producto.tipo === 'elaborado'
    );

    const insumoSeleccionado = insumos.find(
        insumo => String(insumo.id) === formulario.insumoId
    );

    const recetasFiltradas = listaRecetas.filter(receta =>
        !filtroProducto || String(receta.productoId) === filtroProducto
    );

    const manejarCambio = ({ target }) => {
        setFormulario(actual => ({
            ...actual,
            [target.name]: target.value,
        }));

        setError('');
        setMensaje('');
    };

    const cancelarEdicion = () => {
        setFormulario({ ...FORMULARIO_INICIAL });
        setRecetaEditando(null);
        setError('');
    };

    // Valida las referencias, cantidades e ingredientes duplicados.
    const manejarSubmit = async (event) => {
        event.preventDefault();
        if (!puedeAdministrar) return;
        setError('');
        setMensaje('');

        const producto = productosElaborados.find(
            item => String(item.id) === formulario.productoId
        );

        const cantidad = Number(formulario.cantidad);

        if (!producto || !insumoSeleccionado) {
            return setError('Selecciona un producto elaborado y un insumo válido.');
        }

        if (!formulario.cantidad.trim() || !Number.isFinite(cantidad) || cantidad < 0.001) {
            return setError('Ingresa una cantidad mayor o igual a 0.001.');
        }

        const duplicado = listaRecetas.some(receta =>
            String(receta.productoId) === formulario.productoId &&
            String(receta.insumoId) === formulario.insumoId &&
            String(receta.id) !== String(recetaEditando)
        );

        if (duplicado) {
            return setError('Este ingrediente ya pertenece a la receta.');
        }

        setGuardando(true);

        try {
            const datos = {
                productoId: producto.id,
                insumoId: insumoSeleccionado.id,
                cantidad,
                unidad: insumoSeleccionado.unit,
            };

            if (recetaEditando !== null) {
                await actualizarReceta(recetaEditando, datos);
            } else {
                await crearReceta(datos);
            }

            setMensaje('Ingrediente guardado correctamente.');
            cancelarEdicion();
            await cargarDatos();
        } catch (err) {
            setError(err.message || 'No se pudo guardar el ingrediente.');
        } finally {
            setGuardando(false);
        }
    };

    // Recupera los datos del ingrediente seleccionado.
    const editarReceta = (receta) => {
        if (!puedeAdministrar) return;
        setRecetaEditando(receta.id);
        setFormulario({
            productoId: String(receta.productoId),
            insumoId: String(receta.insumoId),
            cantidad: String(receta.cantidad),
        });
        setError('');
        setMensaje('');
    };

    const manejarEliminarReceta = async (id) => {
        if (!puedeAdministrar) return;
        if (!window.confirm('¿Deseas eliminar este ingrediente?')) return;

        setGuardando(true);
        setError('');
        setMensaje('');

        try {
            await eliminarReceta(id);

            if (recetaEditando === id) cancelarEdicion();

            setMensaje('Ingrediente eliminado correctamente.');
            await cargarDatos();
        } catch (err) {
            setError(err.message || 'No se pudo eliminar el ingrediente.');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <Card>
            <CardBody>
                <header className="mb-3">
                    <h2 className="mb-1">Recetas</h2>
                    <p className="text-muted mb-0">{puedeAdministrar ? 'Administra los ingredientes de cada producto elaborado.' : 'Consulta los ingredientes de cada producto elaborado.'}</p>
                </header>

                {mensaje && <Alert color="success">{mensaje}</Alert>}
                {error && <Alert color="danger">{error}</Alert>}

                <Alert color="info">
                    Las recetas se asignan únicamente a productos elaborados.
                </Alert>

                {loading ? (
                    <div className="text-center py-4"><Spinner /></div>
                ) : errorCarga ? (
                    <Alert color="danger">
                        {errorCarga}
                        <Button color="danger" outline size="sm" className="ms-2"
                            onClick={cargarDatos}>Reintentar</Button>
                    </Alert>
                ) : (
                    <>
                        {!productosElaborados.length && (
                            <Alert color="warning">
                                No hay productos clasificados como elaborados.
                            </Alert>
                        )}

                        {puedeAdministrar && !insumos.length && (
                            <Alert color="warning">
                                Registra insumos antes de crear una receta.
                            </Alert>
                        )}

                        {puedeAdministrar && (
                            <Card className="mb-4">
                                <CardBody>
                                    <h3 className="mb-3">{recetaEditando !== null
                                        ? 'Editar ingrediente' : 'Agregar ingrediente'}</h3>

                                    <Form onSubmit={manejarSubmit}>
                                        <div className="row">
                                            <FormGroup className="col-md-6">
                                                <Label for="receta-producto">Producto elaborado</Label>
                                                <Input id="receta-producto" name="productoId" type="select"
                                                    value={formulario.productoId}
                                                    onChange={manejarCambio} disabled={guardando}>
                                                    <option value="">Selecciona un producto</option>
                                                    {productosElaborados.map(producto => (
                                                        <option key={producto.id} value={producto.id}>
                                                            {producto.nombre}
                                                            {producto.activo === false ? ' (Inactivo)' : ''}
                                                        </option>
                                                    ))}
                                                </Input>
                                            </FormGroup>

                                            <FormGroup className="col-md-6">
                                                <Label for="receta-insumo">Insumo</Label>
                                                <Input id="receta-insumo" name="insumoId" type="select"
                                                    value={formulario.insumoId}
                                                    onChange={manejarCambio} disabled={guardando}>
                                                    <option value="">Selecciona un insumo</option>
                                                    {insumos.map(insumo => (
                                                        <option key={insumo.id} value={insumo.id}>
                                                            {insumo.name}
                                                        </option>
                                                    ))}
                                                </Input>
                                            </FormGroup>

                                            <FormGroup className="col-md-6">
                                                <Label for="receta-cantidad">Cantidad por producto</Label>
                                                <Input id="receta-cantidad" name="cantidad" type="number"
                                                    min="0.001" step="0.001" value={formulario.cantidad}
                                                    onChange={manejarCambio} disabled={guardando} />
                                            </FormGroup>

                                            <FormGroup className="col-md-6">
                                                <Label for="receta-unidad">Unidad de medida</Label>
                                                <Input id="receta-unidad"
                                                    value={insumoSeleccionado?.unit || ''}
                                                    placeholder="Selecciona un insumo" readOnly />
                                            </FormGroup>
                                        </div>

                                        <div className="d-flex flex-wrap justify-content-end gap-2">
                                            <Button color="primary" type="submit"
                                                disabled={guardando || !productosElaborados.length || !insumos.length}>
                                                {guardando ? 'Guardando...' : recetaEditando !== null
                                                    ? 'Guardar cambios' : 'Agregar ingrediente'}
                                            </Button>

                                            {recetaEditando !== null && (
                                                <Button color="secondary" outline type="button"
                                                    onClick={cancelarEdicion} disabled={guardando}>
                                                    Cancelar
                                                </Button>
                                            )}
                                        </div>
                                    </Form>
                                </CardBody>
                            </Card>
                        )}

                        <h3>Ingredientes registrados</h3>

                        <FormGroup className="col-12 col-md-6">
                            <Label for="filtro-receta">Filtrar por producto</Label>
                            <Input id="filtro-receta" type="select" value={filtroProducto}
                                onChange={e => setFiltroProducto(e.target.value)}>
                                <option value="">Todos los productos</option>
                                {productos.map(producto => (
                                    <option key={producto.id} value={producto.id}>
                                        {producto.nombre}
                                    </option>
                                ))}
                            </Input>
                        </FormGroup>

                        {/* Relaciona los identificadores con los nombres del catálogo. */}
                        {!recetasFiltradas.length ? (
                            <div className="inventario-empty">No hay ingredientes registrados para esta selección.</div>
                        ) : (
                        <Table responsive hover className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th>Producto</th>
                                    <th>Insumo</th>
                                    <th>Cantidad</th>
                                    <th>Unidad</th>
                                    {puedeAdministrar && <th>Acciones</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {recetasFiltradas.map(receta => {
                                    const producto = productos.find(
                                        item => String(item.id) === String(receta.productoId)
                                    );

                                    const insumo = insumos.find(
                                        item => String(item.id) === String(receta.insumoId)
                                    );

                                    return (
                                        <tr key={receta.id}>
                                            <td>{producto?.nombre || 'Producto no encontrado'}</td>
                                            <td>{insumo?.name || 'Insumo no encontrado'}</td>
                                            <td>{receta.cantidad}</td>
                                            <td>{receta.unidad || insumo?.unit || 'Sin unidad'}</td>
                                            {puedeAdministrar && (
                                                <td>
                                                    <div className="d-flex gap-2">
                                                        <Button color="secondary" size="sm"
                                                            onClick={() => editarReceta(receta)}
                                                            disabled={guardando}>
                                                            Editar
                                                        </Button>
                                                        <Button color="danger" outline size="sm"
                                                            onClick={() => manejarEliminarReceta(receta.id)}
                                                            disabled={guardando}>
                                                            Eliminar
                                                        </Button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                        )}
                    </>
                )}
            </CardBody>
        </Card>
    );
}
