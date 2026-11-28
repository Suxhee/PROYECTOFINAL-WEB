import { useEffect, useState } from 'react';
import {
    Alert, Button, Form, FormGroup, Input, Label,
} from 'reactstrap';
import { modoInventarioMock } from '../../api/inventario.js';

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
};

export default function ProductoForm({
    producto, onSubmit, onCancel, loading = false,
}) {
    const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
    const [error, setError] = useState('');

    // Carga los datos del producto cuando se está editando.
    useEffect(() => {
        setFormulario(producto ? {
            nombre: producto.nombre ?? '',
            precio: String(producto.precio ?? '0.00'),
            categoria: producto.categoria ?? '',
            tipo: producto.tipo ?? 'elaborado',
            activo: producto.activo ?? true,
            stock: String(producto.stock ?? 0),
        } : { ...FORMULARIO_INICIAL });

        setError('');
    }, [producto]);

    function cambiarCampo(evento) {
        const { name, value, type, checked } = evento.target;

        setFormulario(actual => ({
            ...actual,
            [name]: type === 'checkbox' ? checked : value,
        }));

        setError('');
    }

    // Valida los datos antes de enviarlos al servicio.
    async function manejarSubmit(evento) {
        evento.preventDefault();
        setError('');

        const nombre = formulario.nombre.trim();
        const precio = Number(formulario.precio);
        const stock = Number(formulario.stock);

        if (!nombre) {
            return setError('El nombre del producto es obligatorio.');
        }

        if (!formulario.precio.trim() ||
            !Number.isFinite(precio) || precio < 0) {
            return setError('Ingresa un precio válido.');
        }

        if (!CATEGORIAS.includes(formulario.categoria)) {
            return setError('Selecciona una categoría válida.');
        }

        if (!['elaborado', 'empacado'].includes(formulario.tipo)) {
            return setError('Selecciona un tipo de producto válido.');
        }

        const datos = {
            nombre,
            precio,
            categoria: formulario.categoria,
            tipo: formulario.tipo,
            activo: formulario.activo,
        };

        // El stock directo de empacados está disponible en modo mock.
        if (formulario.tipo === 'empacado' && modoInventarioMock) {
            if (!formulario.stock.trim() ||
                !Number.isSafeInteger(stock) || stock < 0) {
                return setError(
                    'Las existencias deben ser un número entero no negativo.'
                );
            }

            datos.stock = stock;
        }

        try {
            await onSubmit(datos);
        } catch (error) {
            setError(error.message || 'No se pudo guardar el producto.');
        }
    }

    return (
        <Form onSubmit={manejarSubmit}>
            <h5>{producto ? 'Editar producto' : 'Nuevo producto'}</h5>

            {error && <Alert color="danger">{error}</Alert>}

            <FormGroup>
                <Label for="nombre">Nombre del producto</Label>
                <Input
                    id="nombre" name="nombre"
                    value={formulario.nombre}
                    onChange={cambiarCampo}
                    disabled={loading} required
                />
            </FormGroup>

            <FormGroup>
                <Label for="precio">Precio ($)</Label>
                <Input
                    id="precio" name="precio" type="number"
                    min="0" step="0.01"
                    value={formulario.precio}
                    onChange={cambiarCampo}
                    disabled={loading} required
                />
            </FormGroup>

            <FormGroup>
                <Label for="categoria">Categoría</Label>
                <Input
                    id="categoria" name="categoria" type="select"
                    value={formulario.categoria}
                    onChange={cambiarCampo}
                    disabled={loading} required
                >
                    <option value="">Seleccionar categoría</option>
                    {CATEGORIAS.map(categoria => (
                        <option key={categoria} value={categoria}>
                            {categoria}
                        </option>
                    ))}
                </Input>
            </FormGroup>

            <FormGroup>
                <Label for="tipo">Tipo de producto</Label>
                <Input
                    id="tipo" name="tipo" type="select"
                    value={formulario.tipo}
                    onChange={cambiarCampo}
                    disabled={loading}
                >
                    <option value="elaborado">Elaborado</option>
                    <option value="empacado">Empacado</option>
                </Input>
            </FormGroup>

            {/* Los empacados no necesitan recetas para controlar su stock. */}
            {formulario.tipo === 'empacado' && modoInventarioMock && (
                <FormGroup>
                    <Label for="stock">Existencias (unidades)</Label>
                    <Input
                        id="stock" name="stock" type="number"
                        min="0" step="1"
                        value={formulario.stock}
                        onChange={cambiarCampo}
                        disabled={loading} required
                    />
                    <small className="text-muted">
                        Cantidad disponible para la venta.
                    </small>
                </FormGroup>
            )}

            {formulario.tipo === 'elaborado' && (
                <Alert color="info">
                    Las existencias se controlan mediante los
                    ingredientes de la receta.
                </Alert>
            )}

            <FormGroup switch>
                <Input
                    id="activo" name="activo" type="switch"
                    checked={formulario.activo}
                    onChange={cambiarCampo}
                    disabled={loading}
                />
                <Label check for="activo">Producto activo</Label>
            </FormGroup>

            <div className="d-flex gap-2">
                <Button color="primary" type="submit" disabled={loading}>
                    {loading ? 'Guardando...' : 'Guardar'}
                </Button>
                <Button
                    color="secondary" type="button"
                    onClick={onCancel} disabled={loading}
                >
                    Cancelar
                </Button>
            </div>
        </Form>
    );
}