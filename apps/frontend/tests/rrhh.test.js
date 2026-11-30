import test from 'node:test';
import assert from 'node:assert/strict';
import { seleccionarApi, usarMock } from '../src/api/mode.js';
import { validarQuincena } from '../src/pages/rrhh/validarQuincena.js';
import { obtenerEmpleados, crearEmpleado, actualizarEmpleado, generarPlanilla } from '../src/api/rrhh.js';
import { listarEmpleadosMock, crearEmpleadoMock, actualizarEmpleadoMock, generarPlanillaMock, listarPlanillasMock, obtenerPlanillaMock, rentaQuincenalMock, calcularDetalleMock } from '../src/mocks/empleados.js';
test('selección explícita y sin fallback real', async () => {
  assert.equal(usarMock({VITE_USE_MOCK:'true'}), true);
  assert.equal(usarMock({VITE_USE_MOCK:'false'}), false);
  const real = async () => { throw new Error('HTTP 501'); };
  assert.equal(await seleccionarApi(real, () => 42, true)(), 42);
  await assert.rejects(seleccionarApi(real, () => 42, false)(), /501/);
});
test('empleados: altas, DUI duplicado, edición y baja lógica', () => {
  const datos = {nombre:'Empleado de prueba',dui:'12345678-9',cargo:'cajero',salarioMensual:600,fechaIngreso:'2025-01-01'};
  const e = crearEmpleadoMock(datos);
  assert.throws(() => crearEmpleadoMock(datos), /DUI/);
  assert.equal(actualizarEmpleadoMock(e.id,{salarioMensual:700}).salarioMensual,700);
  assert.equal(actualizarEmpleadoMock(e.id,{activo:false}).activo,false);
  assert.equal(listarEmpleadosMock().find(x=>x.id===e.id).activo,false);
});
test('tabla de renta, deducciones y planilla histórica inmutable', () => {
  assert.equal(rentaQuincenalMock(275),0);
  assert.equal(rentaQuincenalMock(300),11.33);
  assert.equal(rentaQuincenalMock(500),40.48);
  assert.equal(rentaQuincenalMock(1100),168.57);
  const detalle = calcularDetalleMock({id:1,nombre:'Prueba',salarioMensual:600});
  assert.deepEqual([detalle.salarioQuincenal,detalle.isss,detalle.afp,detalle.renta,detalle.liquidoPagar],[300,9,21.75,0,269.25]);
  const p = generarPlanillaMock({anio:2025,mes:7,quincena:1});
  assert.equal(p.empleados.length,3);
  assert.equal(listarPlanillasMock()[0].id,p.id);
  assert.throws(() => generarPlanillaMock({anio:2025,mes:7,quincena:1}), /Ya existe/);
  actualizarEmpleadoMock(1,{salarioMensual:900});
  assert.equal(obtenerPlanillaMock(p.id).empleados[0].salarioQuincenal,300);
  assert.throws(() => obtenerPlanillaMock('inexistente'), /no encontrada/);
});

test('adapta empleados y períodos al contrato del backend', async () => {
  const fetchOriginal = globalThis.fetch;
  const peticiones = [];
  globalThis.fetch = async (url, opciones = {}) => {
    const body = opciones.body ? JSON.parse(opciones.body) : undefined;
    peticiones.push({ url: String(url), body });
    const data = String(url).endsWith('/payroll/employees')
      ? [{ id: 4, nombre: 'Ana', cargo: 'cajero', salarioMensual: 600, fechaIngreso: '2024-01-02', activo: true }]
      : {
          id: 8,
          periodo: '2024-02-16 al 2024-02-29',
          totalLiquido: 269.25,
          empleados: [{
            id: 4,
            nombre: 'Ana',
            salarioQuincenal: 300,
            isss: 9,
            afp: 21.75,
            renta: 0,
            liquidoPagar: 269.25,
          }],
        };
    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const empleados = await obtenerEmpleados();
    assert.equal(empleados[0].nombre, 'Ana');
    assert.equal(empleados[0].cargo, 'cajero');
    assert.equal(empleados[0].salarioMensual, 600);

    await crearEmpleado({
      nombre: 'Ana',
      dui: '12345678-9',
      correo: 'ana@example.test',
      cargo: 'cajero',
      salarioMensual: 600,
      fechaIngreso: '2024-01-02',
      activo: true,
    });
    assert.deepEqual(peticiones[1].body, {
      nombre: 'Ana',
      dui: '12345678-9',
      correo: 'ana@example.test',
      cargo: 'cajero',
      salarioMensual: 600,
      fechaIngreso: '2024-01-02',
      activo: true,
    });

    await actualizarEmpleado(4, { activo: false });
    assert.deepEqual(peticiones[2].body, { activo: false });

    const planilla = await generarPlanilla({ anio: 2024, mes: 2, quincena: 2 });
    assert.deepEqual(peticiones[3].body, {
      anio: 2024,
      mes: 2,
      quincena: 2,
    });
    assert.equal(planilla.periodo, '2024-02-16 al 2024-02-29');
    assert.equal(planilla.empleados[0].salarioQuincenal, 300);
    assert.equal(planilla.empleados[0].liquidoPagar, 269.25);
    assert.equal(planilla.totalLiquido, 269.25);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test('rechaza quincenas futuras según la fecha de El Salvador', () => {
  assert.match(validarQuincena(2026, 11, 2, new Date('2026-11-16T05:59:59Z')), /todavía/);
  assert.equal(validarQuincena(2026, 11, 2, new Date('2026-11-16T06:00:00Z')), '');
  assert.match(validarQuincena(2027, 1, 1, new Date('2026-12-31T18:00:00Z')), /todavía/);
  assert.match(validarQuincena(2026, 13, 1), /válida/);
});
