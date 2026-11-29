// Formulario de cierre: compara los montos esperados y contados por medio de pago.

import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Form,
  FormGroup,
  Input,
  Label,
  Spinner,
  Table,
} from "reactstrap";
import { obtenerResumenCaja } from "../../api/caja";
import { modoDemostracion } from "../../api/mode";

const moneda = (valor) =>
  new Intl.NumberFormat("es-SV", {
    style: "currency",
    currency: "USD",
  }).format(Number(valor || 0));

// Normaliza la respuesta de la API y verifica que los montos sean válidos.
function normalizarResumen(respuesta) {
  const datos = respuesta?.data ?? respuesta;
  const live = datos?.live ?? datos;
  const metodos = live?.salesByMethod ?? {};
  const digital = Number(
    live?.digitalEsperado ?? live?.digital ?? datos?.digitalEsperado ?? NaN
  );
  const resumen = {
    efectivo: Number(live?.expectedCash ?? datos?.efectivoEsperado ?? datos?.efectivo ?? NaN),
    tarjeta: Number(metodos.tarjeta ?? datos?.tarjetaEsperada ?? datos?.tarjeta ?? NaN),
    bitcoin: Number(metodos.bitcoin ?? datos?.bitcoinEsperado ?? datos?.bitcoin ?? (modoDemostracion ? 0 : NaN)),
    chivo: Number(metodos.chivo ?? datos?.chivoEsperado ?? datos?.chivo ?? (modoDemostracion ? 0 : NaN)),
    digital,
  };
  const claves = modoDemostracion
    ? ["efectivo", "tarjeta", "digital"]
    : ["efectivo", "tarjeta", "bitcoin", "chivo"];
  if (claves.some(clave => !Number.isFinite(resumen[clave]) || resumen[clave] < 0)) {
    throw new Error("Resumen de caja incompleto.");
  }
  return resumen;
}

