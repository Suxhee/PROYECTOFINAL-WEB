import { Button, Table } from "reactstrap";

const moneda = valor => new Intl.NumberFormat("es-SV", {
  style: "currency", currency: "USD",
}).format(valor);

// Presenta los importes de la API; solo suma las deducciones y los totales.
function importes(e) {
  const salario = Number(e.salarioQuincenal ?? e.salario ?? 0);
  const isss = Number(e.isss ?? 0);
  const afp = Number(e.afp ?? 0);
  const renta = Number(e.renta ?? 0);
  const deducciones = Number(e.totalDeducciones ?? (isss + afp + renta));
  const liquido = Number(e.liquidoPagar ?? e.liquido ?? 0);
  return [salario, isss, afp, renta, deducciones, liquido];
}

export default function TablaPlanilla({ empleados, onBoleta }) {
  const totales = empleados.reduce((sumas, e) => importes(e).map((v, i) => sumas[i] + v), [0,0,0,0,0,0]);
  return (
    <div className="rrhh-table-frame">
      <div className="rrhh-table-bar"><strong>Detalle de remuneraciones</strong><span>{empleados.length} empleados · USD</span></div>
      <Table responsive hover className="rrhh-data-table rrhh-payroll-table">
        <thead>
          <tr>
            <th scope="col" rowSpan={2}>Empleado</th>
            <th scope="col" rowSpan={2} className="rrhh-number">Salario quincenal</th>
            <th scope="colgroup" colSpan={4} className="text-center rrhh-deduction-head">Deducciones</th>
            <th scope="col" rowSpan={2} className="rrhh-number">Líquido a pagar</th>
            <th scope="col" rowSpan={2}>Comprobante</th>
          </tr>
          <tr>{["ISSS", "AFP", "Renta", "Total deducciones"].map(t => <th key={t} scope="col" className="rrhh-number">{t}</th>)}</tr>
        </thead>
        <tbody>
          {empleados.map(e => <tr key={e.id}>
            <td className="rrhh-name">{e.nombre}</td>
            {importes(e).map((v,i) => <td key={i} className={`rrhh-number ${i===5 ? "rrhh-net" : ""}`}>{moneda(v)}</td>)}
            <td><Button size="sm" outline color="secondary" className="rrhh-action" onClick={() => onBoleta(e)}>Ver boleta</Button></td>
          </tr>)}
          {!empleados.length && <tr><td colSpan={8} className="rrhh-empty">No hay empleados en esta planilla.</td></tr>}
        </tbody>
        {!!empleados.length && <tfoot><tr><th scope="row">Totales de planilla</th>{totales.map((v,i) => <td key={i} className={`rrhh-number ${i===5 ? "rrhh-net" : ""}`}>{moneda(v)}</td>)}<td /></tr></tfoot>}
      </Table>
      <div className="rrhh-table-footer">Importes correspondientes al período seleccionado. Moneda: USD.</div>
    </div>
  );
}
