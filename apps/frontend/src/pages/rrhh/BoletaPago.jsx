import { Modal, ModalBody, ModalHeader, ModalFooter, Button } from "reactstrap";

// Comprobante de pago: presenta los datos de un empleado y el período de su planilla.

const moneda = (valor) =>
  new Intl.NumberFormat("es-SV", {
    style: "currency",
    currency: "USD",
  }).format(Number(valor || 0));

export default function BoletaPago({
  empleado,
  periodo,
  fechaGeneracion,
  onCerrar,
  simulada,
  calculoAcademico,
}) {
  if (!empleado) return null;

  // Lee los importes ya calculados por la API para mostrarlos en la boleta.
  const salario = Number(
    empleado.salarioQuincenal ?? empleado.salario ?? 0
  );
  const isss = Number(empleado.isss ?? 0);
  const afp = Number(empleado.afp ?? 0);
  const renta = Number(empleado.renta ?? 0);
  const otras = Number(empleado.totalDeducciones ?? (isss + afp + renta)) - isss - afp - renta;
  const liquido = Number(
    empleado.liquidoPagar ?? empleado.liquido ?? salario - isss - afp - renta
  );

  return (
    <Modal className="rrhh-modal" isOpen={true} toggle={onCerrar} centered size="lg">
    <ModalHeader toggle={onCerrar}>Boleta de nómina</ModalHeader>
    <ModalBody>
    <div className="boleta-printable p-3">
      <style>
        {`
          @media print {
            body * { visibility: hidden; }
            .boleta-printable, .boleta-printable * { visibility: visible; }
            .boleta-printable {
              position: fixed;
              left: 0;
              top: 0;
              width: 100%;
              background: white;
              z-index: 99999;
              border: 0 !important;
              box-shadow: none !important;
            }
          }
          @media print { .modal-dialog, .modal-content, .modal-body { transform: none !important; overflow: visible !important; } }
        `}
      </style>

      <div className="card-body">
        <h5 className="text-uppercase fw-bold">Orígenes SV</h5>
        <p className="text-muted">Detalle de remuneración quincenal · No acredita transferencia bancaria</p>
        {calculoAcademico && <p className="fw-bold">CÁLCULO ACADÉMICO REGISTRADO — NO VÁLIDO PARA PAGOS SIN VALIDACIÓN</p>}
        {simulada && <p className="fw-bold">SIMULACIÓN ACADÉMICA — NO VÁLIDA PARA PAGOS</p>}
        <p className="mb-1">
          <strong>Empleado:</strong> {empleado.nombre}
        </p>
        <p className="mb-1">
          <strong>Período:</strong> {periodo || "No especificado"}
        </p>
        <p className="mb-3">
          <strong>Generada:</strong>{" "}
          {fechaGeneracion
            ? new Date(fechaGeneracion).toLocaleDateString("es-SV", { timeZone: "UTC" })
            : "No especificada"}
        </p>

        <table className="table table-bordered">
          <tbody>
            <tr>
              <th>Salario quincenal</th>
              <td>{moneda(salario)}</td>
            </tr>
            <tr>
              <th>ISSS</th>
              <td>{moneda(isss)}</td>
            </tr>
            <tr>
              <th>AFP</th>
              <td>{moneda(afp)}</td>
            </tr>
            <tr>
              <th>Renta</th>
              <td>{moneda(renta)}</td>
            </tr>
            {Math.abs(otras) >= 0.01 && <tr><th>Otras deducciones</th><td>{moneda(otras)}</td></tr>}
            <tr>
              <th>Líquido a pagar</th>
              <td>
                <strong>{moneda(liquido)}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    </ModalBody>
    <ModalFooter><Button outline onClick={onCerrar}>Cerrar</Button><Button color="primary" onClick={() => window.print()}>Imprimir / guardar PDF</Button></ModalFooter>
    </Modal>
  );
}
