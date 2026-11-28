const { Op } = require('sequelize');
const { sequelize, Employee, Payroll, PayrollDetail } = require('../models'); //*S* 
const servicioPlanilla = require('../services/payroll.service'); //*D*
const { round2 } = require('../utils/taxCalculations'); //*D*

const DUI_REGEX = /^\d{8}-\d$/; // Formato del DUI salvadoreño: 8 digitos, guion y 1 digito.
const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime()); // Revisa que un texto sea una fecha valida con formato AAAA-MM-DD.

const incluirDetalle = [ // Al traer una planilla, incluye el detalle de cada empleado.
  { model: PayrollDetail, as: 'details', include: [{ model: Employee, as: 'employee' }] }, // TODO-SOFIA: alias 'details' y 'employee'
];

//==============================================
//                  CONTROLLERS
//==============================================

// --------------- EMPLEADOS -------------------

/*GET /api/payroll/employees?q=&position=&active
LISTA DE EMPLEADOS*/ 
const listarEmpleados = async (req, res, next) => {
  try {
    const { q, position, active } = req.query;
    const where = { active: active === 'false' ? false : true }; // por defecto solo los activos
    if (q) where.name = { [Op.iLike]: `%${q}%` }; // *D* 
    if (position) where.position = position;
    const empleados = await Employee.findAll({ where, order: [['name', 'ASC']] });
    return res.json({ success: true, data: empleados });
  } catch (error) {
    next(error);
  }
};

/*GET /api/payroll/employees/:id
UN EMPLEADO POR ID*/   
const obtenerEmpleado = async (req, res, next) => {
  try {
    const empleado = await Employee.findByPk(req.params.id);
    if (!empleado) {
      return res.status(404).json({ success: false, message: 'Empleado no encontrado' });
    }
    return res.json({ success: true, data: empleado });
  } catch (error) {
    next(error);
  }
};

/*POST /api/payroll/employees
REGISTRA UN EMPLEADO NUEVO*/ 
const crearEmpleado = async (req, res, next) => {
  try {
    const { name, dui, nit, position, baseSalary, hireDate, email, phone } = req.body;
    
    if (!name || !dui || !position || baseSalary === undefined) { // Datos minimos para registrar a un empleado.
      return res.status(400).json({ success: false, message: 'name, dui, position y baseSalary son obligatorios' });
    }
    if (!DUI_REGEX.test(dui)) {
      return res.status(400).json({ success: false, message: 'DUI inválido, formato 00000000-0' });
    }
    if (Number.isNaN(Number(baseSalary)) || Number(baseSalary) <= 0) {
      return res.status(400).json({ success: false, message: 'baseSalary (mensual) debe ser mayor a 0' });
    }
    if (hireDate && !esFecha(hireDate)) {
      return res.status(400).json({ success: false, message: 'hireDate inválida, usa formato YYYY-MM-DD' });
    }

    const empleado = await Employee.create({
      name: name.trim(),
      dui,
      nit,
      position,
      baseSalary: Number(baseSalary), // salario mensual
      hireDate,
      email,
      phone,
    });
    return res.status(201).json({ success: true, data: empleado });
  } catch (error) {
    next(error);
  }
};

/*PUT /api/payroll/employees/:id
EDITA UN EMPLEADO*/ 
const actualizarEmpleado = async (req, res, next) => {
  try {
    const empleado = await Employee.findByPk(req.params.id);
    if (!empleado) {
      return res.status(404).json({ success: false, message: 'Empleado no encontrado' });
    }

    const permitidos = ['name', 'dui', 'nit', 'position', 'baseSalary', 'hireDate', 'email', 'phone', 'active']; // Lista blanca: solo estos campos se pueden editar.
    const cambios = {};
    for (const campo of permitidos) {
      if (req.body[campo] !== undefined) cambios[campo] = req.body[campo];
    }
    if (cambios.dui !== undefined && !DUI_REGEX.test(cambios.dui)) {
      return res.status(400).json({ success: false, message: 'DUI inválido, formato 00000000-0' });
    }
    if (cambios.baseSalary !== undefined && (Number.isNaN(Number(cambios.baseSalary)) || Number(cambios.baseSalary) <= 0)) {
      return res.status(400).json({ success: false, message: 'baseSalary debe ser mayor a 0' });
    }

    await empleado.update(cambios);
    return res.json({ success: true, data: empleado });
  } catch (error) {
    next(error);
  }
};

