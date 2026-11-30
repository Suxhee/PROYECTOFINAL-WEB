import { useEffect, useState } from 'react';
import { Alert, Button, Form, FormGroup, Input, Label, Row, Col } from 'reactstrap';
import { listarInsumos, modoInventarioMock } from '../../api/inventario.js';

const CATEGORIAS = [
    'Cafés', 'Bebidas frías', 'Alimentos', 'Postres', 'Empacados',
];

const FORMULARIO_INICIAL = {
    nombre: '',
    precio: '0.00',
    categoria: '',
    tipo: 'elaborado',
    activo: true,
    stock: '0',
    inventoryItemId: '',
};

export default function ProductoForm({
    producto, onSubmit, onCancel, loading = false,
}) {
    const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
    const [error, setError] = useState('');
    const [insumos, setInsumos] = useState([]);
    const [cargandoInsumos, setCargandoInsumos] = useState(false);
    const [errorInsumos, setErrorInsumos] = useState('');

    // Carga los datos del producto seleccionado para editar.
    useEffect(() => {
        setFormulario(producto ? {
            nombre: producto.nombre ?? '',
            precio: String(producto.precio ?? '0.00'),
            categoria: producto.categoria ?? '',
            tipo: producto.tipo ?? 'elaborado',
            activo: producto.activo ?? true,
            stock: String(producto.stock ?? 0),
            inventoryItemId: String(producto.inventoryItemId ?? ''),
        } : FORMULARIO_INICIAL);

        setError('');
    }, [producto]);

    useEffect(() => {
        if (modoInventarioMock) return undefined;
        let activo = true;
        setCargandoInsumos(true);
        setErrorInsumos('');
        listarInsumos()
            .then(datos => {
                if (activo) setInsumos(datos);
            })
            .catch(err => {
                if (activo) setErrorInsumos(err.message || 'No se pudieron cargar los insumos.');
            })
            .finally(() => {
                if (activo) setCargandoInsumos(false);
            });
        return () => { activo = false; };
    }, []);

    function cambiarCampo(evento) {
        const { name, value, type, checked } = evento.target;

        setFormulario(actual => ({
            ...actual,
            [name]: type === 'checkbox' ? checked : value,
        }));
    }

    // Valida los datos antes de enviarlos al servicio.
    async function manejarSubmit(evento) {
        evento.preventDefault();
        setError('');

        const nombre = formulario.nombre.trim();
        const precio = Number(formulario.precio);

        if (!nombre) {
            return setError('Ingresa el nombre del producto.');
        }

        if (formulario.precio === '' || !Number.isFinite(precio) || precio < 0) {
            return setError('Ingresa un precio válido.');
        }

        if (!CATEGORIAS.includes(formulario.categoria)) {
            return setError('Selecciona una categoría válida.');
        }

        if (nombre.length > 50) {
            return setError('El nombre admite un máximo de 50 caracteres.');
        }

        if (!['elaborado', 'empacado'].includes(formulario.tipo)) {
            return setError('Selecciona un tipo de producto válido.');
        }

        if (formulario.tipo === 'empacado' && !modoInventarioMock &&
            !insumos.some(item => String(item.id) === formulario.inventoryItemId)) {
            return setError('Asocia el producto empacado con un insumo de inventario de esta sucursal.');
        }

        const datos = {
            nombre,
            precio,
            categoria: formulario.categoria,
            tipo: formulario.tipo,
            activo: formulario.activo,
        };
        if (formulario.tipo === 'empacado' && !modoInventarioMock) {
            datos.inventoryItemId = Number(formulario.inventoryItemId);
        }

        // En modo mock se permite administrar el stock de empacados.
        if (formulario.tipo === 'empacado' && modoInventarioMock) {
            const stock = Number(formulario.stock);

            if (formulario.stock === '' || !Number.isSafeInteger(stock) || stock < 0) {
                return setError('Ingresa una cantidad entera válida.');
            }

            // Evita sobrescribir existencias que no fueron modificadas.
            if (!producto || producto.tipo !== 'empacado' ||
                stock !== Number(producto.stock ?? 0)) {
                datos.stock = stock;
            }
        }

        try {
            await onSubmit(datos);
        } catch (error) {
            setError(error.message || 'No se pudo guardar el producto.');
        }
    }

    return (
        <Form onSubmit={manejarSubmit}>
            <h3 className="mb-3">{producto ? 'Editar producto' : 'Nuevo producto'}</h3>

            {error && <Alert color="danger">{error}</Alert>}

            {/* Campos adaptables al ancho de pantalla. */}
            <Row>
                <Col xs={12} md={12}>
                    <FormGroup>
                        <Label for="nombreProducto">Nombre</Label>
                        <Input id="nombreProducto" name="nombre"
                            value={formulario.nombre} onChange={cambiarCampo}
                            maxLength={50} required disabled={loading} />
                    </FormGroup>
                </Col>

                <Col xs={12} md={6}>
                    <FormGroup>
                        <Label for="precioProducto">Precio ($)</Label>
                        <Input id="precioProducto" name="precio" type="number"
                            min="0" step="0.01" value={formulario.precio}
                            onChange={cambiarCampo} required disabled={loading} />
                    </FormGroup>
                </Col>

                <Col xs={12} md={6}>
                    <FormGroup>
                        <Label for="categoriaProducto">Categoría</Label>
                        <Input id="categoriaProducto" name="categoria" type="select"
                            value={formulario.categoria} onChange={cambiarCampo}
                            required disabled={loading}>
                            <option value="">Seleccionar categoría</option>
                            {CATEGORIAS.map(categoria => (
                                <option key={categoria} value={categoria}>
                                    {categoria}
                                </option>
                            ))}
                        </Input>
                    </FormGroup>
                </Col>

                <Col xs={12} md={6}>
                    <FormGroup>
                        <Label for="tipoProducto">Tipo de producto</Label>
                        <Input id="tipoProducto" name="tipo" type="select"
                            value={formulario.tipo} onChange={cambiarCampo}
                            disabled={loading}>
                            <option value="elaborado">Elaborado</option>
                            <option value="empacado">Empacado</option>
                        </Input>
                    </FormGroup>
                </Col>

            </Row>

            {formulario.tipo === 'empacado' && modoInventarioMock && (
                <FormGroup>
                    <Label for="stockProducto">Existencias disponibles</Label>
                    <Input id="stockProducto" name="stock" type="number"
                        min="0" step="1" value={formulario.stock}
                        onChange={cambiarCampo} required disabled={loading} />
                </FormGroup>
            )}

            {formulario.tipo === 'empacado' && !modoInventarioMock && (
                <>
                    {errorInsumos && <Alert color="danger">{errorInsumos}</Alert>}
                    <FormGroup>
                        <Label for="insumoProducto">Insumo que controla las existencias</Label>
                        <Input
                            id="insumoProducto"
                            name="inventoryItemId"
                            type="select"
                            value={formulario.inventoryItemId}
                            onChange={cambiarCampo}
                            required
                            disabled={loading || cargandoInsumos || Boolean(errorInsumos)}
                        >
                            <option value="">
                                {cargandoInsumos ? 'Cargando insumos...' : 'Selecciona un insumo'}
                            </option>
                            {insumos.map(item => (
                                <option key={item.id} value={item.id}>
                                    {item.name} ({item.quantity} {item.unit})
                                </option>
                            ))}
                        </Input>
                        {insumos.length === 0 && !cargandoInsumos && !errorInsumos && (
                            <small className="text-danger">
                                Registra primero un insumo de inventario en esta sucursal.
                            </small>
                        )}
                    </FormGroup>
                    <Alert color="info">
                        Cada venta del producto descontará una unidad del insumo asociado.
                    </Alert>
                </>
            )}

            {formulario.tipo === 'elaborado' && (
                <Alert color="info">
                    Las existencias dependen de los insumos de su receta.
                </Alert>
            )}

            <FormGroup switch>
                <Input id="estadoProducto" name="activo" type="switch"
                    checked={formulario.activo} onChange={cambiarCampo}
                    disabled={loading} />
                <Label for="estadoProducto" check>Producto activo</Label>
            </FormGroup>

            <div className="d-flex flex-wrap justify-content-end gap-2 mt-3">
                <Button color="primary" type="submit" disabled={loading}>
                    {loading ? 'Guardando...' : 'Guardar'}
                </Button>

                <Button color="secondary" outline type="button"
                    onClick={onCancel} disabled={loading}>
                    Cancelar
                </Button>
            </div>
        </Form>
    );
}