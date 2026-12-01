// Listado de empleados: permite buscar, filtrar, registrar, editar y dar de baja.

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Input,
  Spinner,
  Table, Modal, ModalHeader, ModalBody, ModalFooter,
} from "reactstrap";
import {
  actualizarEmpleado,
  crearEmpleado,
  darBajaEmpleado,
  obtenerEmpleados,
  restablecerContrasenaEmpleado,
} from "../../api/rrhh";
import EmpleadoForm from "./EmpleadoForm";
import { modoDemostracion } from "../../api/mode";
import useSucursal from "../../hooks/useSucursal";
import { longitudContrasenaValida } from "../../utils/validaciones";

// Normaliza el formato de respuesta de empleados.
function extraerEmpleados(respuesta) {
  const datos = respuesta?.data ?? respuesta;
  if (Array.isArray(datos)) return datos;
  if (Array.isArray(datos?.empleados)) return datos.empleados;
  throw new Error("Respuesta de empleados inválida.");
}

export default function Empleados() {
  const { sucursalId, usuario } = useSucursal();
  const [empleados, setEmpleados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtroCargo, setFiltroCargo] = useState("todos");
  const [filtroEstado, setFiltroEstado] = useState("activos");
  const [modalAbierto, setModalAbierto] = useState(false);
  const [empleadoEditar, setEmpleadoEditar] = useState(null);
  const [baja, setBaja] = useState(null);
  const [ficha, setFicha] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [confirmTemporaryPassword, setConfirmTemporaryPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);
  const [orden, setOrden] = useState({ campo: "nombre", asc: true });
  const [pagina, setPagina] = useState(1);
  const porPagina = 10;

  // Consulta el servicio de RRHH y actualiza el listado.
  const cargarEmpleados = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const respuesta = await obtenerEmpleados();
      setEmpleados(extraerEmpleados(respuesta));
    } catch (err) {
      setError(err.message || "No se pudieron cargar los empleados.");
    } finally {
      setCargando(false);
    }
  }, [sucursalId]);

  useEffect(() => {
    cargarEmpleados();
  }, [cargarEmpleados]);

  // Aplica los filtros de nombre, cargo y estado sobre los datos cargados.
  const empleadosFiltrados = empleados.filter((empleado) => {
    const consulta = busqueda.trim().toLowerCase();
    const coincideNombre = `${empleado.nombre ?? ""} ${empleado.dui ?? ""}`.toLowerCase().includes(consulta);

    const coincideCargo =
      filtroCargo === "todos" ||
      String(empleado.cargo).toLowerCase() === filtroCargo;

    const coincideEstado =
      filtroEstado === "todos" ||
      (filtroEstado === "activos" && empleado.activo !== false) ||
      (filtroEstado === "inactivos" && empleado.activo === false);

    return coincideNombre && coincideCargo && coincideEstado;
  });

  const ordenados = [...empleadosFiltrados].sort((a, b) => {
    const { campo, asc } = orden;
    const diferencia = campo === "salarioMensual"
      ? Number(a[campo] ?? 0) - Number(b[campo] ?? 0)
      : String(a[campo] ?? "").localeCompare(String(b[campo] ?? ""), "es", { numeric: true });
    return asc ? diferencia : -diferencia;
  });
  const totalPaginas = Math.max(1, Math.ceil(ordenados.length / porPagina));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = ordenados.slice((paginaActual - 1) * porPagina, paginaActual * porPagina);
  function ordenar(campo) {
    setOrden(prev => ({ campo, asc: prev.campo === campo ? !prev.asc : true }));
    setPagina(1);
  }

  function cerrarModalReset() {
    if (resettingPassword) return;
    setResetTarget(null);
    setTemporaryPassword("");
    setConfirmTemporaryPassword("");
    setResetError("");
  }

  function encabezado(campo, titulo, clase = "") {
    return <th scope="col" className={clase} aria-sort={orden.campo === campo ? (orden.asc ? "ascending" : "descending") : "none"}><button type="button" className="rrhh-sort" onClick={() => ordenar(campo)}>{titulo}<span aria-hidden="true">{orden.campo === campo ? (orden.asc ? "↑" : "↓") : "↕"}</span></button></th>;
  }

  // Abre el formulario sin un empleado seleccionado para crear un registro.
  function abrirNuevo() {
    setError("");
    setEmpleadoEditar(null);
    setModalAbierto(true);
  }

  // Reutiliza el mismo formulario con los datos del empleado seleccionado.
  function abrirEdicion(empleado) {
    setError("");
    setEmpleadoEditar(empleado);
    setModalAbierto(true);
  }

  // Decide entre crear o actualizar y vuelve a cargar el listado tras guardar.
  async function guardarEmpleado(datos) {
    if (guardando) return;
    setGuardando(true);
    setError("");
    setMensaje("");

    try {
      if (empleadoEditar) {
        await actualizarEmpleado(empleadoEditar.id, datos);
        setMensaje("Empleado actualizado.");
      } else {
        await crearEmpleado(datos);
        setMensaje(modoDemostracion
          ? "Empleado registrado."
          : "Empleado registrado con acceso al sistema. Entrega la contraseña temporal de forma segura.");
      }

      setModalAbierto(false);
      setEmpleadoEditar(null);
      await cargarEmpleados();
    } catch (err) {
      setError(err.message || "No se pudo guardar el empleado.");
    } finally {
      setGuardando(false);
    }
  }

  async function restablecerContrasena() {
    if (!longitudContrasenaValida(temporaryPassword)) {
      setResetError("La contraseña temporal debe tener entre 12 y 72 bytes.");
      return;
    }
    if (temporaryPassword !== confirmTemporaryPassword) {
      setResetError("La contraseña temporal y su confirmación no coinciden.");
      return;
    }

    setResettingPassword(true);
    setResetError("");
    try {
      await restablecerContrasenaEmpleado(resetTarget.id, temporaryPassword);
      setResetTarget(null);
      setTemporaryPassword("");
      setConfirmTemporaryPassword("");
      setMensaje("Contraseña temporal asignada. El empleado deberá cambiarla al iniciar sesión.");
    } catch (requestError) {
      setResetError(requestError.message || "No se pudo restablecer la contraseña.");
    } finally {
      setResettingPassword(false);
    }
  }

  // Pide confirmación y desactiva al empleado sin eliminarlo.
  async function darDeBaja(empleado) {
    setBaja(null);
    if (guardando) return;
    setGuardando(true);
    setError("");
    setMensaje("");

    try {
      await darBajaEmpleado(empleado.id);
      setMensaje("Empleado dado de baja.");
      await cargarEmpleados();
    } catch (err) {
      setError(err.message || "No se pudo dar de baja al empleado.");
    } finally { setGuardando(false); }
  }

  if (cargando) return <Spinner />;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4>Empleados</h4>
        <Button color="primary" onClick={abrirNuevo} disabled={guardando}>
          + Nuevo empleado
        </Button>
      </div>

      {error && !modalAbierto && <Alert color="danger">{error} <Button size="sm" onClick={cargarEmpleados}>Recargar lista</Button></Alert>}
      {mensaje && <Alert color="success">{mensaje}</Alert>}

      <div className="row g-2 mb-3">
        <div className="col-md-4">
          <Input
            aria-label="Buscar por nombre o DUI"
            placeholder="Buscar por nombre o DUI"
            value={busqueda}
            onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }}
          />
        </div>
        <div className="col-md-4">
          <Input
            type="select"
            value={filtroCargo}
            aria-label="Filtrar por cargo"
            onChange={(e) => { setFiltroCargo(e.target.value); setPagina(1); }}
          >
            <option value="todos">Todos los cargos</option>
            <option value="barista">Barista</option>
            <option value="cajero">Cajero</option>
            <option value="gerente">Gerente</option>
          </Input>
        </div>
        <div className="col-md-4">
          <Input
            type="select"
            value={filtroEstado}
            aria-label="Filtrar por estado"
            onChange={(e) => { setFiltroEstado(e.target.value); setPagina(1); }}
          >
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
            <option value="todos">Todos los estados</option>
          </Input>
        </div>
      </div>

      <div className="rrhh-table-frame">
      <div className="rrhh-table-bar"><strong>Directorio de personal</strong><span>{empleadosFiltrados.length} empleados encontrados</span></div>
      <Table responsive hover className="rrhh-data-table rrhh-employees-table">
        <thead>
          <tr>
            {encabezado("nombre", "Nombre completo")}
            {encabezado("dui", "DUI")}
            {encabezado("cargo", "Cargo")}
            {encabezado("salarioMensual", "Salario mensual", "rrhh-number")}
            {encabezado("fechaIngreso", "Fecha de ingreso")}
            <th scope="col">Estado</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((empleado) => (
            <tr key={empleado.id}>
              <td className="rrhh-name">
                <button type="button" className="rrhh-record-link" disabled={guardando} onClick={() => setFicha(empleado)} aria-label={`Abrir ficha de ${empleado.nombre}`}>
                  {empleado.nombre}
                </button>
              </td>
              <td>{empleado.dui}</td>
              <td className="text-capitalize">{empleado.cargo}</td>
              <td className="rrhh-number">${Number(empleado.salarioMensual || 0).toFixed(2)}</td>
              <td>{empleado.fechaIngreso?.slice(0, 10)}</td>
              <td>
                <span className={`rrhh-status ${empleado.activo === false ? "inactive" : "active"}`}>{empleado.activo === false ? "Inactivo" : "Activo"}</span>
              </td>
            </tr>
          ))}
          {empleadosFiltrados.length === 0 && (
            <tr>
              <td colSpan="6" className="text-center text-muted">
                No hay empleados que coincidan con los filtros.
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <div className="rrhh-table-footer rrhh-pagination">
        <span>Mostrando {ordenados.length ? (paginaActual - 1) * porPagina + 1 : 0}–{Math.min(paginaActual * porPagina, ordenados.length)} de {ordenados.length}</span>
        <div className="rrhh-actions"><Button size="sm" outline color="secondary" disabled={paginaActual <= 1} onClick={() => setPagina(paginaActual - 1)}>Anterior</Button><span>{paginaActual} / {totalPaginas}</span><Button size="sm" outline color="secondary" disabled={paginaActual >= totalPaginas} onClick={() => setPagina(paginaActual + 1)}>Siguiente</Button></div>
      </div></div>
      <Modal className="rrhh-modal rrhh-employee-record" isOpen={Boolean(ficha)} toggle={() => setFicha(null)} centered size="lg">
        <ModalHeader toggle={() => setFicha(null)}>{ficha?.nombre || "Ficha de empleado"}</ModalHeader>
        <ModalBody>
          <div className="rrhh-record-heading">
            <span>Expediente de personal</span>
            <span className={`rrhh-status ${ficha?.activo === false ? "inactive" : "active"}`}>{ficha?.activo === false ? "Inactivo" : "Activo"}</span>
          </div>
          <h5 className="rrhh-record-section">Datos de identificación</h5>
          <dl className="rrhh-record">
            <div><dt>Nombre completo</dt><dd>{ficha?.nombre ?? "—"}</dd></div>
            <div><dt>DUI</dt><dd>{ficha?.dui ?? "—"}</dd></div>
          </dl>
          <h5 className="rrhh-record-section">Información laboral</h5>
          <dl className="rrhh-record">
            <div><dt>Cargo</dt><dd className="text-capitalize">{ficha?.cargo ?? "—"}</dd></div>
            <div><dt>Salario mensual</dt><dd className="rrhh-number">${Number(ficha?.salarioMensual ?? 0).toFixed(2)}</dd></div>
            <div><dt>Fecha de ingreso</dt><dd>{ficha?.fechaIngreso?.slice(0,10) ?? "—"}</dd></div>
            <div><dt>Estado laboral</dt><dd>{ficha?.activo === false ? "Inactivo" : "Activo"}</dd></div>
          </dl>
        </ModalBody>
        <ModalFooter className="rrhh-record-footer">
          {ficha?.activo !== false && <Button color="danger" outline disabled={guardando} className="rrhh-record-deactivate" onClick={() => { setBaja(ficha); setFicha(null); }}>Dar de baja</Button>}
          <div className="rrhh-record-footer-main">
            <Button color="secondary" outline onClick={() => setFicha(null)}>Cerrar</Button>
            {!modoDemostracion &&
              usuario?.role === "admin" &&
              ficha?.activo !== false &&
              Number(ficha?.id) !== Number(usuario?.employeeId) && (
                <Button
                  color="warning"
                  outline
                  disabled={guardando || resettingPassword}
                  onClick={() => {
                    setResetTarget(ficha);
                    setTemporaryPassword("");
                    setConfirmTemporaryPassword("");
                    setResetError("");
                    setFicha(null);
                  }}
                >
                  Restablecer contraseña
                </Button>
              )}
            <Button color="primary" disabled={guardando} onClick={() => { abrirEdicion(ficha); setFicha(null); }}>Editar información</Button>
          </div>
        </ModalFooter>
      </Modal>

      <Modal
        className="rrhh-modal"
        isOpen={Boolean(resetTarget)}
        toggle={cerrarModalReset}
      >
        <ModalHeader toggle={cerrarModalReset}>
          Restablecer contraseña
        </ModalHeader>
        <ModalBody>
          {resetError && <Alert color="danger">{resetError}</Alert>}
          <p>
            Define una contraseña temporal para {resetTarget?.nombre}. Se cerrarán sus sesiones
            y deberá cambiarla al volver a iniciar sesión.
          </p>
          <Input
            aria-label="Contraseña temporal"
            type="password"
            autoComplete="new-password"
            maxLength={72}
            value={temporaryPassword}
            onChange={event => setTemporaryPassword(event.target.value)}
          />
          <Input
            className="mt-3"
            aria-label="Confirmar contraseña temporal"
            type="password"
            autoComplete="new-password"
            maxLength={72}
            value={confirmTemporaryPassword}
            onChange={event => setConfirmTemporaryPassword(event.target.value)}
          />
        </ModalBody>
        <ModalFooter>
          <Button
            color="secondary"
            outline
            disabled={resettingPassword}
            onClick={cerrarModalReset}
          >
            Cancelar
          </Button>
          <Button
            color="warning"
            disabled={resettingPassword}
            onClick={restablecerContrasena}
          >
            {resettingPassword ? "Actualizando..." : "Asignar contraseña temporal"}
          </Button>
        </ModalFooter>
      </Modal>

      <Modal className="rrhh-modal" isOpen={Boolean(baja)} toggle={() => setBaja(null)}>
        <ModalHeader toggle={() => setBaja(null)}>Dar de baja</ModalHeader>
        <ModalBody>¿Dar de baja a {baja?.nombre}? Su historial se conservará.</ModalBody>
        <ModalFooter><Button outline onClick={() => setBaja(null)}>Cancelar</Button><Button color="danger" disabled={guardando} onClick={() => darDeBaja(baja)}>Confirmar baja</Button></ModalFooter>
      </Modal>
      <EmpleadoForm
        abierto={modalAbierto}
        empleado={empleadoEditar}
        onGuardar={guardarEmpleado}
        onCancelar={() => { if (!guardando) { setModalAbierto(false); setError(""); } }}
        errorServidor={error}
        guardando={guardando}
        esAdmin={usuario?.role === "admin"}
      />
    </div>
  );
}