/*DELETE /api/payroll/employees/:id
BAJA LOGICA QUE SE DESACTIVA, NO SE BORRA, PARA CONSERVAR SUS PLANILLAS*/   
const desactivarEmpleado = async (req, res, next) => {
  try {
    const empleado = await Employee.findByPk(req.params.id);
    if (!empleado) {
      return res.status(404).json({ success: false, message: 'Empleado no encontrado' });
    }
    await empleado.update({ active: false });
    return res.json({ success: true, message: 'Empleado desactivado' });
  } catch (error) {
    next(error);
  }
};

// ======================= PLANILLA =======================

/*POST /api/payroll/generate
GENERA UNA PLANILLA PARA LAS TRANSACCIONES POR PERIODO (quincena)*/ 
const generarPlanilla = async (req, res, next) => {
  try {
    const { periodStart, periodEnd, employeeIds, extras = {} } = req.body;

    if (!esFecha(periodStart) || !esFecha(periodEnd)) {  // la quincena) debe tener fechas validas y en orden.
      return res.status(400).json({ success: false, message: 'periodStart y periodEnd son obligatorias (YYYY-MM-DD)' });
    }
    if (periodStart > periodEnd) {
      return res.status(400).json({ success: false, message: 'periodStart no puede ser posterior a periodEnd' });
    }
    
    if (await Payroll.findOne({ where: { periodStart, periodEnd } })) { // No se genera dos veces la planilla del mismo periodo.
      return res.status(409).json({ success: false, message: 'Ya existe una planilla para ese período' });
    }

    const where = { active: true };
    if (Array.isArray(employeeIds) && employeeIds.length > 0) where.id = employeeIds;
    const empleados = await Employee.findAll({ where });
    if (empleados.length === 0) {
      return res.status(400).json({ success: false, message: 'No hay empleados activos para generar la planilla' });
    }

    const calculados = await Promise.all( // Calculo por empleado.
      empleados.map(async (emp) => {
        const extra = extras[emp.id] || {}; // bonos, horas extra o descuentos de este empleado
        const calculo = await servicioPlanilla.calculateEmployeePayroll(emp, { //*D* 
          periodType: 'quincenal',
          bonus: Number(extra.bonus) || 0,
          overtime: Number(extra.overtime) || 0,
          otherDeductions: Number(extra.otherDeductions) || 0,
        });
        return { emp, calculo };
      })
    );

    const totales = calculados.reduce(  // Totales de toda la planilla (suma de todos los empleados).
      (acc, { calculo }) => ({
        gross: acc.gross + Number(calculo.grossSalary),
        deductions: acc.deductions + Number(calculo.totalDeductions),
        net: acc.net + Number(calculo.netSalary),
      }),
      { gross: 0, deductions: 0, net: 0 }
    );

    const payrollId = await sequelize.transaction(async (t) => { // Transaccion: se guarda la planilla y todos sus detalles juntos, o nada.
      const planilla = await Payroll.create(
        {
          periodStart,
          periodEnd,
          periodType: 'quincenal',
          status: 'generada',
          totalGross: round2(totales.gross),
          totalDeductions: round2(totales.deductions),
          totalNet: round2(totales.net),
          generatedBy: req.user.id, //*D* 
        },
        { transaction: t }
      );

      await PayrollDetail.bulkCreate( // Una fila de detalle por empleado, con su desglose de descuentos.
        calculados.map(({ emp, calculo }) => ({
          payrollId: planilla.id,
          employeeId: emp.id,
          baseSalary: Number(emp.baseSalary),
          grossSalary: calculo.grossSalary,
          isss: calculo.isss,
          afp: calculo.afp,
          renta: calculo.renta,
          otherDeductions: calculo.otherDeductions || 0,
          totalDeductions: calculo.totalDeductions,
          netSalary: calculo.netSalary,
        })),
        { transaction: t }
      );
      return planilla.id;
    });

    const planilla = await Payroll.findByPk(payrollId, { include: incluirDetalle });
    return res.status(201).json({ success: true, data: planilla });
  } catch (error) {
    next(error);
  }
};

