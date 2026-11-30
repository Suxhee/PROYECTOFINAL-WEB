const test=require('node:test');
const assert=require('node:assert/strict');
// Mock del límite de acceso SQL; verifica contratos, no el motor ni procedimientos.
const calls=[];let rows=[];
const mock={query:async(sql,bind)=>{calls.push({sql,bind});return rows;},one:async(sql,bind)=>{calls.push({sql,bind});return rows[0]||null;},id:Number,amount:Number,text:v=>v,ok:(res,data,status=200)=>{res.data=data;res.status=status;return res;},fail:(statusCode,message)=>{throw Object.assign(Error(message),{statusCode});},pending:()=>()=>{},actor:r=>({uid:r.user.id,branch:r.user.branchId,emp:r.user.employeeId})};
require.cache[require.resolve('../src/services/sql')]={exports:mock};
const inv=require('../src/controllers/inventory.controller');
const caja=require('../src/controllers/cashRegister.controller');
const req={user:{id:5,branchId:2,employeeId:8}};
test('inventario se limita a la sucursal autenticada',async()=>{rows=[{id:4,name:'Cafe',quantity:3}];const res={};await inv.listarInsumos(req,res);assert.equal(calls.at(-1).bind.branch,2);assert.equal(res.data[0].id,4);});
test('caja cerrada conserva forma de respuesta',async()=>{rows=[];const res={};await caja.estadoCaja(req,res);assert.deepEqual(res.data,{abierta:false,caja:null,ultimoCierre:null});assert.deepEqual(calls.at(-1).bind,{branch:2,emp:8,admin:0});});
test('apertura no permite suplantar al empleado',async()=>{await assert.rejects(caja.abrirCaja({...req,body:{cajeroId:9,montoInicial:20}},{}),e=>e.statusCode===403);});
test('ajuste físico usa el procedimiento y los identificadores de la sesión',async()=>{rows=[{stock_actual:4,diferencia:1}];const res={};await inv.ajustarStock({...req,params:{id:'3'},body:{cantidadReal:4,nota:'Conteo'}},res);assert.match(calls.at(-1).sql,/sp_ajustar_stock/);assert.equal(calls.at(-1).bind.uid,5);assert.equal(calls.at(-1).bind.branch,2);});
test('caja: suma fondo, ventas y movimientos en el efectivo esperado',async()=>{
 rows=[{id:7,montoInicial:50,efectivo:25,tarjeta:10,digital:3,neto:-5,fechaCierre:null}];const res={};await caja.cajaActual(req,res);assert.equal(res.data.efectivoEsperado,70);assert.equal(res.data.tarjetaEsperada,10);assert.equal(res.data.digitalEsperado,3);
});
test('historial y cajas activas respetan rol y sucursal',async()=>{rows=[];await caja.listarCierres({...req,user:{...req.user,role:'admin'}},{});assert.equal(calls.at(-1).bind.admin,1);assert.match(calls.at(-1).sql,/fecha_cierre IS NOT NULL/);await caja.listarActivas({...req,user:{...req.user,role:'cajero'}},{});assert.equal(calls.at(-1).bind.admin,0);assert.match(calls.at(-1).sql,/fecha_cierre IS NULL/);});
test('movimientos: rechazo de turno ajeno y uso de procedimiento SQL',async()=>{rows=[{id:7}];await assert.rejects(caja.registrarMovimiento({...req,body:{turnoId:8,tipo:'retiro',monto:5,concepto:'Prueba'}},{}),e=>e.statusCode===409);rows=[{id:7,id_movimiento:11}];await caja.registrarMovimiento({...req,body:{turnoId:7,tipo:'ingreso',monto:5,concepto:'Prueba'}},{});assert.ok(calls.some(c=>c.sql.includes('sp_api_movimiento')&&c.bind.uid===5&&c.bind.turno===7));});
const rrhh=require('../src/controllers/payroll.controller');
test('RRHH: crea empleado por procedimiento y devuelve el registro de la sucursal',async()=>{
 rows=[{id_empleado:12,id:12,nombre:'Prueba'}];const res={};await rrhh.crearEmpleado({...req,body:{nombre:'Prueba',dui:'12345678-9',correo:'prueba@example.test',cargo:'cajero',salarioMensual:600,fechaIngreso:'2025-01-01'}},res);assert.equal(res.status,201);assert.ok(calls.some(c=>c.sql.includes('sp_api_guardar_empleado')&&c.bind.uid===5&&c.bind.correo==='prueba@example.test'));assert.equal(calls.at(-1).bind.branch,2);
});
test('RRHH: la quincena seleccionada se traduce al rango de fechas, sin salario mensual en frontend',async()=>{
 rows=[{id_planilla:9,id:9,regla_version:'QUINCENA-ACADEMICA:1,2,3',salarioQuincenal:300}];const res={};await rrhh.generarPlanilla({...req,body:{anio:2024,mes:2,quincena:2}},res);assert.equal(res.status,201);assert.ok(calls.some(c=>c.sql.includes('sp_api_generar_periodo')&&c.bind.start==='2024-02-16'&&c.bind.end==='2024-02-29'));assert.equal(res.data.calculoAcademico,true);
});
test('RRHH: rechaza una quincena futura antes de llamar a SQL', async () => {
  const queries = calls.length;
  await assert.rejects(rrhh.generarPlanilla({ ...req, body: { anio: 2100, mes: 12, quincena: 2 } }, {}), {
    statusCode: 422,
    message: /todavía no ha comenzado/,
  });
  assert.equal(calls.length, queries);
});
