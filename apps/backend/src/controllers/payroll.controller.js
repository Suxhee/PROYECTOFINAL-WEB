const {query,one,id,ok,fail,pending,text,amount}=require('../services/sql');
const employees=`SELECT e.id_empleado AS id,e.nombre,e.dui,e.correo,e.telefono,e.salario_mensual AS salarioMensual,e.fecha_ingreso AS fechaIngreso,e.activo,LOWER(c.nombre_cargo) AS cargo FROM rrhh.empleado e JOIN rrhh.cargo_empleado c ON c.id_cargo=e.id_cargo WHERE EXISTS(SELECT 1 FROM rrhh.asignacion_sucursal a WHERE a.id_empleado=e.id_empleado AND a.id_sucursal=$branch AND a.activa=1 AND a.fecha_asignacion<=CAST(SYSDATETIME() AS DATE) AND (a.fecha_fin IS NULL OR a.fecha_fin>=CAST(SYSDATETIME() AS DATE)))`;
const params=req=>({branch:req.user.branchId});
const listarEmpleados=async(req,res)=>ok(res,await query(employees+' ORDER BY e.nombre',params(req)));
const obtenerEmpleado=async(req,res)=>{const row=await one(employees+' AND e.id_empleado=$id',{...params(req),id:id(req.params.id)});if(!row)fail(404,'Empleado no encontrado.');return ok(res,row);};
const payroll=`SELECT p.id_planilla AS id,CONCAT(CONVERT(varchar(10),t.fecha_inicio,23),' al ',CONVERT(varchar(10),t.fecha_fin,23)) AS periodo,p.fecha_generacion AS fechaGeneracion,p.total_neto AS totalLiquido,p.total_bruto AS totalBruto,p.total_deducciones AS totalDeducciones,p.estado FROM nomina.planilla p JOIN nomina.periodo_pago t ON t.id_periodo=p.id_periodo WHERE p.sucursal_id=$branch AND ((DAY(t.fecha_inicio)=1 AND t.fecha_fin=DATEADD(day,14,t.fecha_inicio)) OR (DAY(t.fecha_inicio)=16 AND t.fecha_fin=EOMONTH(t.fecha_inicio))) AND EXISTS(SELECT 1 FROM nomina.detalle_planilla d WHERE d.id_planilla=p.id_planilla AND d.regla_version LIKE 'QUINCENA-ACADEMICA:%')`;
const listarPlanillas=async(req,res)=>ok(res,await query(payroll+' ORDER BY t.fecha_inicio DESC',params(req)));
async function detail(req){const pid=id(req.params.id);const row=await one(payroll+' AND p.id_planilla=$pid',{...params(req),pid});if(!row)fail(404,'Planilla no encontrada.');const empleados=await query('SELECT d.id_empleado AS id,COALESCE(d.nombre_snapshot,e.nombre) AS nombre,LOWER(c.nombre_cargo) AS cargo,d.regla_version,d.salario_bruto AS salarioQuincenal,d.isss,d.afp,d.renta,d.total_deducciones AS totalDeducciones,d.salario_neto AS liquidoPagar FROM nomina.detalle_planilla d JOIN rrhh.empleado e ON e.id_empleado=d.id_empleado JOIN rrhh.cargo_empleado c ON c.id_cargo=e.id_cargo WHERE d.id_planilla=$pid ORDER BY d.id_detalle_planilla',{pid});return {...row,empleados,calculoAcademico:empleados.some(e=>String(e.regla_version).startsWith('QUINCENA-ACADEMICA:'))};}
const obtenerPlanilla=async(req,res)=>ok(res,await detail(req));
const obtenerBoleta=async(req,res)=>{const p=await detail(req);const e=p.empleados.find(e=>e.id===id(req.params.employeeId));if(!e)fail(404,'Boleta no encontrada.');return ok(res,e);};
async function generarPlanilla(req,res){
  const year=Number(req.body.anio),month=Number(req.body.mes),half=Number(req.body.quincena);
  if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(month)||month<1||month>12||![1,2].includes(half))fail(400,'Quincena inválida.');
  const prefix=year+'-'+String(month).padStart(2,'0'),start=prefix+(half===1?'-01':'-16'),end=prefix+'-'+(half===1?15:new Date(Date.UTC(year,month,0)).getUTCDate());
  const localToday = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (start > localToday) fail(422, 'La quincena seleccionada todavía no ha comenzado.');
  let row;
  try {row=await one('EXEC nomina.sp_api_generar_periodo @uid=$uid,@inicio=$start,@fin=$end',{uid:req.user.id,start,end});}
  catch(e){const n=e.original?.number??e.parent?.number;const messages={58014:'Ya existe una planilla para esta sucursal y período.',58015:'No hay empleados activos con salario.',58016:'Configura deducciones quincenales vigentes de ISSS, AFP y renta.',58017:'Hay configuraciones de deducción duplicadas.',58018:'Quincena inválida o futura.',58019:'Hay empleados con quincena parcial; requiere cálculo específico.'};if(messages[n])fail(422,messages[n]);throw e;}
  if(!row?.id_planilla)fail(500,'No se obtuvo la planilla registrada.');
  return ok(res,await detail({...req,params:{id:row.id_planilla}}),201);
}
async function eliminarPlanilla(req,res){const p=await detail(req);await query('EXEC nomina.sp_anular_planilla @id_usuario=$uid,@id_planilla=$pid',{uid:req.user.id,pid:p.id});return ok(res,{id:p.id,estado:'ANULADA'});}
async function guardar(req,res,employee=null,baja=false){
  const original=employee===null?null:await one(employees+' AND e.id_empleado=$id',{...params(req),id:employee});
  if(employee!==null&&!original)fail(404,'Empleado no encontrado.');
  const data={...original,...req.body};
  const bind={uid:req.user.id,employee,nombre:null,dui:null,correo:null,cargo:null,salario:null,ingreso:null,activo:0};
  if(!baja && !(employee!==null&&Object.keys(req.body).length===1&&req.body.activo===false)){
    bind.nombre=text(data.nombre,'Nombre',150);bind.dui=text(data.dui,'DUI',20);bind.correo=text(data.correo,'Correo',100).toLowerCase();bind.cargo=text(data.cargo,'Cargo',20);bind.salario=amount(data.salarioMensual,'Salario');bind.ingreso=data.fechaIngreso instanceof Date?data.fechaIngreso.toISOString().slice(0,10):String(data.fechaIngreso||'').slice(0,10);
    if(!/^\d{8}-\d$/.test(bind.dui)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(bind.correo)||bind.salario<=0||bind.salario>9999999999.99||!/^\d{4}-\d{2}-\d{2}$/.test(bind.ingreso)||!Number.isFinite(Date.parse(bind.ingreso))||new Date(bind.ingreso).toISOString().slice(0,10)!==bind.ingreso)fail(400,'Revisa DUI, correo, salario y fecha de ingreso.');
    if(data.activo!=null&&typeof data.activo!=='boolean')fail(400,'Estado inválido.');
    bind.activo=data.activo===false?0:1;
  }
  const row=await one('EXEC rrhh.sp_api_guardar_empleado @uid=$uid,@employee=$employee,@nombre=$nombre,@dui=$dui,@correo=$correo,@cargo=$cargo,@salario=$salario,@ingreso=$ingreso,@activo=$activo',bind);
  return ok(res,await one(employees+' AND e.id_empleado=$id',{...params(req),id:row.id_empleado}),employee===null?201:200);
}
const crearEmpleado=(req,res)=>guardar(req,res);
const actualizarEmpleado=(req,res)=>guardar(req,res,id(req.params.id));
const desactivarEmpleado=(req,res)=>guardar(req,res,id(req.params.id),true);
module.exports={listarEmpleados,obtenerEmpleado,listarPlanillas,obtenerPlanilla,obtenerBoleta,crearEmpleado,actualizarEmpleado,desactivarEmpleado,generarPlanilla,pagarPlanilla:pending('Pagar planilla'),eliminarPlanilla};
