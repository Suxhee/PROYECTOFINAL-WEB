import { useEffect, useState } from 'react';
import {
    Alert, Button, Form, FormGroup,
    Input, Label, FormFeedback, Row, Col,
} from 'reactstrap';
import { modoInventarioMock } from '../../api/inventario.js';

// Valores iniciales del formulario.
const FORMULARIO_INICIAL = {
    name: '',
    quantity: '0',
    minimumQuantity: '0',
    unit: '',
    branchId: '1',
};

// Configuración de los campos del formulario.
const CAMPOS = [
    {
        name: 'name', label: 'Nombre del insumo',
        type: 'text', maxLength: 150,
        placeholder: 'Ej. Café', columnas: 12,
    },
    {
        name: 'quantity', label: 'Existencia actual',
        type: 'number', min: 0, step: 0.001,
    },
    {
        name: 'minimumQuantity', label: 'Existencia mínima',
        type: 'number', min: 0, step: 0.001,
    },
    {
        name: 'unit', label: 'Unidad de medida',
        type: 'text', maxLength: 30,
        placeholder: 'Ej. g, kg, ml, unidades',
    },
    {
        name: 'branchId', label: 'Identificador de sucursal',
        type: 'number', min: 1, step: 1,
    },
];

export default function InsumoForm({
    insumo, insumos = [], onSubmit, onCancel, loading = false,
}) {
    const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
    const [errores, setErrores] = useState({});
    const [error, setError] = useState('');

    // Recupera los datos existentes al editar un insumo.
    useEffect(() => {
        setFormulario(insumo ? {
            name: insumo.name ?? '',
            quantity: String(insumo.quantity ?? 0),
            minimumQuantity: String(
                insumo.minimumQuantity ?? insumo.minimunQuantity ?? 0
            ),
            unit: insumo.unit ?? '',
            branchId: String(insumo.branchId ?? 1),
        } : { ...FORMULARIO_INICIAL });

        setErrores({});
        setError('');
    }, [insumo]);

    const cambiarCampo = (event) => {
        const { name, value } = event.target;

        setFormulario(actual => ({ ...actual, [name]: value }));
        setErrores(actual => ({ ...actual, [name]: '' }));
    };

    // Valida los campos antes de enviar los datos.
    const validar = () => {
        const nuevosErrores = {};
        const nombreNormalizado = formulario.name.trim().toLowerCase();

        if (!formulario.name.trim()) {
            nuevosErrores.name = 'El nombre es obligatorio.';
        } else if (
            (!insumo || insumo.name.trim().toLowerCase() !== nombreNormalizado) &&
            insumos.some(item =>
                item.id !== insumo?.id &&
                item.name?.trim().toLowerCase() === nombreNormalizado
            )
        ) {
            nuevosErrores.name = 'Ya existe un insumo con ese nombre.';
        }

        if (!formulario.unit.trim()) {
            nuevosErrores.unit = 'La unidad de medida es obligatoria.';
        }

        const cantidad = Number(formulario.quantity);
        const minimo = Number(formulario.minimumQuantity);
        const sucursal = Number(formulario.branchId);

        if (
            !formulario.quantity.trim() ||
            !Number.isFinite(cantidad) || cantidad < 0
        ) {
            nuevosErrores.quantity = 'Ingresa una existencia válida.';
        }

        if (
            !formulario.minimumQuantity.trim() ||
            !Number.isFinite(minimo) || minimo < 0
        ) {
            nuevosErrores.minimumQuantity = 'Ingresa un mínimo válido.';
        }

        if (
            !formulario.branchId.trim() ||
            !Number.isInteger(sucursal) || sucursal <= 0
        ) {
            nuevosErrores.branchId = 'La sucursal debe ser un número positivo.';
        }

        setErrores(nuevosErrores);
        return Object.keys(nuevosErrores).length === 0;
    };

    // Prepara los datos con el formato requerido por el servicio.
    const enviarFormulario = async (event) => {
        event.preventDefault();
        setError('');

        if (!validar()) return;

        const datos = {
            name: formulario.name.trim(),
            minimumQuantity: Number(formulario.minimumQuantity),
            unit: formulario.unit.trim(),
            ...((!insumo || modoInventarioMock) && {
                quantity: Number(formulario.quantity),
            }),
            ...(modoInventarioMock && {
                branchId: Number(formulario.branchId),
            }),
        };

        try {
            await onSubmit(datos);
        } catch (err) {
            setError(err.message || 'No se pudo guardar el insumo.');
        }
    };

    return (
        <Form onSubmit={enviarFormulario}>
            {error && <Alert color="danger">{error}</Alert>}

            {/* Distribución adaptable de los campos. */}
            <Row>
                {CAMPOS
                    .filter(({ name }) => modoInventarioMock || name !== 'branchId')
                    .map(({ name, label, columnas = 6, ...campo }) => (
                    <Col xs={12} md={columnas} key={name}>
                        <FormGroup>
                            <Label for={`insumo-${name}`}>{label}</Label>

                            <Input
                                {...campo}
                                id={`insumo-${name}`}
                                name={name}
                                value={formulario[name]}
                                onChange={cambiarCampo}
                                invalid={Boolean(errores[name])}
                                disabled={loading || (
                                    !modoInventarioMock && Boolean(insumo) &&
                                    name === 'quantity'
                                )}
                            />

                            {errores[name] && (
                                <FormFeedback>{errores[name]}</FormFeedback>
                            )}
                            {!modoInventarioMock && insumo && name === 'quantity' && (
                                <small className="text-muted">
                                    El backend actual no permite editar existencias desde este formulario.
                                </small>
                            )}
                        </FormGroup>
                    </Col>
                ))}
            </Row>

            {/* Acciones del formulario. */}
            <div className="d-flex flex-wrap justify-content-end gap-2 mt-2">
                <Button
                    color="secondary"
                    outline
                    type="button"
                    onClick={onCancel}
                    disabled={loading}
                >
                    Cancelar
                </Button>

                <Button color="primary" type="submit" disabled={loading}>
                    {loading
                        ? 'Guardando...'
                        : insumo ? 'Guardar cambios' : 'Registrar insumo'}
                </Button>
            </div>
        </Form>
    );
}