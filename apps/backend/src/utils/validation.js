const { httpError } = require('../middlewares/errorHandler');

function fail(status, message) {
  throw httpError(status, message);
}

function id(value, name = 'ID') {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 2147483647) {
    fail(400, `${name} inválido.`);
  }
  return parsed;
}

function text(value, name, maximum) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) {
    fail(400, `${name} inválido.`);
  }
  return value.trim();
}

function amount(value, name = 'Monto') {
  if (
    value === '' ||
    value == null ||
    typeof value === 'boolean' ||
    !Number.isFinite(Number(value)) ||
    Number(value) < 0 ||
    Number(value) > 999999999999
  ) {
    fail(400, `${name} inválido.`);
  }
  return Math.round(Number(value) * 100) / 100;
}

module.exports = { fail, id, text, amount };
