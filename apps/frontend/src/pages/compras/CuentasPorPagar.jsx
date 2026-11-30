import { useEffect, useState } from 'react';
import { Badge, Row, Col, Card, CardBody, Button, Input, Spinner } from 'reactstrap';
import DataTable from '../../components/ui/DataTable.jsx';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx';
import AlertMessage from '../../components/ui/AlertMessage.jsx';
import { listarCuentasPorPagar, pagarCompra } from '../../api/compras.js';
import {
  formatearFecha,
  formatearMoneda,
} from '../../utils/format.js';
import { obtenerProximosVencimientos } from '../../utils/alertasCompras.js';
const obtenerFechaActual = () => {
  const fecha = new Date();
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');

  return `${anio}-${mes}-${dia}`;
};
export default function CuentasPorPagar() {
  const [compras, setCompras] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [intento, setIntento] = useState(0);
  const [pagando, setPagando] = useState(null);
  const [metodosPago, setMetodosPago] = useState({});

  useEffect(() => {
    let activo = true;

    const cargarCompras = async () => {
      setError('');
      try {
        const datos = await listarCuentasPorPagar();

        if (activo) {
          setCompras(datos);
        }
      } catch (error) {
        if (activo) {
          setError(error.message);
        }
      } finally {
        if (activo) {
          setCargando(false);
        }
      }
    };

    cargarCompras();

    return () => {
      activo = false;
    };
  }, [intento]);

  async function registrarPago(compra) {
    if (pagando != null) return;
    const metodoPago = metodosPago[compra.id] ?? 'transferencia';
    const saldo = Number(compra.saldoPendiente ?? compra.total);
    if (!Number.isFinite(saldo) || saldo <= 0) {
      setError('El saldo pendiente de la factura no es válido.');
      return;
    }
    if (!window.confirm(`¿Registrar el pago de ${formatearMoneda(saldo)} para ${compra.proveedor}?`)) {
      return;
    }
    setPagando(compra.id);
    setError('');
    setMensaje('');
    try {
      await pagarCompra(compra.id, { metodoPago, monto: saldo });
      setMensaje(`Factura ${compra.numeroFactura} pagada correctamente.`);
      setIntento(actual => actual + 1);
    } catch (err) {
      setError(err.message || 'No se pudo registrar el pago.');
    } finally {
      setPagando(null);
    }
  }

  const cuentasPendientes = compras.filter(
    (compra) => !compra.pagada
  );

  const calcularSaldoPendiente = (compra) => {
    return compra.pagada ? 0 : Number(compra.saldoPendiente ?? compra.total);
};

const deudaTotal = Math.round(
  cuentasPendientes.reduce(
    (acumulado, compra) =>
      acumulado + calcularSaldoPendiente(compra),
    0
  ) * 100
) / 100;

const cantidadPendientes = cuentasPendientes.length;
const fechaActual = obtenerFechaActual();

const estaVencida = (compra) => {
  return (
    !compra.pagada &&
    Boolean(compra.fechaLimite) &&
    compra.fechaLimite < fechaActual
  );
};

const cantidadVencidas = cuentasPendientes.filter(
  (compra) => estaVencida(compra)
).length;

const proximosVencimientos = obtenerProximosVencimientos(
  compras,
  fechaActual
);

const cantidadProximosVencimientos = proximosVencimientos.length;

  const columnas = [
    {
      key: 'proveedor',
      label: 'Proveedor',
    },
    {
      key: 'numeroFactura',
      label: 'Número de factura',
    },
    {
      key: 'fecha',
      label: 'Fecha de compra',
      render: (compra) => formatearFecha(compra.fecha),
    },
    {
      key: 'fechaLimite',
      label: 'Fecha límite de pago',
      render: (compra) => formatearFecha(compra.fechaLimite),
    },
    {
      key: 'total',
      label: 'Total de factura',
      render: (compra) => formatearMoneda(compra.total),
    },
    {
  key: 'saldoPendiente',
  label: 'Saldo pendiente',
  render: (compra) => (
    <strong>
      {formatearMoneda(calcularSaldoPendiente(compra))}
    </strong>
  ),
},
   {
  key: 'pagada',
  label: 'Estado',
  render: (compra) => (
    <Badge color={estaVencida(compra) ? 'danger' : 'warning'}>
      {estaVencida(compra)
        ? 'Vencida'
        : 'Pendiente de pago'}
    </Badge>
  ),
},
    {
      key: 'accion',
      label: 'Pago',
      render: (compra) => (
        <div className="d-flex gap-2 align-items-center">
          <Input
            type="select"
            aria-label={`Medio de pago para factura ${compra.numeroFactura}`}
            value={metodosPago[compra.id] ?? 'transferencia'}
            disabled={pagando != null}
            onChange={(event) => setMetodosPago(actual => ({
              ...actual,
              [compra.id]: event.target.value,
            }))}
          >
            <option value="efectivo">Efectivo</option>
            <option value="transferencia">Transferencia</option>
            <option value="tarjeta">Tarjeta</option>
            <option value="cheque">Cheque</option>
          </Input>
          <Button
            color="primary"
            size="sm"
            disabled={pagando != null}
            onClick={() => registrarPago(compra)}
          >
            {pagando === compra.id ? <Spinner size="sm" /> : 'Pagar'}
          </Button>
        </div>
      ),
    },
  ];

  if (cargando) {
    return <LoadingSpinner label="Cargando cuentas por pagar..." />;
  }

  if (error && compras.length === 0) {
    return <AlertMessage color="danger">{error} <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setIntento(i => i + 1)}>Reintentar</button></AlertMessage>;
  }

  return (
    <section>
      <h2 className="h4 mb-3">Cuentas por pagar</h2>
      {mensaje && <AlertMessage color="success">{mensaje}</AlertMessage>}
      {error && <AlertMessage color="danger">{error}</AlertMessage>}
  <Row className="compras-indicadores mb-4">
  <Col xs={12} md={4} className="mb-3">
    <Card className="h-100">
      <CardBody>
        <h3 className="h6 text-muted">
          Deuda total con proveedores
        </h3>

        <p className="h3 text-danger mb-0">
          {formatearMoneda(deudaTotal)}
        </p>
      </CardBody>
    </Card>
  </Col>

  <Col xs={12} md={4} className="mb-3">
    <Card className="h-100">
      <CardBody>
        <h3 className="h6 text-muted">
          Facturas pendientes
        </h3>

        <p className="h3 mb-0">
          {cantidadPendientes}
        </p>
      </CardBody>
    </Card>
  </Col>

  <Col xs={12} md={4} className="mb-3">
    <Card className="h-100">
      <CardBody>
        <h3 className="h6 text-muted">
          Facturas vencidas
        </h3>

        <p className="h3 text-danger mb-0">
          {cantidadVencidas}
        </p>
      </CardBody>
    </Card>
  </Col>
</Row>
{cantidadProximosVencimientos > 0 && (
  <section className="mb-4" aria-label="Próximos vencimientos">
    <h3 className="h5 mb-3">
      Próximos vencimientos ({cantidadProximosVencimientos})
    </h3>

    {proximosVencimientos.map((compra) => (
      <AlertMessage
        key={compra.id}
        color={compra.diasRestantes === 0 ? 'danger' : 'warning'}
      >
        <strong>
          {compra.diasRestantes === 0
            ? 'Factura vence hoy'
            : `Factura vence en ${compra.diasRestantes} día(s)`}
        </strong>

        <p className="mb-1 mt-2">
          Proveedor: {compra.proveedor}
        </p>

        <p className="mb-1">
          Factura: {compra.numeroFactura}
        </p>

        <p className="mb-1">
          Fecha límite: {formatearFecha(compra.fechaLimite)}
        </p>

        <p className="mb-0">
          Saldo pendiente: {formatearMoneda(calcularSaldoPendiente(compra))}
        </p>
      </AlertMessage>
    ))}
  </section>
)}
      <DataTable
        columns={columnas}
        rows={cuentasPendientes}
        emptyMessage="No hay cuentas pendientes de pago."
      />
    </section>
  );
}