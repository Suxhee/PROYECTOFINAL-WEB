// Generación de planilla quincenal: solicita el cálculo a la capa API y presenta su resultado.

import { useState } from "react";
import {
  Alert,
  Button,
  Form,
  FormGroup,
  Input,
  Label,
  Spinner,
  Modal, ModalHeader, ModalBody, ModalFooter,
} from "reactstrap";
import { generarPlanilla } from "../../api/rrhh";
import BoletaPago from "./BoletaPago";
import TablaPlanilla from "./TablaPlanilla";

const moneda = (valor) =>
  new Intl.NumberFormat("es-SV", {
    style: "currency",
    currency: "USD",
  }).format(Number(valor || 0));

// Admite nombres alternativos de campos en el detalle devuelto por la API.
function obtenerValor(empleado, posibles) {
  for (const campo of posibles) {
    if (empleado?.[campo] !== undefined && empleado?.[campo] !== null) {
      return Number(empleado[campo]);
    }
  }
  return 0;
}

// obtiene la fecha actual de El Salvador
function obtenerFechaActual() {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/El_Salvador",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const obtenerParte = tipo =>
    Number(partes.find(parte => parte.type === tipo).value);

  return {
    anio: obtenerParte("year"),
    mes: obtenerParte("month"),
    dia: obtenerParte("day"),
  };
}