/*GET /api/payroll?status= 
LISTA DE PLANILLAS (generadas o pagadas)*/  
const listarPlanillas = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    const planillas = await Payroll.findAll({ where, order: [['periodStart', 'DESC']] });
    return res.json({ success: true, data: planillas });
  } catch (error) {
    next(error);
  }
};

/*GET /api/payroll/:id
UNA PLANILLA CON EL DETALLE DE CADA EMPLEADO*/ 
const obtenerPlanilla = async (req, res, next) => {
  try {
    const planilla = await Payroll.findByPk(req.params.id, { include: incluirDetalle });
    if (!planilla) {
      return res.status(404).json({ success: false, message: 'Planilla no encontrada' });
    }
    return res.json({ success: true, data: planilla });
  } catch (error) {
    next(error);
  }
};

/*GET /api/payroll/:id/payslip/:employeeId
BOLETA DE PAGO DE UN EMPLEADO EN UNA PLANILLA*/
const obtenerBoleta = async (req, res, next) => {
  try {
    const detalle = await PayrollDetail.findOne({
      where: { payrollId: req.params.id, employeeId: req.params.employeeId },
      include: [
        { model: Employee, as: 'employee' }, // *S*
        { model: Payroll, as: 'payroll' }, 
      ],
    });
    if (!detalle) {
      return res.status(404).json({ success: false, message: 'Boleta no encontrada' });
    }
    return res.json({ success: true, data: detalle });
  } catch (error) {
    next(error);
  }
};

/*PATCH /api/payroll/:id/pay
MARCA LA PLANILLA COMO PAGADA*/ 
const pagarPlanilla = async (req, res, next) => {
  try {
    const planilla = await Payroll.findByPk(req.params.id);
    if (!planilla) {
      return res.status(404).json({ success: false, message: 'Planilla no encontrada' });
    }
    if (planilla.status === 'pagada') {
      return res.status(409).json({ success: false, message: 'La planilla ya fue pagada' });
    }
    await planilla.update({ status: 'pagada', paidAt: new Date() });
    return res.json({ success: true, data: planilla });
  } catch (error) {
    next(error);
  }
};

/*DELETE /api/payroll/:id
ELIMINA UNA PLANILLA NO PAGADA (para poder regenerarla)*/
const eliminarPlanilla = async (req, res, next) => {
  try {
    const planilla = await Payroll.findByPk(req.params.id);
    if (!planilla) {
      return res.status(404).json({ success: false, message: 'Planilla no encontrada' });
    }
   
    if (planilla.status === 'pagada') { // Una planilla pagada ya es un registro contable y no se borra.
      return res.status(409).json({ success: false, message: 'No se puede eliminar una planilla pagada' });
    }
    await sequelize.transaction(async (t) => {
      await PayrollDetail.destroy({ where: { payrollId: planilla.id }, transaction: t }); // primero los detalles
      await planilla.destroy({ transaction: t }); // luego la planilla
    });
    return res.json({ success: true, message: 'Planilla eliminada' });
  } catch (error) {
    next(error);
  }
};




module.exports = {
  listarEmpleados,
  obtenerEmpleado,
  crearEmpleado,
  actualizarEmpleado,
  desactivarEmpleado,
  generarPlanilla,
  listarPlanillas,
  obtenerPlanilla,
  obtenerBoleta,
  pagarPlanilla,
  eliminarPlanilla,
};
