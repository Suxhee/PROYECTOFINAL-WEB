
import { useEffect, useState } from 'react';
import {
    Alert, Button, Form, FormGroup, Input, Label,
} from 'reactstrap';

// Categorías compatibles con el catálogo del POS.
const CATEGORIAS = [
    'Cafés',
    'Bebidas frías',
    'Alimentos',
    'Postres',
    'Empacados',
];

const FORMULARIO_INICIAL = {
    nombre: '',
    precio: '0.00',
    categoria: '',
    tipo: 'elaborado',
    activo: true,
};

// Formulario reutilizable para registrar y editar productos.
export default function ProductoForm({
    producto, onSubmit, onCancel, loading = false,
}) {
    const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
    const [error, setError] = useState('');

    // Carga los datos del producto seleccionado o reinicia el formulario.
    useEffect(() => {
        setFormulario(producto ? {
            nombre: producto.nombre ?? '',
            precio: String(producto.precio ?? '0.00'),
            categoria: producto.categoria ?? '',
            tipo: producto.tipo ?? 'elaborado',
            activo: producto.activo ?? true,
        } : { ...FORMULARIO_INICIAL });

        setError('');
    }, [producto]);

    // Actualiza los campos de texto, selección y estado.
    const cambiarCampo = ({ target }) => {
        const { name, value, type, checked } = target;

        setFormulario(actual => ({
            ...actual,
            [name]: type === 'checkbox' ? checked : value,
        }));

        setError('');
    };

    // Valida y prepara los datos antes de enviarlos a la API.
    const enviarFormulario = async (event) => {
        event.preventDefault();
        setError('');

        const nombre = formulario.nombre.trim();
        const precio = Number(formulario.precio);

        if (!nombre) {
            return setError('El nombre del producto es obligatorio.');
        }

        if (!formulario.precio.trim() || !Number.isFinite(precio) || precio < 0) {
            return setError('Ingresa un precio válido.');
        }

        if (!CATEGORIAS.includes(formulario.categoria)) {
            return setError('Selecciona una categoría válida.');
        }

        if (!['elaborado', 'empacado'].includes(formulario.tipo)) {
            return setError('Selecciona un tipo de producto válido.');
        }

        try {
            await onSubmit({ ...formulario, nombre, precio });
        } catch (err) {
            setError(err.message || 'No se pudo guardar el producto.');
        }
    };

    return (
        <Form onSubmit={enviarFormulario}>
            {error && <Alert color="danger">{error}</Alert>}

            <FormGroup>
                <Label for="product-name">Nombre del producto</Label>
                <Input id="product-name" name="nombre"
                    value={formulario.nombre} onChange={cambiarCampo}
                    maxLength={150} disabled={loading} />
            </FormGroup>

            <FormGroup>
                <Label for="product-price">Precio de venta ($)</Label>
                <Input id="product-price" name="precio" type="number"
                    min="0" step="0.01" value={formulario.precio}
                    onChange={cambiarCampo} disabled={loading} />
            </FormGroup>

            <FormGroup>
                <Label for="product-category">Categoría</Label>
                <Input id="product-category" name="categoria" type="select"
                    value={formulario.categoria} onChange={cambiarCampo}
                    disabled={loading}>
                    <option value="">Selecciona una categoría</option>
                    {CATEGORIAS.map(categoria => (
                        <option key={categoria} value={categoria}>
                            {categoria}
                        </option>
                    ))}
                </Input>
            </FormGroup>

            <FormGroup>
                <Label for="product-type">Tipo de producto</Label>
                <Input id="product-type" name="tipo" type="select"
                    value={formulario.tipo} onChange={cambiarCampo}
                    disabled={loading}>
                    <option value="elaborado">Elaborado</option>
                    <option value="empacado">Empacado / De reventa</option>
                </Input>
            </FormGroup>

            <FormGroup switch>
                <Input id="product-active" name="activo" type="switch"
                    checked={formulario.activo} onChange={cambiarCampo}
                    disabled={loading} />
                <Label for="product-active" check>Producto activo</Label>
            </FormGroup>

            <div className="d-flex gap-2 mt-3">
                <Button color="primary" type="submit" disabled={loading}>
                    {loading ? 'Guardando...' : producto
                        ? 'Guardar cambios' : 'Registrar producto'}
                </Button>

                <Button color="secondary" outline type="button"
                    onClick={onCancel} disabled={loading}>
                    Cancelar
                </Button>
            </div>
        </Form>
    );
}