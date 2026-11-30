import test from 'node:test';
import assert from 'node:assert/strict';
import { listarCajasActivas,listarCierresCaja,listarMovimientosCaja,registrarMovimientoCaja } from '../src/api/caja.js';
import { crearEmpleado,darBajaEmpleado,generarPlanilla,obtenerPlanilla } from '../src/api/rrhh.js';
import { canAccessModule } from '../src/routes/moduleAccess.js';
test('Caja y RRHH: las funciones reales utilizan rutas, verbos y cuerpos acordados',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async (url,options)=>{calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)});return new Response(JSON.stringify({success:true,data:[]}),{headers:{'Content-Type':'application/json'}});});
 assert.deepEqual(await listarCajasActivas(),[]);await listarCierresCaja();await listarMovimientosCaja();const m={turnoId:3,tipo:'ingreso',monto:5,concepto:'Cambio'};await registrarMovimientoCaja(m);
 const e={nombre:'Prueba',dui:'00000000-0',correo:'prueba@example.test',cargo:'cajero',salarioMensual:600,fechaIngreso:'2025-01-01'};await crearEmpleado(e);await darBajaEmpleado(4);await generarPlanilla({anio:2025,mes:8,quincena:2});await obtenerPlanilla(8);
 assert.deepEqual(calls.map(({url,method})=>[url,method]),[['/api/cash-register/active','GET'],['/api/cash-register/history','GET'],['/api/cash-register/movements','GET'],['/api/cash-register/movements','POST'],['/api/payroll/employees','POST'],['/api/payroll/employees/4','PUT'],['/api/payroll/periods','POST'],['/api/payroll/periods/8','GET']]);assert.deepEqual(calls[3].body,m);assert.deepEqual(calls[4].body,e);assert.deepEqual(calls[5].body,{activo:false});
});

test('los roles de Caja y RRHH coinciden con las rutas protegidas', () => {
  for (const role of ['admin', 'gerente', 'cajero', 'rrhh', 'bodega', 'compras']) {
    assert.equal(canAccessModule('/caja', { role }), ['admin', 'gerente', 'cajero'].includes(role));
    assert.equal(canAccessModule('/rrhh', { role }), ['admin', 'rrhh'].includes(role));
  }
});
