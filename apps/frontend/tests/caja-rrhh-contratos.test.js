import test from 'node:test';
import assert from 'node:assert/strict';
import { listarCajasActivas,listarCierresCaja,listarMovimientosCaja,registrarMovimientoCaja } from '../src/api/caja.js';
import { listarVentas } from '../src/api/ventas.js';
import { crearEmpleado,darBajaEmpleado,generarPlanilla,obtenerPlanilla,pagarPlanilla } from '../src/api/rrhh.js';
test('Caja y RRHH: las funciones reales utilizan rutas, verbos y cuerpos acordados',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async (url,options)=>{calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)});return new Response(JSON.stringify({success:true,data:[],pagination:{page:1,limit:100,total:0,pages:0}}),{headers:{'Content-Type':'application/json'}});});
 assert.deepEqual(await listarCajasActivas(),[]);await listarCierresCaja();await listarMovimientosCaja();await listarVentas({page:2,limit:10});const m={turnoId:3,tipo:'ingreso',monto:5,concepto:'Cambio'};await registrarMovimientoCaja(m);
 const e={nombre:'Prueba',dui:'00000000-0',correo:'prueba@example.test',cargo:'cajero',salarioMensual:600,fechaIngreso:'2025-01-01'};await crearEmpleado(e);await darBajaEmpleado(4);await generarPlanilla({anio:2025,mes:8,quincena:2});await obtenerPlanilla(8);await pagarPlanilla(8);
 assert.deepEqual(calls.map(({url,method})=>[url,method]),[['/api/cash-register/active?page=1&limit=100','GET'],['/api/cash-register/history?page=1&limit=100','GET'],['/api/cash-register/movements?page=1&limit=100','GET'],['/api/sales?page=2&limit=10','GET'],['/api/cash-register/movements','POST'],['/api/payroll/employees','POST'],['/api/payroll/employees/4','PUT'],['/api/payroll/periods','POST'],['/api/payroll/periods/8','GET'],['/api/payroll/periods/8/pay','PATCH']]);assert.deepEqual(calls[4].body,m);assert.deepEqual(calls[5].body,e);assert.deepEqual(calls[6].body,{activo:false});assert.deepEqual(calls[7].body,{anio:2025,mes:8,quincena:2});
});

test('Caja recupera todas las páginas sin exceder el límite del API',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls.push({url,method:options.method});
  const pagina=Number(new URL(url,'http://localhost').searchParams.get('page'));
  const data=pagina===1?Array.from({length:100},(_,index)=>({id:index+1})): [{id:101}];
  return new Response(JSON.stringify({success:true,data,pagination:{page:pagina,limit:100,total:101,pages:2}}),{headers:{'Content-Type':'application/json'}});
 });
 const cierres=await listarCierresCaja();
 assert.equal(cierres.length,101);
 assert.deepEqual(calls.map(call=>new URL(call.url,'http://localhost').searchParams.get('page')),['1','2']);
});
