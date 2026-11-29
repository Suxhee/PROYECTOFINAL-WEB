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
test('caja cerrada conserva forma de respuesta',async()=>{rows=[];const res={};await caja.estadoCaja(req,res);assert.deepEqual(res.data,{abierta:false,caja:null,ultimoCierre:null});assert.deepEqual(calls.at(-1).bind,{branch:2,emp:8});});
test('apertura no permite suplantar al empleado',async()=>{await assert.rejects(caja.abrirCaja({...req,body:{cajeroId:9,montoInicial:20}},{}),e=>e.statusCode===403);});
test('ajuste físico usa el procedimiento y los identificadores de la sesión',async()=>{rows=[{stock_actual:4,diferencia:1}];const res={};await inv.ajustarStock({...req,params:{id:'3'},body:{cantidadReal:4,nota:'Conteo'}},res);assert.match(calls.at(-1).sql,/sp_ajustar_stock/);assert.equal(calls.at(-1).bind.uid,5);assert.equal(calls.at(-1).bind.branch,2);});
