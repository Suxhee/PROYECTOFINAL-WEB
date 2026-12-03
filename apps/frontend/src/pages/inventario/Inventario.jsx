
import { useState, useEffect, useCallback } from 'react';
import { Button } from 'reactstrap';
import { obtenerSesion } from '../../api/session.js';
import { obtenerRol } from '../../utils/permisos.js';
import useSucursal from '../../hooks/useSucursal.js';

import Insumos from './Insumos.jsx';
import Productos from './Productos.jsx';
import RecetaEditor from './RecetaEditor.jsx';
import AlertasStock from './AlertasStock.jsx';

import {
    listarInsumos,
    listarProductos,
    modoInventarioMock,
    EVENTO_INVENTARIO,
} from '../../api/inventario.js';

import './inventario.css';

// Secciones disponibles dentro del módulo.
const secciones = [
    { id: 'insumos', nombre: 'Insumos', Componente: Insumos },
    { id: 'productos', nombre: 'Productos', Componente: Productos },
    { id: 'recetas', nombre: 'Recetas', Componente: RecetaEditor },
    { id: 'alertas', nombre: 'Alertas de stock', Componente: AlertasStock },
];

// Tarjeta reutilizable para los indicadores generales.
function Indicador({ titulo, valor, descripcion, variante = '' }) {
    return (
        <div className={`inventario-stat ${variante}`}>
            <div className="inventario-stat-label">{titulo}</div>
            <div className="inventario-stat-value">{valor}</div>
            <div className="inventario-stat-description">{descripcion}</div>
        </div>
    );
}

export default function Inventario() {
    const usuario = obtenerSesion()?.user;
    const { sucursalId } = useSucursal();
    const soloStockRRHH = obtenerRol(usuario) === 'RRHH';
    const seccionesDisponibles = soloStockRRHH
        ? secciones.filter(({ id }) => ['insumos', 'alertas'].includes(id))
        : secciones;
    const [seccionActiva, setSeccionActiva] = useState('insumos');
    const [resumen, setResumen] = useState({
        insumos: null, productos: null, alertas: null,
    });

    // Consulta los datos actuales mediante los servicios de inventario.
    const cargarResumen = useCallback(async () => {
        const [insumos, productos] = await Promise.allSettled([
            listarInsumos(),
            listarProductos(),
        ]);

        setResumen({
            insumos: insumos.status === 'fulfilled'
                ? insumos.value.length : null,
            productos: productos.status === 'fulfilled'
                ? productos.value.length : null,
            alertas: insumos.status === 'fulfilled'
                ? insumos.value.filter(item =>
                    Number(item.quantity) <= Number(item.minimumQuantity)
                ).length : null,
        });
    }, [sucursalId]);

    // Actualiza los indicadores cuando cambia el inventario.
    useEffect(() => {
        cargarResumen();

        const eventos = [EVENTO_INVENTARIO, 'storage', 'focus'];

        eventos.forEach(evento =>
            window.addEventListener(evento, cargarResumen)
        );

        return () => eventos.forEach(evento =>
            window.removeEventListener(evento, cargarResumen)
        );
    }, [cargarResumen]);

    const { Componente } = seccionesDisponibles.find(
        seccion => seccion.id === seccionActiva
    );

    return (
        <div className="inventario-page">
            {/* Encabezado general del módulo. */}
            <header className="inventario-header">
                <div className="inventario-eyebrow">
                    Gestión de existencias
                </div>
                <h1>Inventario y Recetas</h1>
                <p className="inventario-description">
                    Administración de insumos, productos y recetas.
                </p>
            </header>

            {modoInventarioMock && (
                <div className="inventario-demo" role="status">
                    Modo demostración · Datos ficticios de inventario.
                </div>
            )}

            {/* Resumen calculado a partir de los registros actuales. */}
            <div className="inventario-stats">
                <Indicador
                    titulo="Total de insumos"
                    valor={resumen.insumos ?? '—'}
                    descripcion="Insumos registrados"
                    variante="inventario-stat--coral"
                />
                <Indicador
                    titulo="Total de productos"
                    valor={resumen.productos ?? '—'}
                    descripcion="Productos registrados"
                />
                <Indicador
                    titulo="Alertas de stock"
                    valor={resumen.alertas ?? '—'}
                    descripcion="Insumos que requieren atención"
                    variante="inventario-stat--dark"
                />
            </div>

            {/* Navegación entre las secciones del inventario. */}
            <nav className="inventario-nav" aria-label="Secciones de inventario">
                {seccionesDisponibles.map(({ id, nombre }) => (
                    <Button
                        key={id}
                        color="light"
                        active={seccionActiva === id}
                        aria-pressed={seccionActiva === id}
                        onClick={() => setSeccionActiva(id)}
                    >
                        {nombre}
                    </Button>
                ))}
            </nav>

            <Componente />
        </div>
    );
}