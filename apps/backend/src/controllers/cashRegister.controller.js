const {query,one,id,amount,fail,ok,pending,actor}=require('../services/sql');
const base=`SELECT t.id_turno AS id,t.id_empleado AS cajeroId,e.nombre AS cajeroNombre,t.id_caja AS cajaId,t.fecha_inicio AS fechaApertura,t.fecha_cierre AS fechaCierre,t.monto_inicial AS montoInicial,t.monto_esperado AS montoEsperado,t.monto_cierre AS montoCierre,t.cierre_json AS cierreJson,COALESCE(p.efectivo,0) AS efectivo,COALESCE(p.tarjeta,0) AS tarjeta,COALESCE(p.digital,0) AS digital FROM caja.turno_caja t JOIN caja.caja c ON c.id_caja=t.id_caja JOIN rrhh.empleado e ON e.id_empleado=t.id_empleado OUTER APPLY (SELECT SUM(CASE WHEN metodo_pago='EFECTIVO' THEN monto_total ELSE 0 END) AS efectivo,SUM(CASE WHEN metodo_pago='TARJETA' THEN monto_total ELSE 0 END) AS tarjeta,SUM(CASE WHEN metodo_pago='DIGITAL' THEN monto_total ELSE 0 END) AS digital FROM caja.pago_caja WHERE id_turno=t.id_turno) p WHERE c.id_sucursal=$branch AND t.id_empleado=$emp`;
const params=req=>({branch:req.user.branchId,emp:req.user.employeeId});
const round=n=>Math.round(n*100)/100;
function normalize(row){
  if(!row)return null;
  const {cierreJson,efectivo,tarjeta,digital,montoEsperado,montoCierre,...out}=row;
  const result={...out,estado:row.fechaCierre?'cerrada':'abierta',efectivoEsperado:row.fechaCierre?Number(montoEsperado):round(Number(row.montoInicial)+Number(efectivo)),tarjetaEsperada:Number(tarjeta),digitalEsperado:Number(digital)};
  if(row.fechaCierre){let cierre={};try{cierre=JSON.parse(cierreJson||'{}')||{};}catch{};
    Object.assign(result,{efectivoContado:Number(montoCierre),tarjetaContada:cierre.tarjetaContada??null,digitalContado:cierre.digitalContado??null,observacion:cierre.observacion??'',diferenciaEfectivo:round(Number(montoCierre)-result.efectivoEsperado)});
    if(result.tarjetaContada!=null) result.diferenciaTarjeta=round(result.tarjetaContada-result.tarjetaEsperada);
    if(result.digitalContado!=null) result.diferenciaDigital=round(result.digitalContado-result.digitalEsperado);
    result.diferenciaTotal=result.diferenciaTarjeta==null||result.diferenciaDigital==null?null:round(result.diferenciaEfectivo+result.diferenciaTarjeta+result.diferenciaDigital);
  }return result;
}
const current=async req=>normalize(await one(base+' AND t.fecha_cierre IS NULL ORDER BY t.id_turno DESC',params(req)));
const last=async req=>normalize(await one(base+' AND t.fecha_cierre IS NOT NULL ORDER BY t.fecha_cierre DESC,t.id_turno DESC',params(req)));
const state=async req=>{const caja=await current(req);return {abierta:!!caja,caja,ultimoCierre:await last(req)};};
const estadoCaja=async(req,res)=>ok(res,await state(req));
const cajaActual=async(req,res)=>{const caja=await current(req);if(!caja)fail(409,'No hay turno abierto.');return ok(res,caja);};
async function abrirCaja(req,res){
  const {uid,branch,emp}=actor(req);
  if(req.body.cajeroId!=null && id(req.body.cajeroId)!==emp)fail(403,'Solo puedes abrir un turno con tu propio usuario.');
  let cajaId=req.body.cajaId;
  if(cajaId==null){const available=await query('SELECT c.id_caja FROM caja.caja c WHERE c.id_sucursal=$branch AND c.abierta=1 AND NOT EXISTS(SELECT 1 FROM caja.turno_caja t WHERE t.id_caja=c.id_caja AND t.fecha_cierre IS NULL) ORDER BY c.numero_caja',{branch});if(available.length!==1)fail(409,'Se requiere seleccionar una caja física disponible (cajaId).');cajaId=available[0].id_caja;}
  const cid=id(cajaId), initial=amount(req.body.montoInicial,'Fondo inicial');
  if(!await one('SELECT id_caja FROM caja.caja WHERE id_caja=$cid AND id_sucursal=$branch',{cid,branch}))fail(404,'Caja no encontrada en tu sucursal.');
  await query('EXEC caja.sp_abrir_turno @id_usuario=$uid,@id_caja=$cid,@monto_inicial=$initial',{uid,cid,initial});
  return ok(res,await state(req),201);
}
async function cerrarCaja(req,res){
  const turno=id(req.body.turnoId), caja=await current(req);
  if(!caja||caja.id!==turno)fail(409,'El turno ya no está abierto o no te pertenece.');
  const efectivo=amount(req.body.efectivoContado), tarjeta=amount(req.body.tarjetaContada), digital=amount(req.body.digitalContado);
  const observacion=String(req.body.observacion??'').trim();if(observacion.length>500)fail(400,'Observación demasiado larga.');
  if((efectivo!==caja.efectivoEsperado||tarjeta!==caja.tarjetaEsperada||digital!==caja.digitalEsperado)&&!observacion)fail(400,'Explica las diferencias del cierre.');
  await query('EXEC caja.sp_cerrar_turno @id_usuario=$uid,@id_turno=$turno,@monto_cierre=$efectivo,@cierre_json=$json',{uid:req.user.id,turno,efectivo,json:JSON.stringify({tarjetaContada:tarjeta,digitalContado:digital,observacion})});
  return ok(res,normalize(await one(base+' AND t.id_turno=$turno',{...params(req),turno})));
}
const listarCajas=async(req,res)=>ok(res,(await query(base+' ORDER BY t.id_turno DESC OFFSET 0 ROWS FETCH NEXT 200 ROWS ONLY',params(req))).map(normalize));
const obtenerCaja=async(req,res)=>{const row=await one(base+' AND t.id_turno=$turno',{...params(req),turno:id(req.params.id)});if(!row)fail(404,'Turno no encontrado.');return ok(res,normalize(row));};
const listarDisponibles=async(req,res)=>ok(res,await query('SELECT c.id_caja AS id,c.numero_caja AS numero FROM caja.caja c WHERE c.id_sucursal=$branch AND c.abierta=1 AND NOT EXISTS(SELECT 1 FROM caja.turno_caja t WHERE t.id_caja=c.id_caja AND t.fecha_cierre IS NULL) ORDER BY c.numero_caja',{branch:req.user.branchId}));
module.exports={estadoCaja,cajaActual,abrirCaja,cerrarCaja,listarCajas,obtenerCaja,listarDisponibles};
