import { useCallback, useEffect, useState } from 'react';
import {
    Alert, Badge, Button, Card, CardBody,
    FormGroup, Input, Label, Spinner, Table,
} from 'reactstrap';

import ProductoForm from './ProductoForm.jsx';

import {
    listarProductos, crearProducto, actualizarProducto,
    eliminarProducto, modoInventarioMock,
} from '../../api/inventario.js';

// Administración del catálogo de productos.
export default function Productos() {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [guardando, setGuardando] = useState(false);

    const [busqueda, setBusqueda] = useState('');
    const [filtroCategoria, setFiltroCategoria] = useState('');
    const [filtroTipo, setFiltroTipo] = useState('');
    const [filtroEstado, setFiltroEstado] = useState('');

    const [productoSeleccionado, setProductoSeleccionado] = useState(null);
    const [mostrarFormulario, setMostrarFormulario] = useState(false);
    const [mensaje, setMensaje] = useState('');
    const [error, setError] = useState('');
    const [errorCarga, setErrorCarga] = useState('');

    // Consulta el catálogo mediante la API del módulo.
    const cargarProductos = useCallback(async () => {
        setLoading(true);
        setErrorCarga('');

        try {
            const resultado = await listarProductos();

            if (!Array.isArray(resultado)) {
                throw new Error('La respuesta de productos no es válida.');
            }

            setData(resultado);
        } catch (err) {
            setErrorCarga(err.message || 'No se pudieron cargar los productos.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        cargarProductos();
    }, [cargarProductos]);

    // Obtiene las categorías existentes y aplica los filtros.
    const categorias = [...new Set(
        data.map(producto => producto.categoria).filter(Boolean)
    )].sort();

    const productosFiltrados = data.filter(producto => {
        const activo = producto.activo ?? true;

        return (
            (producto.nombre ?? '').toLowerCase()
                .includes(busqueda.trim().toLowerCase()) &&
            (!filtroCategoria || producto.categoria === filtroCategoria) &&
            (!filtroTipo || producto.tipo === filtroTipo) &&
            (!filtroEstado || activo === (filtroEstado === 'activo'))
        );
    });

    const limpiarFiltros = () => {
        setBusqueda('');
        setFiltroCategoria('');
        setFiltroTipo('');
        setFiltroEstado('');
    };

    // Abre el formulario para registrar o editar.
    const abrirFormulario = (producto = null) => {
        setProductoSeleccionado(producto);
        setMostrarFormulario(true);
        setMensaje('');
        setError('');
    };

    const cerrarFormulario = () => {
        setMostrarFormulario(false);
        setProductoSeleccionado(null);
    };

    // Guarda el producto y actualiza el catálogo.
    const guardar = async (datos) => {
        setGuardando(true);
        setMensaje('');
        setError('');

        try {
            if (productoSeleccionado) {
                await actualizarProducto(productoSeleccionado.id, datos);
            } else {
                await crearProducto(datos);
            }

            setMensaje(productoSeleccionado
                ? 'Producto actualizado correctamente.'
                : 'Producto registrado correctamente.');

            cerrarFormulario();
            await cargarProductos();
        } finally {
            setGuardando(false);
        }
    };

    // Elimina un producto después de solicitar confirmación.
    const manejarEliminarProducto = async (producto) => {
        if (!window.confirm(`¿Deseas eliminar "${producto.nombre}"?`)) return;

        setGuardando(true);
        setMensaje('');
        setError('');

        try {
            await eliminarProducto(producto.id);
            setMensaje('Producto eliminado correctamente.');

            if (productoSeleccionado?.id === producto.id) {
                cerrarFormulario();
            }

            await cargarProductos();
        } catch (err) {
            setError(err.message || 'No se pudo eliminar el producto.');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <div>
            <div className="d-flex justify-content-between align-items-center mb-3">
                <h4>Catálogo de productos</h4>
                <Badge color={modoInventarioMock ? 'info' : 'primary'}>
                    {modoInventarioMock ? 'Modo demostración' : 'Modo API real'}
                </Badge>
            </div>

            {mensaje && <Alert color="success">{mensaje}</Alert>}
            {error && <Alert color="danger">{error}</Alert>}

            {errorCarga && (
                <Alert color="danger">
                    {errorCarga}
                    <Button color="danger" outline size="sm" className="ms-2"
                        onClick={cargarProductos} disabled={loading}>
                        Reintentar
                    </Button>
                </Alert>
            )}

            {mostrarFormulario && (
                <Card className="mb-3">
                    <CardBody>
                        <h5>{productoSeleccionado ? 'Editar producto' : 'Registrar producto'}</h5>
                        <ProductoForm producto={productoSeleccionado}
                            onSubmit={guardar} onCancel={cerrarFormulario}
                            loading={guardando} />
                    </CardBody>
                </Card>
            )}

            {/* Controles de búsqueda y clasificación. */}
            <div className="row g-3 mb-3">
                <FormGroup className="col-md-6 col-lg-3">
                    <Label for="buscar-producto">Buscar producto</Label>
                    <Input id="buscar-producto" type="search"
                        value={busqueda} placeholder="Nombre del producto"
                        onChange={e => setBusqueda(e.target.value)} />
                </FormGroup>

                <FormGroup className="col-md-6 col-lg-3">
                    <Label for="filtro-categoria">Categoría</Label>
                    <Input id="filtro-categoria" type="select"
                        value={filtroCategoria}
                        onChange={e => setFiltroCategoria(e.target.value)}>
                        <option value="">Todas las categorías</option>
                        {categorias.map(categoria => (
                            <option key={categoria}>{categoria}</option>
                        ))}
                    </Input>
                </FormGroup>

                <FormGroup className="col-md-6 col-lg-3">
                    <Label for="filtro-tipo">Tipo</Label>
                    <Input id="filtro-tipo" type="select" value={filtroTipo}
                        onChange={e => setFiltroTipo(e.target.value)}>
                        <option value="">Todos los tipos</option>
                        <option value="elaborado">Elaborados</option>
                        <option value="empacado">De reventa</option>
                    </Input>
                </FormGroup>

                <FormGroup className="col-md-6 col-lg-3">
                    <Label for="filtro-estado">Estado</Label>
                    <Input id="filtro-estado" type="select" value={filtroEstado}
                        onChange={e => setFiltroEstado(e.target.value)}>
                        <option value="">Todos los estados</option>
                        <option value="activo">Activos</option>
                        <option value="inactivo">Inactivos</option>
                    </Input>
                </FormGroup>
            </div>

            <div className="d-flex justify-content-between flex-wrap gap-2 mb-3">
                <span className="text-muted">
                    Mostrando {productosFiltrados.length} de {data.length} productos.
                </span>

                <div className="d-flex gap-2">
                    <Button color="secondary" outline onClick={limpiarFiltros}>
                        Limpiar filtros
                    </Button>
                    <Button color="primary" onClick={() => abrirFormulario()}
                        disabled={loading || guardando || mostrarFormulario || Boolean(errorCarga)}>
                        Registrar producto
                    </Button>
                </div>
            </div>

            {/* Presenta el catálogo cuando finaliza la consulta. */}
            {loading ? (
                <div className="text-center py-4"><Spinner /></div>
            ) : !errorCarga && (
                <Table responsive hover striped className="align-middle">
                    <thead>
                        <tr>
                            <th>Producto</th>
                            <th>Categoría</th>
                            <th>Tipo</th>
                            <th>Precio</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {productosFiltrados.length === 0 && (
                            <tr>
                                <td colSpan={6} className="text-center text-muted">
                                    No se encontraron productos.
                                </td>
                            </tr>
                        )}

                        {productosFiltrados.map(producto => (
                            <tr key={producto.id}>
                                <td>{producto.nombre}</td>
                                <td>{producto.categoria || 'Sin categoría'}</td>
                                <td>
                                    {producto.tipo === 'elaborado' ? 'Elaborado'
                                        : producto.tipo === 'empacado' ? 'De reventa'
                                        : 'Sin clasificar'}
                                </td>
                                <td>
                                    {producto.precio != null &&
                                        Number.isFinite(Number(producto.precio))
                                        ? `$${Number(producto.precio).toFixed(2)}`
                                        : 'No disponible'}
                                </td>
                                <td>
                                    <Badge color={(producto.activo ?? true) ? 'success' : 'secondary'}>
                                        {(producto.activo ?? true) ? 'Activo' : 'Inactivo'}
                                    </Badge>
                                </td>
                                <td>
                                    <div className="d-flex gap-2">
                                        <Button color="primary" outline size="sm"
                                            onClick={() => abrirFormulario(producto)}
                                            disabled={guardando}>
                                            Editar
                                        </Button>
                                        <Button color="danger" outline size="sm"
                                            onClick={() => manejarEliminarProducto(producto)}
                                            disabled={guardando}>
                                            Eliminar
                                        </Button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            )}
        </div>
    );
}