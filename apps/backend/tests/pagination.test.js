const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePagination } = require('../src/utils/pagination');

test('usa valores predeterminados y limita el tamaño de página', () => {
  assert.deepEqual(parsePagination(), { page: 1, limit: 50, offset: 0 });
  assert.deepEqual(parsePagination({ page: '3', limit: '100' }), {
    page: 3,
    limit: 100,
    offset: 200,
  });
});

test('rechaza parámetros no enteros, fuera de rango y desplazamientos no soportados', () => {
  for (const query of [
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { limit: '101' },
    { limit: '0' },
    { page: '2147483649', limit: '1' },
  ]) {
    assert.throws(() => parsePagination(query), error => error.statusCode === 400);
  }
});
