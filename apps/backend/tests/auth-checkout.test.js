const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const env = { JWT_SECRET: 'test-key-used-only-with-sql-doubles-123', JWT_SESSION_MINUTES: 45 };
require.cache[require.resolve('../src/config/env')] = { exports: env };

const calls = [];
let credential;
const profile = { id_usuario: 5, id_sucursal: 2, id_empleado: 8, rol: 'RRHH', email: 'ana@example.test', name: 'Ana' };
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
  ok: (_, data, status = 200) => ({ data, status }),
  id: Number,
  text: value => value.trim(),
  fail,
} };
const auth = require('../src/controllers/auth.controller');
const { auth: validateSession } = require('../src/middlewares/auth');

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
