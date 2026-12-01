const { httpError } = require('../middlewares/errorHandler');

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const MAX_OFFSET = 2147483647;

function parseInteger(value, name, fallback, maximum) {
  if (value === undefined) return fallback;

  const raw = String(value);
  if (!/^[1-9]\d*$/.test(raw)) {
    throw httpError(400, `El parámetro ${name} debe ser un entero positivo.`);
  }

  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number > maximum) {
    throw httpError(400, `El parámetro ${name} está fuera de rango.`);
  }

  return number;
}

function parsePagination(query = {}) {
  const page = parseInteger(query.page, 'page', 1, Number.MAX_SAFE_INTEGER);
  const limit = parseInteger(query.limit, 'limit', DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const offset = (page - 1) * limit;

  if (!Number.isSafeInteger(offset) || offset > MAX_OFFSET) {
    throw httpError(400, 'La página solicitada está fuera de rango.');
  }

  return { page, limit, offset };
}

module.exports = { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, parsePagination };
