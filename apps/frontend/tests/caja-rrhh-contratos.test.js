import test from 'node:test';
import assert from 'node:assert/strict';
import { listarCajasActivas,listarCierresCaja,listarMovimientosCaja,registrarMovimientoCaja } from '../src/api/caja.js';
import { crearEmpleado,darBajaEmpleado,generarPlanilla,obtenerPlanilla } from '../src/api/rrhh.js';
import { crearVenta } from '../src/api/ventas.js';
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

test('POS conserva la clave en un reintento y rechaza un comprobante incompleto', async t => {
  const intento = {
    clave: '318a8c9b-8cba-4712-95b4-5a647bc5b7c1', turnoId: 7,
    productos: [{ id: 4, cantidad: 2 }],
    pago: { tipoComprobante: 'CF', metodoPago: 'efectivo', total: 10, montoRecibido: 12 },
  };
  const comprobante = {
    saleId: 12, correlativo: 'FCF-0000000012', subtotal: 8.85, iva: 1.15, total: 10,
    productos: [{ productoId: 4, precio: 5, cantidad: 2, nombre: 'Café' }],
  };
  let llamadas = 0;
  t.mock.method(globalThis, 'fetch', async (url, opciones) => {
    assert.equal(url, '/api/sales');
    assert.equal(opciones.method, 'POST');
    assert.deepEqual(JSON.parse(opciones.body), intento);
    return Response.json({ success: true, data: ++llamadas === 1 ? {} : comprobante });
  });
  await assert.rejects(crearVenta(intento), /comprobante/);
  assert.deepEqual(await crearVenta(intento), comprobante);
});