export default function CierreCaja({ caja, onCerrar, guardando, ciego = false }) {
  const [esperado, setEsperado] = useState({
    efectivo: 0,
    tarjeta: 0,
    bitcoin: 0,
    chivo: 0,
    digital: 0,
  });
  const [contado, setContado] = useState({
    efectivo: "",
    tarjeta: "",
    bitcoin: "",
    chivo: "",
    digital: "",
  });
  const [observacion, setObservacion] = useState("");
  const [cargando, setCargando] = useState(true);
  const [resumenValido, setResumenValido] = useState(false);
  const [intento, setIntento] = useState(0);
  const [error, setError] = useState("");
  const metodos = modoDemostracion
    ? [["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["digital", "Digital"]]
    : [["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["bitcoin", "Bitcoin"], ["chivo", "Chivo Wallet"]];

  // Consulta el resumen al abrir el formulario o al reintentar la carga.
  useEffect(() => {
    async function cargarResumen() {
      setCargando(true);
      setResumenValido(false);
      setError("");
      try {
        const respuesta = await obtenerResumenCaja();
        setEsperado(normalizarResumen(respuesta));
        setResumenValido(true);
      } catch (err) {
        setError(err.message || "No se pudo cargar el resumen de caja.");
      } finally {
        setCargando(false);
      }
    }

    cargarResumen();
  }, [caja?.id, intento]);

  // Calcula el sobrante o faltante por método cuando cambian los conteos.
  const diferencias = useMemo(() => Object.fromEntries(
    metodos.map(([key]) => [
      key,
      Math.round(Number(contado[key] || 0) * 100 - Math.round(esperado[key] * 100)) / 100,
    ])
  ), [contado, esperado, metodos]);

  const diferenciaTotal = Object.values(diferencias).reduce(
    (total, diferencia) => total + diferencia,
    0
  );

  // Solo considera diferencias cuando se han ingresado todos los conteos.
  const completo = metodos.every(([key]) => contado[key] !== "");
  const hayDiferencias = completo && Object.values(diferencias).some(
    (diferencia) => Math.abs(diferencia) >= 0.01
  );

  function cambiarConteo(metodo, valor) {
    setContado((actual) => ({ ...actual, [metodo]: valor }));
  }

  // Valida los montos, exige una explicación si hay diferencias y confirma el cierre.
  function manejarSubmit(evento) {
    evento.preventDefault();
    if (!resumenValido || guardando) return;
    setError("");

    const camposIncompletos = metodos.some(
      ([key]) => contado[key] === "" || !Number.isFinite(Number(contado[key])) || Number(contado[key]) < 0
    );

    if (camposIncompletos) {
      setError("Ingresa el monto contado de los tres métodos de pago.");
      return;
    }

    if ((ciego || hayDiferencias) && !observacion.trim()) {
      setError(ciego ? "Registra una observación (indica si no hubo incidencias)." : "Explica la diferencia en el campo de observaciones.");
      return;
    }

    onCerrar(modoDemostracion
      ? {
          turnoId: caja.id,
          efectivoContado: Number(contado.efectivo),
          tarjetaContada: Number(contado.tarjeta),
          digitalContado: Number(contado.digital),
          observacion: observacion.trim(),
        }
      : {
          turnoId: caja.id,
          efectivoContado: Number(contado.efectivo),
          tarjetaContada: Number(contado.tarjeta),
          bitcoinContado: Number(contado.bitcoin),
          chivoContado: Number(contado.chivo),
          observacion: observacion.trim(),
        });
  }

  if (cargando) return <Spinner />;
  if (!resumenValido) return <Alert color="danger">{error} <Button size="sm" onClick={() => setIntento(i => i + 1)}>Reintentar</Button></Alert>;

  return (
    <div className="caja-form">
      
      <div className="card-body">
        <p className="text-muted mb-3">
          {ciego ? "Registra los importes verificados de cada medio de pago. Los valores esperados no se muestran en este perfil." : "Compara los montos registrados por el sistema con los importes verificados."}
        </p>

        {caja?.cajeroNombre && (
          <p>
            <strong>Cajero:</strong> {caja.cajeroNombre}
          </p>
        )}
        {error && <Alert color="danger">{error}</Alert>}

        <Form onSubmit={manejarSubmit}>
          <Table responsive bordered>
            <thead>
              <tr>
                <th>Método de pago</th>
                {!ciego && <th className="text-end">Esperado</th>}
                <th>Verificado</th>
                {!ciego && <th className="text-end">Diferencia</th>}
              </tr>
            </thead>
            <tbody>
                {metodos.map(([key, label]) => (
                <tr key={key}>
                  <td>{label}</td>
                  {!ciego && <td className="text-end">{moneda(esperado[key])}</td>}
                  <td style={{ minWidth: "145px" }}>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={contado[key]}
                      onChange={(e) => cambiarConteo(key, e.target.value)}
                      required
                    />
                  </td>
                  {!ciego && <td
                    className={
                      Math.abs(diferencias[key]) >= 0.01
                        ? "text-danger fw-bold"
                        : "text-success"
                    }
                  >
                    {contado[key] === "" ? "—" : moneda(diferencias[key])}
                  </td>}
                </tr>
              ))}
            </tbody>
            {!ciego && <tfoot>
              <tr>
                <th colSpan="3">Diferencia total</th>
                <th className={hayDiferencias ? "text-danger" : "text-success"}>
                  {completo ? moneda(diferenciaTotal) : "—"}
                </th>
              </tr>
            </tfoot>}
          </Table>

          {!ciego && hayDiferencias && (
            <Alert color="warning">
              Se detectaron diferencias. Debes registrar una observación antes
              de cerrar la caja.
            </Alert>
          )}

          <FormGroup>
            <Label for="observacion">Observaciones</Label>
            <Input
              id="observacion"
              type="textarea"
              rows="3"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
              required={ciego}
              placeholder={ciego ? "Describe las incidencias o indica que no hubo incidencias." : "Registra cualquier incidencia durante el turno."}
            />
          </FormGroup>

          <Button color="primary" type="submit" disabled={guardando || !completo}>
            {guardando ? <Spinner size="sm" /> : "Confirmar cierre"}
          </Button>
        </Form>
      </div>
    </div>
  );
}
