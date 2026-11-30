const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const env = { JWT_SECRET: 'test-key-used-only-with-sql-doubles-123', JWT_SESSION_MINUTES: 45 };
require.cache[require.resolve('../src/config/env')] = { exports: env };

const calls = [];
let credential;
let checkoutError;
const profile = { id_usuario: 5, id_sucursal: 2, id_empleado: 8, rol: 'RRHH', email: 'ana@example.test', name: 'Ana' };
const receipt = { saleId: 12, invoiceId: 26, correlativo: 'FCF-0000000026', subtotal: 8.85, iva: 1.15, total: 10 };
const line = { productoId: 4, precio: 5, cantidad: 2, nombre: 'Café' };
const { hash, verify } = require('../src/services/session');
function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}
require.cache[require.resolve('../src/services/sql')] = { exports: {
  one: async (sql, bind) => {
    calls.push({ sql, bind });
    if (sql.includes('sp_obtener_credencial')) return credential;
    if (sql.includes('sp_validar_sesion')) {
      return calls.find(call => call.sql.includes('sp_crear_sesion') && call.bind.digest === bind.digest) ? profile : null;
    }
    return profile;
  },
  query: async (sql, bind) => {
    calls.push({ sql, bind });
    if (checkoutError) throw checkoutError;
    return [{ id_pedido: 12 }, { id_pago: 9 }, receipt, line];
  },
  ok: (_, data, status = 200) => ({ data, status }),
  id: Number,
  text: value => value.trim(),
  fail,
} };
const auth = require('../src/controllers/auth.controller');
const { auth: validateSession } = require('../src/middlewares/auth');
const { checkout } = require('../src/services/checkout');

test('login emite un token que el middleware valida con el hash registrado en SQL', async () => {
  credential = { ...profile, password_hash: await bcrypt.hash('prueba local', 4) };
  await assert.rejects(auth.iniciarSesion({ body: { email: profile.email, password: 'incorrecta' } }), { statusCode: 401 });
  assert.ok(!calls.some(call => call.sql.includes('sp_crear_sesion')));

  const { data: { user, token } } = await auth.iniciarSesion({ body: { email: profile.email, password: 'prueba local' } });
  assert.equal(verify(token).sub, '5');
  assert.deepEqual(calls.at(-1).bind, { uid: 5, digest: hash(token), minutes: 45 });
  assert.equal(user.employeeId, 8);
  assert.equal(user.assignedBranchId, 2);
  assert.equal(user.password_hash, undefined);
  const req = { headers: { authorization: `Bearer ${token}` } };
  let continued = false;
  await validateSession(req, {}, error => { assert.ifError(error); continued = true; });
  assert.equal(continued, true);
  assert.equal(req.user.role, 'rrhh');
});

test('checkout mantiene la clave y el hash del mismo cobro y usa una transacción SQL', async () => {
  const payload = {
    clave: '318a8c9b-8cba-4712-95b4-5a647bc5b7c1',
    turnoId: 7,
    productos: [{ id: 4, cantidad: 2 }],
    pago: { tipoComprobante: 'CF', metodoPago: 'efectivo', total: 10, montoRecibido: 12 },
  };
  const user = { id: 5, branchId: 2, employeeId: 8 };
  assert.deepEqual(await checkout(payload, user), { ...receipt, productos: [line] });
  const first = calls.at(-1);
  await checkout(structuredClone(payload), user);
  assert.deepEqual(calls.at(-1).bind, first.bind);
  await checkout({ ...payload, pago: { ...payload.pago, montoRecibido: 15 } }, user);
  assert.notEqual(calls.at(-1).bind.digest, first.bind.digest);
  assert.equal(first.bind.employee, 8);
  assert.equal(first.bind.expectedTotal, '10.00');
  assert.match(first.sql, /BEGIN TRANSACTION[\s\S]+sp_getapplock[\s\S]+sp_registrar_pedido[\s\S]+sp_entregar_pedido[\s\S]+sp_registrar_pago_caja[\s\S]+COMMIT TRANSACTION[\s\S]+ROLLBACK TRANSACTION/);

  checkoutError = { original: { number: 55005 } };
  try {
    await assert.rejects(checkout(payload, user), { statusCode: 409, message: /existencias/ });
  } finally {
    checkoutError = null;
  }
});
