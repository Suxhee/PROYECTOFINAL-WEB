const {query,one,id,ok,fail,pending}=require('../services/sql');
const employees=`SELECT e.id_empleado AS id,e.nombre,e.dui,e.correo,e.telefono,e.salario_mensual AS salarioMensual,e.fecha_ingreso AS fechaIngreso,e.activo,c.nombre_cargo AS cargo FROM rrhh.empleado e JOIN rrhh.cargo_empleado c ON c.id_cargo=e.id_cargo WHERE EXISTS(SELECT 1 FROM rrhh.asignacion_sucursal a WHERE a.id_empleado=e.id_empleado AND a.id_sucursal=$branch AND a.activa=1)`;
const params=req=>({branch:req.user.branchId});
const listarEmpleados=async(req,res)=>ok(res,await query(employees+' ORDER BY e.nombre',params(req)));
const obtenerEmpleado=async(req,res)=>{const row=await one(employees+' AND e.id_empleado=$id',{...params(req),id:id(req.params.id)});if(!row)fail(404,'Empleado no encontrado.');return ok(res,row);};
const payroll=`SELECT p.id_planilla AS id,CONCAT(CONVERT(varchar(10),t.fecha_inicio,23),' al ',CONVERT(varchar(10),t.fecha_fin,23)) AS periodo,p.fecha_generacion AS fechaGeneracion,p.total_neto AS totalLiquido,p.total_bruto AS totalBruto,p.total_deducciones AS totalDeducciones,p.estado FROM nomina.planilla p JOIN nomina.periodo_pago t ON t.id_periodo=p.id_periodo WHERE p.sucursal_id=$branch`;
const listarPlanillas=async(req,res)=>ok(res,await query(payroll+' ORDER BY t.fecha_inicio DESC',params(req)));
async function detail(req){const pid=id(req.params.id);const row=await one(payroll+' AND p.id_planilla=$pid',{...params(req),pid});if(!row)fail(404,'Planilla no encontrada.');const empleados=await query('SELECT d.id_empleado AS id,d.nombre_snapshot AS nombre,d.salario_bruto AS salarioQuincenal,d.isss,d.afp,d.renta,d.salario_neto AS liquidoPagar FROM nomina.detalle_planilla d WHERE d.id_planilla=$pid ORDER BY d.id_detalle_planilla',{pid});return {...row,empleados};}
const obtenerPlanilla=async(req,res)=>ok(res,await detail(req));
const obtenerBoleta=async(req,res)=>{const p=await detail(req);const e=p.empleados.find(e=>e.id===id(req.params.employeeId));if(!e)fail(404,'Boleta no encontrada.');return ok(res,e);};
async function generarPlanilla(req,res){
  const year=Number(req.body.anio),month=Number(req.body.mes),half=Number(req.body.quincena);
  if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(month)||month<1||month>12||![1,2].includes(half))fail(400,'Quincena inválida.');
  const prefix=year+'-'+String(month).padStart(2,'0'),start=prefix+(half===1?'-01':'-16'),end=prefix+'-'+(half===1?15:new Date(Date.UTC(year,month,0)).getUTCDate());
  const period=await one("SELECT id_periodo FROM nomina.periodo_pago WHERE fecha_inicio=$start AND fecha_fin=$end AND estado='PENDIENTE'",{start,end});
  if(!period)fail(409,'El período de pago debe estar configurado en SQL Server y pendiente.');
  const row=await one('EXEC nomina.sp_generar_planilla @id_usuario=$uid,@id_periodo=$period,@sucursal_id=$branch',{uid:req.user.id,period:period.id_periodo,branch:req.user.branchId});
  return ok(res,await detail({...req,params:{id:row.id_planilla}}),201);
}
async function eliminarPlanilla(req,res){const p=await detail(req);await query('EXEC nomina.sp_anular_planilla @id_usuario=$uid,@id_planilla=$pid',{uid:req.user.id,pid:p.id});return ok(res,{id:p.id,estado:'ANULADA'});}
module.exports={listarEmpleados,obtenerEmpleado,listarPlanillas,obtenerPlanilla,obtenerBoleta,crearEmpleado:pending('Crear empleado'),actualizarEmpleado:pending('Editar empleado'),desactivarEmpleado:pending('Desactivar empleado'),generarPlanilla,pagarPlanilla:pending('Pagar planilla'),eliminarPlanilla};
