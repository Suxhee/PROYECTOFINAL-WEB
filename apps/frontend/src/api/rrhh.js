// Servicio de RRHH: concentra las peticiones de empleados y planillas.

import { get, patch, post, put } from './client.js';
import { seleccionarApi } from './mode.js';
import { listarEmpleadosMock, crearEmpleadoMock, actualizarEmpleadoMock, generarPlanillaMock, listarPlanillasMock, obtenerPlanillaMock } from '../mocks/empleados.js';

function normalizarEmpleado(empleado) {
  return {
    ...empleado,
    nombre: empleado.name ?? empleado.nombre,
    cargo: empleado.position ?? empleado.cargo,
    salarioMensual: empleado.baseSalary ?? empleado.salarioMensual,
    fechaIngreso: empleado.hireDate ?? empleado.fechaIngreso,
    activo: empleado.active ?? empleado.activo ?? true,
    branchId: empleado.branchId ?? empleado.id_sucursal ?? empleado.sucursalId,
    branchName: empleado.branchName ?? empleado.sucursal ?? empleado.nombreSucursal,
  };
}

function prepararEmpleado(empleado) {
  return {
    nombre: empleado.nombre ?? empleado.name,
    dui: empleado.dui,
    correo: empleado.correo ?? empleado.email,
    cargo: empleado.cargo ?? empleado.position,
    salarioMensual: empleado.salarioMensual ?? empleado.baseSalary,
    fechaIngreso: empleado.fechaIngreso ?? empleado.hireDate,
    activo: empleado.activo ?? empleado.active,
    ...(empleado.branchId !== undefined && { branchId: empleado.branchId }),
    ...(empleado.accessRole !== undefined && { accessRole: empleado.accessRole }),
    ...(empleado.temporaryPassword !== undefined && { temporaryPassword: empleado.temporaryPassword }),
  };
}

function normalizarRespuestaEmpleados(respuesta) {
  const datos = respuesta?.data ?? respuesta;
  if (Array.isArray(datos)) {
    return { ...respuesta, data: datos.map(normalizarEmpleado) };
  }
  return respuesta;
}

function rangoQuincena({ anio, mes, quincena }) {
  const year = Number(anio);
  const month = Number(mes);
  const half = Number(quincena);
  if (!Number.isInteger(year) || !Number.isInteger(month) ||
      !Number.isInteger(half) || month < 1 || month > 12 ||
      ![1, 2].includes(half)) {
    throw new Error('El período de planilla no es válido.');
  }
  return {
    anio: year,
    mes: month,
    quincena: half,
  };
}

function normalizarDetallePlanilla(detalle) {
  const deducciones = detalle.deductions ?? [];
  const montoDeduccion = codigo =>
    deducciones.find(item => item.code === codigo)?.amount;
  const empleado = detalle.employee ?? {};
  return {
    ...detalle,
    id: detalle.employeeId ?? empleado.id ?? detalle.id,
    nombre: detalle.employeeName ?? empleado.name ?? empleado.nombre ?? detalle.nombre,
    salarioQuincenal: detalle.salarioQuincenal ?? detalle.grossSalary ?? detalle.gross,
    isss: detalle.isss ?? montoDeduccion('ISSS'),
    afp: detalle.afp ?? montoDeduccion('AFP'),
    renta: detalle.renta ?? detalle.incomeTax ?? montoDeduccion('RENTA'),
    liquidoPagar: detalle.liquidoPagar ?? detalle.netSalary ?? detalle.net,
  };
}

function normalizarPlanilla(planilla) {
  const details = planilla.details ?? planilla.employees ??
    planilla.empleados ?? planilla.detalle ?? [];
  const periodStart = planilla.periodStart;
  const periodEnd = planilla.periodEnd;
  const periodo = planilla.periodo ??
    (periodStart && periodEnd ? `${periodStart} a ${periodEnd}` : undefined);
  return {
    ...planilla,
    periodo,
    fechaGeneracion: planilla.fechaGeneracion ?? planilla.createdAt ?? planilla.generatedAt,
    total: planilla.total ?? planilla.totalLiquido ?? planilla.totalNet ?? planilla.totals?.net,
    empleados: details.map(normalizarDetallePlanilla),
  };
}

// Gestión de empleados: traduce el contrato inglés del backend al modelo español del frontend.
export const obtenerEmpleados = seleccionarApi(
  async () => normalizarRespuestaEmpleados(await get('/payroll/employees')),
  listarEmpleadosMock
);
export const crearEmpleado = seleccionarApi(
  datos => post('/payroll/employees', prepararEmpleado(datos)),
  crearEmpleadoMock
);
// Codifica el ID para insertarlo de forma segura en la ruta.
export const actualizarEmpleado = seleccionarApi(
  (id, datos) => put(`/payroll/employees/${encodeURIComponent(id)}`, prepararEmpleado(datos)),
  actualizarEmpleadoMock
);
// Baja lógica: desactiva al empleado sin eliminar su registro.
export const darBajaEmpleado = id => actualizarEmpleado(id, { activo: false });
export const restablecerContrasenaEmpleado = (id, temporaryPassword) =>
  post(`/auth/employees/${encodeURIComponent(id)}/password`, { temporaryPassword });
// Genera una planilla para el período seleccionado (año, mes y quincena).
export const generarPlanilla = seleccionarApi(async datos => {
  const respuesta = await post('/payroll/periods', rangoQuincena(datos));
  const contenido = respuesta?.data ?? respuesta;
  return { ...respuesta, data: normalizarPlanilla(contenido) };
}, generarPlanillaMock);
// Consulta el historial y, por ID, el detalle de una planilla.
export const obtenerPlanillas = seleccionarApi(async () => {
  const respuesta = await get('/payroll/periods');
  const datos = respuesta?.data ?? respuesta;
  if (!Array.isArray(datos)) throw new Error('La respuesta de planillas no contiene una lista válida.');
  return { ...respuesta, data: datos.map(normalizarPlanilla) };
}, listarPlanillasMock);
export const obtenerPlanilla = seleccionarApi(async id => {
  const respuesta = await get(`/payroll/periods/${encodeURIComponent(id)}`);
  const contenido = respuesta?.data ?? respuesta;
  return { ...respuesta, data: normalizarPlanilla(contenido) };
}, obtenerPlanillaMock);
export const pagarPlanilla = seleccionarApi(
  id => patch(`/payroll/periods/${encodeURIComponent(id)}/pay`, {}),
  async () => { throw new Error('El pago de planillas no está disponible en modo de demostración.'); }
);

// Alias compatible con la API inicial de develop.
export const listarEmpleados = obtenerEmpleados;
