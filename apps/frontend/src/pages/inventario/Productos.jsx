import { obtenerSesion } from '../../api/session.js';
import { puedeAdministrarProductos } from '../../utils/permisos.js';
import useSucursal from '../../hooks/useSucursal.js';
import { useCallback, useEffect, useState } from 'react';
import {
    Alert, Badge, Button, Card, CardBody, FormGroup,
    Input, Label, Spinner, Table,
} from 'reactstrap';
import ProductoForm from './ProductoForm.jsx';
import {
    listarProductos, crearProducto, actualizarProducto,
    eliminarProducto, modoInventarioMock, EVENTO_INVENTARIO,
} from '../../api/inventario.js';

export default function Productos() {
    const { sucursalId } = useSucursal();
    // verifica si el usuario puede modificar productos y recetas
    const puedeAdministrar = puedeAdministrarProductos(obtenerSesion()?.user);

    const [productos, setProductos] = useState([]);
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

    // Consulta el catálogo mediante el servicio de inventario.
    const cargarProductos = useCallback(async () => {
        setLoading(true);
        setErrorCarga('');

        try {
            const datos = await listarProductos();

            if (!Array.isArray(datos)) {
                throw new Error('El catálogo recibido no es válido.');
            }

            setProductos(datos);
        } catch (error) {
            setErrorCarga(error.message || 'No se pudieron cargar los productos.');
        } finally {
            setLoading(false);
        }
    }, [sucursalId]);

    // Actualiza el catálogo cuando cambian las existencias.
    useEffect(() => {
        cargarProductos();

        const actualizar = () => cargarProductos();
        const eventos = [EVENTO_INVENTARIO, 'storage', 'focus'];

        eventos.forEach(evento =>
            window.addEventListener(evento, actualizar)
        );

        return () => eventos.forEach(evento =>
            window.removeEventListener(evento, actualizar)
        );
    }, [cargarProductos]);

    // Obtiene las categorías disponibles y aplica los filtros.
    const categorias = [...new Set(
        productos.map(producto => producto.categoria).filter(Boolean)
    )].sort();

    const productosFiltrados = productos.filter(producto => {
        const activo = producto.activo ?? true;

        return (
            (producto.nombre ?? '').toLowerCase()
                .includes(busqueda.trim().toLowerCase()) &&
            (!filtroCategoria || producto.categoria === filtroCategoria) &&
            (!filtroTipo || producto.tipo === filtroTipo) &&
            (!filtroEstado || activo === (filtroEstado === 'activo'))
        );
    });

    function abrirFormulario(producto = null) {
        if (!puedeAdministrar) return;
        setProductoSeleccionado(producto);
        setMostrarFormulario(true);
        setMensaje('');
        setError('');
    }

    function cerrarFormulario() {
        setMostrarFormulario(false);
        setProductoSeleccionado(null);
    }

    // Registra o actualiza un producto.
    async function guardar(datos) {
        if (!puedeAdministrar) return;
        setGuardando(true);
        setError('');
        setMensaje('');

        try {
            if (productoSeleccionado) {
                await actualizarProducto(productoSeleccionado.id, datos);
                setMensaje('Producto actualizado correctamente.');
            } else {
                await crearProducto(datos);
                setMensaje('Producto registrado correctamente.');
            }

            cerrarFormulario();
        } finally {
            setGuardando(false);
        }
    }

    async function manejarEliminar(producto) {
        if (!puedeAdministrar) return;
        if (!window.confirm(`¿Deseas eliminar "${producto.nombre}"?`)) {
            return;
        }

        setGuardando(true);
        setError('');
        setMensaje('');

        try {
            await eliminarProducto(producto.id);

            if (productoSeleccionado?.id === producto.id) {
                cerrarFormulario();
            }

            setMensaje('Producto eliminado correctamente.');
        } catch (error) {
            setError(error.message || 'No se pudo eliminar el producto.');
        } finally {
            setGuardando(false);
        }
    }

    // Diferencia el stock directo del control mediante recetas.
    function mostrarExistencias(producto) {
        if (producto.tipo === 'elaborado') {
            return <span className="text-muted">Por receta</span>;
        }

        if (producto.tipo !== 'empacado') {
            return <span className="text-muted">Sin clasificar</span>;
        }

        if (producto.stock == null && !modoInventarioMock) {
            return <span className="text-muted">No disponible</span>;
        }

        const stock = Number(producto.stock ?? 0);

        if (!Number.isSafeInteger(stock) || stock < 0) {
            return <Badge color="warning">Stock inválido</Badge>;
        }

        return stock === 0
            ? <Badge color="danger">Agotado</Badge>
            : <Badge color="success">{stock} unidades</Badge>;
    }

    return (
        <Card>
          <CardBody>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h2 className="mb-1">Productos</h2>
                    <small className="text-muted">
                        {puedeAdministrar ? 'Administra productos elaborados y empacados.' : 'Consulta productos elaborados y empacados.'}
                    </small>
                </div>

                {puedeAdministrar && (
                    <Button
                        color="primary"
                        onClick={() => abrirFormulario()}
                        disabled={guardando}
                    >
                        + Nuevo producto
                    </Button>
                )}
            </div>

            {mensaje && <Alert color="success">{mensaje}</Alert>}
            {error && <Alert color="danger">{error}</Alert>}

            {puedeAdministrar && mostrarFormulario && (
                <Card className="mb-3">
                    <CardBody>
                        <ProductoForm
                            producto={productoSeleccionado}
                            onSubmit={guardar}
                            onCancel={cerrarFormulario}
                            loading={guardando}
                        />
                    </CardBody>
                </Card>
            )}

            {/* Filtros del catálogo. */}
            <div className="row g-3 mb-3">
                    <FormGroup className="col-12 col-sm-6 col-lg-3 mb-0">
                        <Label for="buscarProducto">Buscar</Label>
                        <Input
                            id="buscarProducto"
                            type="search" placeholder="Buscar por nombre..."
                            value={busqueda}
                            onChange={e => setBusqueda(e.target.value)}
                        />
                    </FormGroup>

                    <FormGroup className="col-12 col-sm-6 col-lg-3 mb-0">
                        <Label for="filtroCategoria">Categoría</Label>
                        <Input
                            id="filtroCategoria" type="select"
                            value={filtroCategoria}
                            onChange={e => setFiltroCategoria(e.target.value)}
                        >
                            <option value="">Todas</option>
                            {categorias.map(categoria => (
                                <option key={categoria} value={categoria}>
                                    {categoria}
                                </option>
                            ))}
                        </Input>
                    </FormGroup>

                    <FormGroup className="col-12 col-sm-6 col-lg-3 mb-0">
                        <Label for="filtroTipo">Tipo</Label>
                        <Input
                            id="filtroTipo" type="select"
                            value={filtroTipo}
                            onChange={e => setFiltroTipo(e.target.value)}
                        >
                            <option value="">Todos</option>
                            <option value="elaborado">Elaborados</option>
                            <option value="empacado">Empacados</option>
                        </Input>
                    </FormGroup>

                    <FormGroup className="col-12 col-sm-6 col-lg-3 mb-0">
                        <Label for="filtroEstado">Estado</Label>
                        <Input
                            id="filtroEstado" type="select"
                            value={filtroEstado}
                            onChange={e => setFiltroEstado(e.target.value)}
                        >
                            <option value="">Todos</option>
                            <option value="activo">Activos</option>
                            <option value="inactivo">Inactivos</option>
                        </Input>
                    </FormGroup>
            </div>

            {loading ? (
                <div className="text-center py-4">
                    <Spinner color="primary" />
                    <p className="mt-2">Cargando productos...</p>
                </div>
            ) : errorCarga ? (
                <Alert color="danger">
                    {errorCarga}
                    <Button
                        color="danger" outline size="sm"
                        className="ms-3" onClick={cargarProductos}
                    >
                        Reintentar
                    </Button>
                </Alert>
            ) : (
                <>
                    <p className="text-muted">
                        {productosFiltrados.length} de {productos.length} productos
                    </p>

                    {productosFiltrados.length === 0 ? (
                        <div className="inventario-empty">
                            No se encontraron productos.
                        </div>
                    ) : (
                        <Table responsive hover className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th>Producto</th>
                                    <th>Categoría</th>
                                    <th>Tipo</th>
                                    <th>Precio</th>
                                    <th>Existencias</th>
                                    <th>Estado</th>
                                    {puedeAdministrar && <th>Acciones</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {productosFiltrados.map(producto => {
                                    const activo = producto.activo ?? true;
                                    const precio = Number(producto.precio);

                                    return (
                                        <tr key={producto.id}>
                                            <td className="fw-medium">{producto.nombre}</td>
                                            <td>
                                                {producto.categoria || 'Sin categoría'}
                                            </td>
                                            <td>
                                                {producto.tipo === 'elaborado'
                                                    ? 'Elaborado'
                                                    : producto.tipo === 'empacado'
                                                        ? 'Empacado'
                                                        : 'Sin clasificar'}
                                            </td>
                                            <td>
                                                {Number.isFinite(precio)
                                                    ? `$${precio.toFixed(2)}`
                                                    : 'No disponible'}
                                            </td>
                                            <td>{mostrarExistencias(producto)}</td>
                                            <td>
                                                <Badge color={activo ? 'success' : 'secondary'}>
                                                    {activo ? 'Activo' : 'Inactivo'}
                                                </Badge>
                                            </td>
                                            {puedeAdministrar && (
                                                <td>
                                                    <div className="d-flex gap-2">
                                                        <Button
                                                            color="secondary" size="sm"
                                                            onClick={() => abrirFormulario(producto)}
                                                            disabled={guardando}
                                                        >
                                                            Editar
                                                        </Button>
                                                        <Button
                                                            color="danger" outline size="sm"
                                                            onClick={() => manejarEliminar(producto)}
                                                            disabled={guardando}
                                                        >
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