export default function Planilla() {
  // Inicializa el período con el año, mes y quincena actuales.
  const hoy = obtenerFechaActual();
  const [anio, setAnio] = useState(String(hoy.anio));
  const [mes, setMes] = useState(String(hoy.mes));
  const [quincena, setQuincena] = useState(hoy.dia <= 15 ? "1" : "2");
  const [planilla, setPlanilla] = useState(null);
  const [empleadoSeleccionado, setEmpleadoSeleccionado] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [confirmar, setConfirmar] = useState(false);

  // valida que el periodo seleccionado sea valido y no sea futuro
  function validarPeriodo() {
    const anioSeleccionado = Number(anio);
    const mesSeleccionado = Number(mes);
    const quincenaSeleccionada = Number(quincena);

    if (
      !Number.isInteger(anioSeleccionado) ||
      anioSeleccionado < 2020 ||
      anioSeleccionado > 2100
    ) {
      setError("Año inválido.");
      return false;
    }

    if (
      !Number.isInteger(mesSeleccionado) ||
      mesSeleccionado < 1 ||
      mesSeleccionado > 12
    ) {
      setError("Mes inválido.");
      return false;
    }

    if (![1, 2].includes(quincenaSeleccionada)) {
      setError("Quincena inválida.");
      return false;
    }

    const fechaActual = obtenerFechaActual();

    const inicioQuincena = Date.UTC(
      anioSeleccionado,
      mesSeleccionado - 1,
      quincenaSeleccionada === 1 ? 1 : 16
    );

    const fechaHoy = Date.UTC(
      fechaActual.anio,
      fechaActual.mes - 1,
      fechaActual.dia
    );

    // impide generar una planilla antes de que comience su quincena
    if (inicioQuincena > fechaHoy) {
      setError("La quincena seleccionada todavía no ha comenzado.");
      return false;
    }

    setError("");
    return true;
  }

  // Valida el período, confirma la acción y solicita generar la planilla.
  function manejarGeneracion(evento) {
    evento.preventDefault();

    if (cargando || !validarPeriodo()) return;

    setConfirmar(true);
  }

  async function confirmarGeneracion() {
    setConfirmar(false);

    // vuelve a validar antes de enviar la solicitud al backend
    if (cargando || !validarPeriodo()) return;

    setCargando(true);
    setError("");
    setPlanilla(null);
    setEmpleadoSeleccionado(null);

    try {
      const respuesta = await generarPlanilla({
        anio: Number(anio),
        mes: Number(mes),
        quincena: Number(quincena),
      });

      // Extrae y comprueba el resultado antes de mostrarlo.
      const datos = respuesta?.data ?? respuesta;
      const resultado = datos?.planilla ?? datos;
      if (!resultado?.periodo || !Array.isArray(resultado.empleados ?? resultado.detalle)) throw new Error("Respuesta de planilla incompleta.");
      setPlanilla(resultado);
    } catch (err) {
      setError(err.message || "No se pudo generar la planilla.");
    } finally {
      setCargando(false);
    }
  }

  const empleados = planilla?.empleados ?? planilla?.detalle ?? [];
  // Suma los importes devueltos; no recalcula las deducciones individuales.
  const totales = empleados.reduce(
    (acumulado, empleado) => ({
      salario:
        acumulado.salario +
        obtenerValor(empleado, ["salarioQuincenal", "salario"]),
      isss: acumulado.isss + obtenerValor(empleado, ["isss"]),
      afp: acumulado.afp + obtenerValor(empleado, ["afp"]),
      renta: acumulado.renta + obtenerValor(empleado, ["renta"]),
      liquido:
        acumulado.liquido +
        obtenerValor(empleado, ["liquidoPagar", "liquido"]),
    }),
    { salario: 0, isss: 0, afp: 0, renta: 0, liquido: 0 }
  );

  return (
    <div>
      <h4>Generación de planilla quincenal</h4>
      <p className="text-muted">
        ISSS, AFP y renta sobre la base gravada. En modo real, el backend calcula y conserva los importes según la configuración del período.
      </p>

      {error && <Alert color="danger">{error}</Alert>}

      <Form onSubmit={manejarGeneracion} className="row g-2 align-items-end mb-4">
        <div className="col-md-3">
          <FormGroup>
            <Label for="anio">Año</Label>
            <Input
              id="anio"
              type="number"
              min="2020"
              max="2100"
              required
              disabled={cargando}
              value={anio}
              onChange={(e) => setAnio(e.target.value)}
            />
          </FormGroup>
        </div>
        <div className="col-md-3">
          <FormGroup>
            <Label for="mes">Mes</Label>
            <Input
              id="mes"
              disabled={cargando}
              type="select"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
            >
              {[
                "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
                "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre",
                "Diciembre",
              ].map((nombre, indice) => (
                <option key={nombre} value={indice + 1}>
                  {nombre}
                </option>
              ))}
            </Input>
          </FormGroup>
        </div>
        <div className="col-md-3">
          <FormGroup>
            <Label for="quincena">Quincena</Label>
            <Input
              id="quincena"
              disabled={cargando}
              type="select"
              value={quincena}
              onChange={(e) => setQuincena(e.target.value)}
            >
              <option value="1">Del 1 al 15</option>
              <option value="2">Del 16 al final del mes</option>
            </Input>
          </FormGroup>
        </div>
        <div className="col-md-3 mb-3">
          <Button color="primary" type="submit" disabled={cargando}>
            {cargando ? <Spinner size="sm" /> : "Generar planilla"}
          </Button>
        </div>
      </Form>

      <Modal className="rrhh-modal" isOpen={confirmar} toggle={() => setConfirmar(false)}>
        <ModalHeader toggle={() => setConfirmar(false)}>Registrar planilla</ModalHeader>
        <ModalBody>Se registrará la quincena {quincena} del mes {mes}/{anio}. Esta acción genera un registro de nómina, no realiza pagos.</ModalBody>
        <ModalFooter><Button outline onClick={() => setConfirmar(false)}>Cancelar</Button><Button color="primary" onClick={confirmarGeneracion}>Confirmar generación</Button></ModalFooter>
      </Modal>
      {planilla && (
        <>
          {/*{planilla.calculoAcademico && <Alert color="warning">Planilla registrada en SQL Server con reglas académicas configuradas; validar deducciones y renta antes de pagos reales.</Alert>}
          {planilla.simulada && <Alert color="warning">Planilla simulada: cálculo académico, no válido para pagos reales.</Alert>}
          */}<div className="d-flex justify-content-between flex-wrap mb-2">
            <div>
              <h5>Resultado de planilla</h5>
              <span className="text-muted">
                {planilla.periodo ||
                  `${mes}/${anio} - quincena ${quincena}`}
              </span>
            </div>
            <div className="rrhh-total"><small>Total líquido a pagar</small><strong>{moneda(totales.liquido)}</strong></div>
          </div>

          <TablaPlanilla empleados={empleados} onBoleta={setEmpleadoSeleccionado} />
        </>
      )}

      {empleadoSeleccionado && (
        <BoletaPago
          empleado={empleadoSeleccionado}
          periodo={planilla?.periodo}
          fechaGeneracion={planilla?.fechaGeneracion}
          simulada={planilla?.simulada}
          calculoAcademico={planilla?.calculoAcademico}
          onCerrar={() => setEmpleadoSeleccionado(null)}
        />
      )}
    </div>
  );
}