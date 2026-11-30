// Historial de planillas: consulta períodos registrados y permite abrir su detalle y boletas.

import { useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Spinner,
  Table, Input, Modal, ModalHeader, ModalBody,
} from "reactstrap";
import { obtenerPlanilla, obtenerPlanillas, pagarPlanilla } from "../../api/rrhh";
import { modoDemostracion } from "../../api/mode.js";
import BoletaPago from "./BoletaPago";
import TablaPlanilla from "./TablaPlanilla";

// Normaliza la respuesta del listado de planillas.
function extraerLista(respuesta) {
  const datos = respuesta?.data ?? respuesta;
  if (Array.isArray(datos)) return datos;
  if (Array.isArray(datos?.planillas)) return datos.planillas;
  throw new Error("Respuesta de historial inválida.");
}

const moneda = (valor) =>
  new Intl.NumberFormat("es-SV", {
    style: "currency",
    currency: "USD",
  }).format(Number(valor || 0));

export default function HistorialPlanillas() {
  const [planillas, setPlanillas] = useState([]);
  const [detalle, setDetalle] = useState(null);
  const [empleadoSeleccionado, setEmpleadoSeleccionado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [pagando, setPagando] = useState(null);
  const [intento, setIntento] = useState(0);
  const [busqueda, setBusqueda] = useState("");
  const visibles = planillas.filter(p => String(p.periodo).toLowerCase().includes(busqueda.toLowerCase()));

  // Consulta el historial al montar el componente y cuando se reintenta.
  useEffect(() => {
    async function cargar() {
      setCargando(true);
      setError("");
      try {
        const respuesta = await obtenerPlanillas();
        setPlanillas(extraerLista(respuesta));
      } catch (err) {
        setError(err.message || "No se pudo cargar el historial.");
      } finally {
        setCargando(false);
      }
    }

    cargar();
  }, [intento]);

  // Solicita una planilla por ID; valida el detalle antes de mostrarlo.
  async function verDetalle(id) {
    if (cargandoDetalle) return;
    setCargandoDetalle(true);
    setError("");
    setDetalle(null);
    setEmpleadoSeleccionado(null);

    try {
      const respuesta = await obtenerPlanilla(id);
      const datos = respuesta?.data ?? respuesta;
      const resultado = datos?.planilla ?? datos;
      if (!resultado?.periodo || !Array.isArray(resultado.empleados ?? resultado.detalle)) throw new Error("Detalle de planilla inválido.");
      setDetalle(resultado);
    } catch (err) {
      setError(err.message || "No se pudo consultar la planilla.");
    } finally { setCargandoDetalle(false); }
  }

  async function registrarPago(planilla) {
    if (pagando != null) return;
    if (!window.confirm(`¿Marcar como pagada la planilla ${planilla.periodo}?`)) return;
    setPagando(planilla.id);
    setError("");
    try {
      await pagarPlanilla(planilla.id);
      setIntento(value => value + 1);
    } catch (err) {
      setError(err.message || "No se pudo registrar el pago de la planilla.");
    } finally {
      setPagando(null);
    }
  }

  if (cargando) return <Spinner />;

  // Obtiene los empleados de la planilla seleccionada, no del listado actual.
  const empleados = detalle?.empleados ?? detalle?.detalle ?? [];

  return (
    <div>
      <h4>Historial de planillas</h4>
      {error && <Alert color="danger">{error} <Button size="sm" onClick={() => setIntento(i => i+1)}>Recargar historial</Button></Alert>}
      {cargandoDetalle && <Spinner size="sm" />}

      <Input className="mb-3" aria-label="Buscar período" placeholder="Buscar período (AAAA-MM)" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
      <div className="rrhh-table-frame">
      <div className="rrhh-table-bar"><strong>Planillas registradas</strong><span>{visibles.length} resultados</span></div>
      <Table responsive hover className="rrhh-data-table">
        <thead>
          <tr>
            <th>Período</th>
            <th>Fecha de generación</th>
            <th className="rrhh-number">Total de planilla</th>
            <th>Estado</th>
            <th>Acción</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((planilla) => (
            <tr key={planilla.id}>
              <td className="rrhh-name">{planilla.periodo}</td>
              <td>
                {planilla.fechaGeneracion
                  ? new Date(planilla.fechaGeneracion).toLocaleDateString("es-SV")
                  : "—"}
              </td>
              <td className="rrhh-number rrhh-net">{moneda(planilla.total ?? planilla.totalLiquido)}</td>
              <td><Badge color={planilla.estado === "PAGADA" ? "success" : "warning"}>{planilla.estado ?? "GENERADA"}</Badge></td>
              <td>
                <div className="d-flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    color="secondary" outline className="rrhh-action"
                    disabled={cargandoDetalle || pagando != null}
                    onClick={() => verDetalle(planilla.id)}
                  >
                    Ver detalle
                  </Button>
                  {!modoDemostracion && planilla.estado === "GENERADA" && (
                    <Button
                      size="sm"
                      color="primary"
                      disabled={pagando != null}
                      onClick={() => registrarPago(planilla)}
                    >
                      {pagando === planilla.id ? <Spinner size="sm" /> : "Pagar"}
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {visibles.length === 0 && (
            <tr>
              <td colSpan="5" className="text-center text-muted">
                No hay planillas que coincidan con la consulta.
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <div className="rrhh-table-footer">Mostrando {visibles.length} de {planillas.length} planillas</div>
      </div>

      {detalle && (
        <Modal isOpen={!empleadoSeleccionado} size="xl" className="rrhh-modal rrhh-detail-modal" toggle={() => setDetalle(null)}>
          <ModalHeader toggle={() => setDetalle(null)}>
            <strong>Detalle: {detalle.periodo}</strong>
          </ModalHeader>
          <ModalBody>
            {detalle?.calculoAcademico && <Alert color="warning">Cálculo académico registrado; no válido para pagos reales sin validación.</Alert>}
            <TablaPlanilla empleados={empleados} onBoleta={setEmpleadoSeleccionado} />
          </ModalBody>
        </Modal>
      )}

      {empleadoSeleccionado && (
        <BoletaPago
          empleado={empleadoSeleccionado}
          periodo={detalle?.periodo}
          fechaGeneracion={detalle?.fechaGeneracion}
          simulada={detalle?.simulada}
          calculoAcademico={detalle?.calculoAcademico}
          onCerrar={() => setEmpleadoSeleccionado(null)}
        />
      )}
    </div>
  );
}
