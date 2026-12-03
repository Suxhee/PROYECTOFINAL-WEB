// Formulario reutilizable para registrar y editar empleados.

import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Form,
  FormGroup,
  Input,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from "reactstrap";

import { modoDemostracion } from "../../api/mode.js";
import {
  esDuiValido,
  esNumeroPositivo,
  longitudContrasenaValida,
} from "../../utils/validaciones";
import useSucursal from "../../hooks/useSucursal.js";

function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

// Valores iniciales para un empleado nuevo.
const formularioVacio = {
  nombre: "",
  dui: "",
  correo: "",
  cargo: "barista",
  salarioMensual: "",
  fechaIngreso: "",
  branchId: null,
  accessRole: "",
  temporaryPassword: "",
  confirmTemporaryPassword: "",
};

export default function EmpleadoForm({
  abierto,
  empleado,
  onGuardar,
  onCancelar,
  guardando,
  errorServidor,
  esAdmin = false,
}) {
  const {
    sucursalId,
    sucursales,
    cargando,
    cargarSucursales,
  } = useSucursal();
  const [formulario, setFormulario] = useState(formularioVacio);
  const [error, setError] = useState("");

  // Rellena los campos al editar o los reinicia al registrar un empleado nuevo.
  useEffect(() => {
    if (empleado) {
      setFormulario({
        nombre: empleado.nombre ?? "",
        dui: empleado.dui ?? "",
        correo: empleado.correo ?? "",
        cargo: empleado.cargo ?? "barista",
        salarioMensual: empleado.salarioMensual ?? "",
        fechaIngreso: empleado.fechaIngreso?.slice(0, 10) ?? "",
        branchId: empleado.branchId ?? sucursalId,
        accessRole: "",
        temporaryPassword: "",
        confirmTemporaryPassword: "",
      });
    } else {
      setFormulario({
        ...formularioVacio,
        branchId: sucursalId,
      });
    }
    setError("");
  }, [empleado, abierto]);

  useEffect(() => {
    if (abierto) {
      cargarSucursales();
    }
  }, [abierto, cargarSucursales]);

  // Actualiza un campo del formulario sin modificar los demás.
  function cambiar(campo, valor) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }));
  }

  // Valida los datos localmente antes de enviarlos al componente padre.
  function manejarSubmit(evento) {
    evento.preventDefault();
    setError("");

    if (!formulario.nombre.trim()) {
      setError("El nombre del empleado es obligatorio.");
      return;
    }

    if (!esDuiValido(formulario.dui.trim())) {
      setError("El DUI debe tener el formato 00000000-0.");
      return;
    }

    if (!modoDemostracion && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formulario.correo.trim())) {
      setError("Ingresa un correo válido.");
      return;
    }
    if (!formulario.cargo) {
      setError("Selecciona un cargo.");
      return;
    }

    if (
      !esNumeroPositivo(formulario.salarioMensual)
    ) {
      setError("El salario mensual debe ser mayor que cero.");
      return;
    }

    if (!formulario.fechaIngreso) {
      setError("La fecha de ingreso es obligatoria.");
      return;
    }

    if (!Number.isSafeInteger(Number(formulario.branchId)) ||
        Number(formulario.branchId) <= 0) {
      setError("Selecciona una sucursal válida.");
      return;
    }

    if (!empleado && !modoDemostracion) {
      if (!formulario.accessRole) {
        setError("Selecciona el rol de acceso.");
        return;
      }
      if (!longitudContrasenaValida(formulario.temporaryPassword)) {
        setError("La contraseña temporal debe tener entre 12 y 72 bytes.");
        return;
      }
      if (formulario.temporaryPassword !== formulario.confirmTemporaryPassword) {
        setError("La contraseña temporal y su confirmación no coinciden.");
        return;
      }
    }

    const hoy = hoyLocal();
    if (formulario.fechaIngreso > hoy) {
      setError("La fecha de ingreso no puede ser futura.");
      return;
    }

    onGuardar({
      nombre: formulario.nombre.trim(),
      dui: formulario.dui.trim(),
      ...(!modoDemostracion ? { correo: formulario.correo.trim() } : {}),
      cargo: formulario.cargo,
      salarioMensual: Number(formulario.salarioMensual),
      fechaIngreso: formulario.fechaIngreso,
      activo: empleado?.activo ?? true,
      branchId: Number(formulario.branchId),
      ...(!empleado && !modoDemostracion && {
        accessRole: formulario.accessRole,
        temporaryPassword: formulario.temporaryPassword,
      }),
    });
  }

  return (
    <Modal className="rrhh-modal" isOpen={abierto} toggle={guardando ? undefined : onCancelar}>
      <ModalHeader toggle={guardando ? undefined : onCancelar}>
        {empleado ? "Editar empleado" : "Registrar empleado"}
      </ModalHeader>
      <Form onSubmit={manejarSubmit}>
        <ModalBody>
          {(error || errorServidor) && <Alert color="danger">{error || errorServidor}</Alert>}

          <FormGroup>
            <Label for="nombreEmpleado">Nombre completo</Label>
            <Input
              id="nombreEmpleado"
              value={formulario.nombre}
              onChange={(e) => cambiar("nombre", e.target.value)}
              required
            />
          </FormGroup>

          <FormGroup>
            <Label for="duiEmpleado">DUI</Label>
            <Input
              id="duiEmpleado"
              value={formulario.dui}
              onChange={(e) => cambiar("dui", e.target.value)}
              placeholder="00000000-0"
              required
            />
          </FormGroup>

          {!modoDemostracion && <FormGroup>
            <Label for="correoEmpleado">Correo electrónico</Label>
            <Input id="correoEmpleado" type="email" maxLength={100} required value={formulario.correo} onChange={e => cambiar("correo", e.target.value)} />
          </FormGroup>}
          <FormGroup>
            <Label for="cargoEmpleado">Cargo</Label>
            <Input
              id="cargoEmpleado"
              type="select"
              value={formulario.cargo}
              onChange={(e) => cambiar("cargo", e.target.value)}
            >
              {!["barista", "cajero", "gerente"].includes(formulario.cargo) && <option value={formulario.cargo}>{formulario.cargo}</option>}
              <option value="barista">Barista</option>
              <option value="cajero">Cajero</option>
              <option value="gerente">Gerente</option>
            </Input>
          </FormGroup>

          <FormGroup>
            <Label for="salarioEmpleado">Salario mensual ($)</Label>
            <Input
              id="salarioEmpleado"
              type="number"
              min="0.01"
              step="0.01"
              value={formulario.salarioMensual}
              onChange={(e) => cambiar("salarioMensual", e.target.value)}
              required
            />
          </FormGroup>

          <FormGroup>
            <Label for="fechaIngreso">Fecha de ingreso</Label>
            <Input
              id="fechaIngreso"
              type="date"
              max={hoyLocal()}
              value={formulario.fechaIngreso}
              onChange={(e) => cambiar("fechaIngreso", e.target.value)}
              required
            />
          </FormGroup>

          <FormGroup>
            <Label for="sucursalEmpleado">Sucursal</Label>
            <Input
              id="sucursalEmpleado"
              type="select"
              value={formulario.branchId ?? ""}
              onChange={(e) => cambiar("branchId", Number(e.target.value))}
              disabled={guardando || cargando}
              required
            >
              <option value="">Selecciona una sucursal</option>
              {sucursales
                .filter((sucursal) => sucursal.activa)
                .map((sucursal) => (
                  <option key={sucursal.id} value={sucursal.id}>
                    {sucursal.nombre}
                  </option>
                ))}
            </Input>
          </FormGroup>

          {!empleado && !modoDemostracion && (
            <>
              <hr />
              <h5>Acceso al sistema</h5>
              <p>La cuenta se creará con esta sucursal y deberá cambiar la contraseña temporal al iniciar sesión.</p>
              <FormGroup>
                <Label for="rolAccesoEmpleado">Rol de acceso</Label>
                <Input
                  id="rolAccesoEmpleado"
                  type="select"
                  value={formulario.accessRole}
                  onChange={event => cambiar("accessRole", event.target.value)}
                  required
                >
                  <option value="">Selecciona un rol</option>
                  <option value="GERENTE">Gerente</option>
                  <option value="CAJERO">Cajero</option>
                  <option value="BODEGA">Bodega</option>
                  <option value="COMPRAS">Compras</option>
                  <option value="RRHH">RRHH</option>
                  {esAdmin && <option value="ADMIN">Administrador</option>}
                </Input>
              </FormGroup>
              <FormGroup>
                <Label for="contrasenaTemporalEmpleado">Contraseña temporal</Label>
                <Input
                  id="contrasenaTemporalEmpleado"
                  type="password"
                  autoComplete="new-password"
                  maxLength={72}
                  value={formulario.temporaryPassword}
                  onChange={event => cambiar("temporaryPassword", event.target.value)}
                  required
                />
              </FormGroup>
              <FormGroup>
                <Label for="confirmarContrasenaTemporalEmpleado">Confirmar contraseña temporal</Label>
                <Input
                  id="confirmarContrasenaTemporalEmpleado"
                  type="password"
                  autoComplete="new-password"
                  maxLength={72}
                  value={formulario.confirmTemporaryPassword}
                  onChange={event => cambiar("confirmTemporaryPassword", event.target.value)}
                  required
                />
              </FormGroup>
            </>
          )}
        </ModalBody>

        <ModalFooter>
          <Button color="secondary" type="button" onClick={onCancelar} disabled={guardando}>
            Cancelar
          </Button>
          <Button color="primary" type="submit" disabled={guardando}>
            {guardando ? "Guardando..." : "Guardar empleado"}
          </Button>
        </ModalFooter>
      </Form>
    </Modal>
  );
}
