process.env.DB_HOST ||= 'localhost';
process.env.DB_NAME ||= 'origenes_sv_test';
process.env.DB_USER ||= 'origenes_test';
process.env.DB_PASSWORD ||= 'origenes_test';
process.env.JWT_SECRET = 'test-only-secret-with-more-than-thirty-two-characters';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hash, issue, verify } = require('../src/services/session');

test('session tokens identify the user and active query branch', () => {
  const token = issue(42, 7);
  const claims = verify(token);

  assert.equal(claims.sub, '42');
  assert.equal(claims.branchId, 7);
  assert.equal(claims.iss, 'origenes-sv-api');
  assert.equal(claims.aud, 'origenes-sv-web');
  assert.match(hash(token), /^[a-f0-9]{64}$/);
});
