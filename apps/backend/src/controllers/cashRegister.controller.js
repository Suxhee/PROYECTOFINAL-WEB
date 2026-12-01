const {query,one,id,amount,fail,ok,paged,text,actor}=require('../services/sql');
const {parsePagination}=require('../utils/pagination');
const base=`SELECT t.id_turno AS id,t.id_empleado AS cajeroId,e.nombre AS cajeroNombre,t.id_caja AS cajaId,t.fecha_inicio AS fechaApertura,t.fecha_cierre AS fechaCierre,t.monto_inicial AS montoInicial,t.monto_esperado AS montoEsperado,t.monto_cierre AS montoCierre,t.cierre_json AS cierreJson,COALESCE(p.efectivo,0) AS efectivo,COALESCE(p.tarjeta,0) AS tarjeta,COALESCE(p.digital,0) AS digital,COALESCE(m.neto,0) AS neto FROM caja.turno_caja t JOIN caja.caja c ON c.id_caja=t.id_caja JOIN rrhh.empleado e ON e.id_empleado=t.id_empleado OUTER APPLY (SELECT SUM(CASE WHEN metodo_pago='EFECTIVO' THEN monto_total ELSE 0 END) AS efectivo,SUM(CASE WHEN metodo_pago='TARJETA' THEN monto_total ELSE 0 END) AS tarjeta,SUM(CASE WHEN metodo_pago='DIGITAL' THEN monto_total ELSE 0 END) AS digital FROM caja.pago_caja WHERE id_turno=t.id_turno) p OUTER APPLY (SELECT SUM(CASE WHEN tipo='ingreso' THEN monto ELSE -monto END) AS neto FROM caja.movimiento_efectivo WHERE id_turno=t.id_turno) m WHERE c.id_sucursal=$branch AND (t.id_empleado=$emp OR $admin=1)`;
const params=req=>({branch:req.user.branchId,emp:req.user.employeeId,admin: ['admin','gerente'].includes(req.user.role)?1:0});
const round=n=>Math.round(n*100)/100;
function normalize(row){
  if(!row)return null;
  const {cierreJson,efectivo,tarjeta,digital,neto,montoEsperado,montoCierre,...out}=row;
  const result={...out,estado:row.fechaCierre?'cerrada':'abierta',efectivoEsperado:row.fechaCierre?Number(montoEsperado):round(Number(row.montoInicial)+Number(efectivo)+Number(neto)),tarjetaEsperada:Number(tarjeta),digitalEsperado:Number(digital)};
  if(row.fechaCierre){let cierre={};try{cierre=JSON.parse(cierreJson||'{}')||{};}catch{};
    Object.assign(result,{efectivoContado:Number(montoCierre),tarjetaContada:cierre.tarjetaContada??null,digitalContado:cierre.digitalContado??null,observacion:cierre.observacion??'',diferenciaEfectivo:round(Number(montoCierre)-result.efectivoEsperado)});
    if(result.tarjetaContada!=null) result.diferenciaTarjeta=round(result.tarjetaContada-result.tarjetaEsperada);
    if(result.digitalContado!=null) result.diferenciaDigital=round(result.digitalContado-result.digitalEsperado);
    result.diferenciaTotal=result.diferenciaTarjeta==null||result.diferenciaDigital==null?null:round(result.diferenciaEfectivo+result.diferenciaTarjeta+result.diferenciaDigital);
  }return result;
}
const current=async req=>normalize(await one(base+' AND t.fecha_cierre IS NULL ORDER BY t.id_turno DESC',{...params(req),admin:0}));
const last=async req=>normalize(await one(base+' AND t.fecha_cierre IS NOT NULL ORDER BY t.fecha_cierre DESC,t.id_turno DESC',{...params(req),admin:0}));
const state=async req=>{const caja=await current(req);return {abierta:!!caja,caja,ultimoCierre:await last(req)};};
const estadoCaja=async(req,res)=>ok(res,await state(req));
const cajaActual=async(req,res)=>{const caja=await current(req);if(!caja)fail(409,'No hay turno abierto.');return ok(res,caja);};
async function abrirCaja(req,res){
  const body=req.body??{};
  const {uid,branch,emp}=actor(req);
  if(body.cajeroId!=null && id(body.cajeroId)!==emp)fail(403,'Solo puedes abrir un turno con tu propio usuario.');
  let cajaId=body.cajaId;
  if(cajaId==null){const available=await query('SELECT c.id_caja FROM caja.caja c WHERE c.id_sucursal=$branch AND c.abierta=1 AND NOT EXISTS(SELECT 1 FROM caja.turno_caja t WHERE t.id_caja=c.id_caja AND t.fecha_cierre IS NULL) ORDER BY c.numero_caja',{branch});if(available.length!==1)fail(409,'Se requiere seleccionar una caja física disponible (cajaId).');cajaId=available[0].id_caja;}
  const cid=id(cajaId), initial=amount(body.montoInicial,'Fondo inicial');
  if(!await one('SELECT id_caja FROM caja.caja WHERE id_caja=$cid AND id_sucursal=$branch',{cid,branch}))fail(404,'Caja no encontrada en tu sucursal.');
  await query('EXEC caja.sp_abrir_turno @id_usuario=$uid,@id_caja=$cid,@monto_inicial=$initial',{uid,cid,initial});
  return ok(res,await state(req),201);
}
async function cerrarCaja(req,res){
  const body=req.body??{};
  const turno=id(body.turnoId), caja=await current(req);
  if(!caja||caja.id!==turno)fail(409,'El turno ya no está abierto o no te pertenece.');
  const efectivo=amount(body.efectivoContado), tarjeta=amount(body.tarjetaContada), digital=amount(body.digitalContado);
  const observacion=String(body.observacion??'').trim();if(observacion.length>500)fail(400,'Observación demasiado larga.');
  if((efectivo!==caja.efectivoEsperado||tarjeta!==caja.tarjetaEsperada||digital!==caja.digitalEsperado)&&!observacion)fail(400,'Explica las diferencias del cierre.');
  await query('EXEC caja.sp_cerrar_turno @id_usuario=$uid,@id_turno=$turno,@monto_cierre=$efectivo,@cierre_json=$json',{uid:req.user.id,turno,efectivo,json:JSON.stringify({tarjetaContada:tarjeta,digitalContado:digital,observacion})});
  return ok(res,normalize(await one(base+' AND t.id_turno=$turno',{...params(req),turno})));
}
async function listTurnos(req,res,condition=''){
  const pagination=parsePagination(req.query);
  const scope=params(req);
  const count=await one(
    `SELECT COUNT(*) AS total
     FROM caja.turno_caja t
     JOIN caja.caja c ON c.id_caja=t.id_caja
     WHERE c.id_sucursal=$branch AND (t.id_empleado=$emp OR $admin=1)${condition}`,
    scope,
  );
  const rows=await query(
    `${base}${condition} ORDER BY t.id_turno DESC
     OFFSET $offset ROWS FETCH NEXT $limit ROWS ONLY`,
    {...scope,offset:pagination.offset,limit:pagination.limit},
  );
  return paged(res,rows.map(normalize),pagination,Number(count?.total??0));
}
const listarCajas=(req,res)=>listTurnos(req,res);
const obtenerCaja=async(req,res)=>{const row=await one(base+' AND t.id_turno=$turno',{...params(req),turno:id(req.params.id)});if(!row)fail(404,'Turno no encontrado.');return ok(res,normalize(row));};
const listarDisponibles=async(req,res)=>ok(res,await query('SELECT c.id_caja AS id,c.numero_caja AS numero FROM caja.caja c WHERE c.id_sucursal=$branch AND c.abierta=1 AND NOT EXISTS(SELECT 1 FROM caja.turno_caja t WHERE t.id_caja=c.id_caja AND t.fecha_cierre IS NULL) ORDER BY c.numero_caja',{branch:req.user.branchId}));
const listarActivas=(req,res)=>listTurnos(req,res,' AND t.fecha_cierre IS NULL');
const listarCierres=(req,res)=>listTurnos(req,res,' AND t.fecha_cierre IS NOT NULL');
const movementSql=`SELECT m.id_movimiento AS id,m.id_turno AS turnoId,m.id_empleado AS cajeroId,e.nombre AS cajeroNombre,m.fecha,m.tipo,m.monto,m.concepto FROM caja.movimiento_efectivo m JOIN caja.turno_caja t ON t.id_turno=m.id_turno JOIN caja.caja c ON c.id_caja=t.id_caja JOIN rrhh.empleado e ON e.id_empleado=m.id_empleado WHERE c.id_sucursal=$branch AND (t.id_empleado=$emp OR $admin=1)`;
async function listarMovimientos(req,res){
  const pagination=parsePagination(req.query);
  const scope=params(req);
  const count=await one(
    `SELECT COUNT(*) AS total
     FROM caja.movimiento_efectivo m
     JOIN caja.turno_caja t ON t.id_turno=m.id_turno
     JOIN caja.caja c ON c.id_caja=t.id_caja
     WHERE c.id_sucursal=$branch AND (t.id_empleado=$emp OR $admin=1)`,
    scope,
  );
  const rows=await query(
    `${movementSql} ORDER BY m.id_movimiento DESC
     OFFSET $offset ROWS FETCH NEXT $limit ROWS ONLY`,
    {...scope,offset:pagination.offset,limit:pagination.limit},
  );
  return paged(res,rows,pagination,Number(count?.total??0));
}
async function listarActividad(req, res) {
  const pagination=parsePagination(req.query);
  const scope = {...params(req), turno: id(req.params.id)};
  const turno=await one(
    `SELECT t.id_turno
     FROM caja.turno_caja t
     JOIN caja.caja c ON c.id_caja=t.id_caja
     WHERE t.id_turno=$turno AND c.id_sucursal=$branch
       AND (t.id_empleado=$emp OR $admin=1)`,
    scope,
  );
  if(!turno)fail(404,'Turno no encontrado.');
  const actividadSql=`
    SELECT actividad.*
    FROM caja.turno_caja t
    JOIN caja.caja c ON c.id_caja=t.id_caja
    CROSS APPLY (
      SELECT p.id_pago AS id, 'cobro' AS tipo, f.correlativo AS referencia,
        p.fecha_pago AS fecha, p.metodo_pago AS metodo, p.monto_total AS importe,
        p.monto_recibido AS recibido, p.cambio, NULL AS concepto
      FROM caja.pago_caja p
      JOIN ventas.factura_pedido f ON f.id_factura_pedido=p.id_factura_pedido
      WHERE p.id_turno=t.id_turno
      UNION ALL
      SELECT m.id_movimiento, m.tipo, CONCAT('MOV-', FORMAT(m.id_movimiento,'00000')),
        m.fecha, 'EFECTIVO', CASE WHEN m.tipo='retiro' THEN -m.monto ELSE m.monto END,
        NULL, NULL, m.concepto
      FROM caja.movimiento_efectivo m
      WHERE m.id_turno=t.id_turno
    ) actividad
    WHERE t.id_turno=$turno AND c.id_sucursal=$branch AND (t.id_empleado=$emp OR $admin=1)
  `;
  const count=await one(
    `SELECT COUNT(*) AS total FROM (${actividadSql}) AS registros`,
    scope,
  );
  const rows=await query(
    `${actividadSql}
     ORDER BY actividad.fecha DESC, actividad.tipo, actividad.id DESC
     OFFSET $offset ROWS FETCH NEXT $limit ROWS ONLY`,
    {...scope,offset:pagination.offset,limit:pagination.limit},
  );
  return paged(res,rows,pagination,Number(count?.total??0));
}
async function registrarMovimiento(req,res){
  const body=req.body??{};
  const turno=id(body.turnoId), tipo=body.tipo, monto=amount(body.monto), concepto=text(body.concepto,'Concepto',500);
  if(!['ingreso','retiro'].includes(tipo)||monto<=0)fail(400,'Tipo o importe inválido.');
  const actual=await current(req);if(!actual||actual.id!==turno)fail(409,'No hay turno propio vigente.');
  let row;try{row=await one('EXEC caja.sp_api_movimiento @uid=$uid,@turno=$turno,@tipo=$tipo,@monto=$monto,@concepto=$concepto',{uid:req.user.id,turno,tipo,monto,concepto});}catch(e){if((e.original?.number??e.parent?.number)===52062)fail(422,'El retiro excede el efectivo disponible.');throw e;}
  return ok(res,await one(movementSql+' AND m.id_movimiento=$mid',{...params(req),mid:row.id_movimiento}),201);
}
module.exports={listarActivas,listarCierres,listarMovimientos,listarActividad,registrarMovimiento,estadoCaja,cajaActual,abrirCaja,cerrarCaja,listarCajas,obtenerCaja,listarDisponibles};
