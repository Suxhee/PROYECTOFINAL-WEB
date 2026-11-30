const {
  AFP_EMPLEADO,
  AFP_MAXIMO_QUINCENAL,
  CURRENCY,
  HACIENDA_QUINCENAL,
  ISSS_EMPLEADO,
  ISSS_MAXIMO_QUINCENAL,
} = require('../utils/constants');
const { createServiceError } = require('./serviceError');

function fail(message, statusCode = 400, code = 'INVALID_PAYROLL_PERIOD') {
  throw createServiceError(message, statusCode, code);
}

function parsePositiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    fail(`${label} debe ser un entero positivo.`);
  }
  return number;
}

function money(value) {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

function cents(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100);
}

function fromCents(value) {
  return Number((value / 100).toFixed(2));
}

function splitCentsAcrossQuincenas(value) {
  const first = Math.floor(value / 2);
  return [first, value - first];
}

function calculateIncomeTax(taxableIncome) {
  if (taxableIncome <= 0) return 0;
  const bracket = HACIENDA_QUINCENAL.find(
    ({ min, max }) => taxableIncome >= min && taxableIncome <= max,
  );
  if (!bracket) {
    fail('No se encontró un tramo de Hacienda para la base quincenal calculada.', 500, 'TAX_BRACKET_NOT_FOUND');
  }
  return money(bracket.fixedFee + (taxableIncome - bracket.excessFrom) * bracket.rate);
}

function calculateQuincenalDeductions(grossCents) {
  const gross = fromCents(grossCents);
  const isss = money(Math.min(gross, ISSS_MAXIMO_QUINCENAL) * ISSS_EMPLEADO);
  const afp = money(Math.min(gross, AFP_MAXIMO_QUINCENAL) * AFP_EMPLEADO);
  const taxableIncome = money(Math.max(0, gross - isss - afp));

  return {
    isss,
    afp,
    incomeTax: calculateIncomeTax(taxableIncome),
  };
}

function validateRepository(repository) {
  if (typeof repository?.getEmployeesForPayroll !== 'function') {
    throw createServiceError(
      'Payroll repository is missing getEmployeesForPayroll.',
      503,
      'PAYROLL_REPOSITORY_NOT_CONFIGURED',
    );
  }
}

function nonNegativeAmount(value, label) {
  if (value == null || value === '') {
    fail(`${label} no está configurado correctamente.`, 500, 'INVALID_PAYROLL_DATA');
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    fail(`${label} debe ser un monto no negativo.`, 500, 'INVALID_PAYROLL_DATA');
  }
  return money(amount);
}

async function calculatePayroll(period = {}, repository) {
  validateRepository(repository);

  const year = parsePositiveInteger(period.year, 'year');
  const month = parsePositiveInteger(period.month, 'month');
  if (year < 2000 || year > 2100 || month > 12) {
    fail('El período debe tener un año entre 2000 y 2100 y un mes entre 1 y 12.');
  }

  const branchId = period.branchId == null
    ? null
    : parsePositiveInteger(period.branchId, 'branchId');
  const sourceEmployees = await repository.getEmployeesForPayroll({ year, month, branchId });
  if (!Array.isArray(sourceEmployees)) {
    fail('El repositorio debe devolver una lista de empleados.', 500, 'INVALID_PAYROLL_DATA');
  }

  const employees = sourceEmployees
    .filter((employee) => employee.active !== false)
    .map((employee) => {
      const employeeId = parsePositiveInteger(employee.id, 'employee.id');
      const employeeName = typeof employee.fullName === 'string' ? employee.fullName.trim() : '';
      if (!employeeName) {
        fail(`El empleado ${employeeId} no tiene nombre configurado.`, 500, 'INVALID_PAYROLL_DATA');
      }
      const employeeBranchId = parsePositiveInteger(employee.branchId, `branchId del empleado ${employeeId}`);
      const baseSalary = nonNegativeAmount(employee.monthlySalary, `Salario del empleado ${employee.id}`);
      const overtimeHours = nonNegativeAmount(employee.overtimeHours ?? 0, `Horas extra del empleado ${employee.id}`);
      const overtimeHourlyRate = nonNegativeAmount(
        employee.overtimeHourlyRate ?? 0,
        `Tarifa de horas extra del empleado ${employee.id}`,
      );
      const overtime = money(overtimeHours * overtimeHourlyRate);
      const bonus = nonNegativeAmount(employee.bonus ?? 0, `Bonificación del empleado ${employee.id}`);
      const gross = money(baseSalary + overtime + bonus);

      const baseByQuincena = splitCentsAcrossQuincenas(cents(baseSalary));
      const overtimeByQuincena = splitCentsAcrossQuincenas(cents(overtime));
      const bonusByQuincena = splitCentsAcrossQuincenas(cents(bonus));
      const deductionsByQuincena = [0, 1].map((index) => calculateQuincenalDeductions(
        baseByQuincena[index] + overtimeByQuincena[index] + bonusByQuincena[index],
      ));
      const deductions = [
        {
          code: 'ISSS',
          name: 'ISSS empleado',
          amount: money(deductionsByQuincena.reduce((sum, item) => sum + item.isss, 0)),
        },
        {
          code: 'AFP',
          name: 'AFP empleado',
          amount: money(deductionsByQuincena.reduce((sum, item) => sum + item.afp, 0)),
        },
        {
          code: 'RENTA',
          name: 'Retención de renta',
          amount: money(deductionsByQuincena.reduce((sum, item) => sum + item.incomeTax, 0)),
        },
      ];
      const totalDeductions = money(deductions.reduce((sum, item) => sum + item.amount, 0));

      return {
        employeeId,
        employeeName,
        branchId: employeeBranchId,
        earnings: { baseSalary, overtime, bonus },
        gross,
        deductions,
        totalDeductions,
        net: money(gross - totalDeductions),
      };
    });

  return {
    status: 'preview',
    currency: CURRENCY,
    period: { year, month, branchId },
    employees,
    totals: {
      employees: employees.length,
      gross: money(employees.reduce((sum, employee) => sum + employee.gross, 0)),
      deductions: money(employees.reduce((sum, employee) => sum + employee.totalDeductions, 0)),
      net: money(employees.reduce((sum, employee) => sum + employee.net, 0)),
    },
    warning: 'Verifica las tasas, topes y base de cálculo con asesoría contable antes de procesar pagos.',
  };
}

module.exports = { calculatePayroll };