// Formulario de apertura: selecciona un cajero activo e indica el fondo inicial.

import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Form,
  FormGroup,
  Input,
  Label,
  Spinner,
} from "reactstrap";
import { obtenerEmpleados } from "../../api/rrhh";
import { listarCajasDisponibles } from '../../api/caja.js';
import { modoDemostracion } from '../../api/mode.js';
import { obtenerUsuarioActual } from '../../api/auth.js';

// Admite la lista directa o una respuesta envuelta en data/empleados.
function extraerLista(respuesta, propiedad) {
  const datos = respuesta?.data ?? respuesta;
  if (Array.isArray(datos)) return datos;
  if (Array.isArray(datos?.[propiedad])) return datos[propiedad];
  throw new Error("Respuesta de empleados inválida.");
}

function AperturaCajaMock({ onAbrir, guardando, responsableId }) {
  const [cajeros, setCajeros] = useState([]);
  const [cajeroId, setCajeroId] = useState(responsableId ? String(responsableId) : "");
  const [montoInicial, setMontoInicial] = useState("");
  const [cargandoCajeros, setCargandoCajeros] = useState(true);
  const [error, setError] = useState("");

  // Carga los empleados al montar el formulario y filtra los cajeros activos.
  useEffect(() => {
    async function cargarCajeros() {
      try {
        const respuesta = await obtenerEmpleados();
        const empleados = extraerLista(respuesta, "empleados");
        if (!Array.isArray(empleados)) throw new Error("Respuesta de empleados inválida.");
        const disponibles = empleados.filter(
          (empleado) =>
            empleado.activo !== false &&
            ["cajero", "gerente"].includes(String(empleado.cargo).toLowerCase())
        );
        setCajeros(disponibles);
      } catch (err) {
        setError(err.message || "No se pudieron cargar los cajeros.");
      } finally {
        setCargandoCajeros(false);
      }
    }

    cargarCajeros();
  }, []);

  // Valida los campos antes de pasar los datos al componente Caja.
  function manejarSubmit(evento) {
    evento.preventDefault();
    if (guardando) return;
    setError("");

    if (!cajeroId) {
      setError("Selecciona al cajero responsable.");
      return;
    }

    if (montoInicial.trim() === "" || !Number.isFinite(Number(montoInicial)) || Number(montoInicial) < 0) {
      setError("El monto inicial debe ser mayor o igual a cero.");
      return;
    }

    onAbrir({
      cajeroId: Number(cajeroId),
      montoInicial: Number(montoInicial),
    });
  }

  return (
    <div className="caja-form">
      
      <div className="card-body">
        <p className="text-muted">
          Registra quién inicia el turno y cuánto efectivo recibe.
        </p>

        {error && <Alert color="danger">{error}</Alert>}

        {cargandoCajeros ? (
          <Spinner size="sm" /> 
        ) : (
          <Form onSubmit={manejarSubmit}>
            <FormGroup>
              <Label for="cajeroId">Responsable del turno</Label>
              <Input
                id="cajeroId"
                type="select"
                disabled={Boolean(responsableId)}
                value={cajeroId}
                onChange={(e) => setCajeroId(e.target.value)}
                required
              >
                <option value="">Selecciona un responsable</option>
                {cajeros.map((cajero) => (
                  <option key={cajero.id} value={cajero.id}>
                    {cajero.nombre}
                  </option>
                ))}
              </Input>
              {cajeros.length === 0 && (
                <small className="text-danger">
                  No hay cajeros o gerentes activos.
                </small>
              )}
            </FormGroup>

            <FormGroup>
              <Label for="montoInicial">Monto inicial en efectivo ($)</Label>
              <Input
                id="montoInicial"
                type="number"
                min="0"
                step="0.01"
                value={montoInicial}
                onChange={(e) => setMontoInicial(e.target.value)}
                required
              />
            </FormGroup>

            <Button
              color="primary"
              type="submit"
              disabled={guardando || cargandoCajeros || cajeros.length === 0}
            >
              {guardando ? <Spinner size="sm" /> : "Abrir turno"}
            </Button>
          </Form>
        )}
      </div>
    </div>
  );
}

function AperturaCajaReal({onAbrir,guardando}) {
  const user=obtenerUsuarioActual();
  const [cajas,setCajas]=useState([]),[cajaId,setCajaId]=useState(''),[monto,setMonto]=useState(''),[error,setError]=useState(''),[cargando,setCargando]=useState(true);
  useEffect(()=>{let activo=true;listarCajasDisponibles().then(r=>{if(!activo)return;const lista=r.data;if(!Array.isArray(lista))throw new Error('Lista de cajas inválida.');setCajas(lista);if(lista.length===1)setCajaId(String(lista[0].id));}).catch(e=>{if(activo)setError(e.message);}).finally(()=>{if(activo)setCargando(false);});return()=>{activo=false;};},[]);
  return <Form onSubmit={e=>{e.preventDefault();if(!guardando&&cajaId&&monto!==''&&Number.isFinite(Number(monto))&&Number(monto)>=0)onAbrir({cajaId:Number(cajaId),cajeroId:user.employeeId,montoInicial:Number(monto)});}}>
    {error&&<Alert color="danger">{error}</Alert>}
    <FormGroup><Label>Responsable autenticado</Label><Input readOnly value={user?.name??''}/></FormGroup>
    <FormGroup><Label for="real-caja">Caja física</Label><Input id="real-caja" type="select" required value={cajaId} onChange={e=>setCajaId(e.target.value)} disabled={cargando||guardando}><option value="">Seleccionar caja</option>{cajas.map(c=><option key={c.id} value={c.id}>Caja {c.numero}</option>)}</Input>{!cargando&&!cajas.length&&<small>No hay cajas disponibles en tu sucursal.</small>}</FormGroup>
    <FormGroup><Label for="real-monto">Monto inicial</Label><Input id="real-monto" type="number" min="0" step="0.01" required value={monto} onChange={e=>setMonto(e.target.value)}/></FormGroup>
    <Button color="primary" disabled={cargando||guardando||!cajaId||monto===''}>Abrir turno</Button></Form>;
}
export default function AperturaCaja(props){return modoDemostracion?<AperturaCajaMock {...props}/>:<AperturaCajaReal {...props}/>;}
