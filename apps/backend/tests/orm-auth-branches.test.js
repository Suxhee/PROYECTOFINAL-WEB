process.env.DB_HOST ||= 'localhost';
process.env.DB_NAME ||= 'origenes_sv_test';
process.env.DB_USER ||= 'origenes_test';
process.env.DB_PASSWORD ||= 'origenes_test';
process.env.JWT_SECRET = 'test-only-secret-with-more-than-thirty-two-characters';

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');

const users = [];
const employees = [
  { id_empleado: 8, nombre: 'Cajero', activo: true },
  { id_empleado: 9, nombre: 'Nueva persona', activo: true },
];
const branches = [
  { id_sucursal: 1, nombre: 'Centro', direccion: 'Calle 1', departamento: 'San Salvador', activa: true },
  { id_sucursal: 2, nombre: 'Norte', direccion: 'Calle 2', departamento: 'La Libertad', activa: true },
  { id_sucursal: 3, nombre: 'Inactiva', direccion: null, departamento: 'San Salvador', activa: false },
];
const sessions = [];
let nextUserId = 10;

const matches = (record, where) => Object.entries(where).every(([key, value]) => {
  if (value && typeof value === 'object') {
    const operator = Object.getOwnPropertySymbols(value)[0];
    if (operator === Op.gt) return record[key] > value[operator];
    if (operator === Op.lte) return record[key] <= value[operator];
  }
  return record[key] === value;
});

const Usuario = {
  unscoped() { return this; },
  async findByPk(id) { return users.find(user => user.id_usuario === Number(id)) ?? null; },
  async findOne({ where }) { return users.find(user => matches(user, where)) ?? null; },
  async count() { return users.length; },
  async create(user) {
    const created = { ...user, id_usuario: nextUserId++ };
    users.push(created);
    return created;
  },
  async update(values, { where }) {
    const selected = users.filter(user => matches(user, where));
    selected.forEach(user => Object.assign(user, values));
    return [selected.length];
  },
};

const Sesion = {
  async findOne({ where }) { return sessions.find(session => matches(session, where)) ?? null; },
  async destroy({ where }) {
    const before = sessions.length;
    for (let index = sessions.length - 1; index >= 0; index -= 1) {
      if (matches(sessions[index], where)) sessions.splice(index, 1);
    }
    return before - sessions.length;
  },
  async create(session) {
    const created = { ...session, id_sesion: sessions.length + 1 };
    sessions.push(created);
    return created;
  },
  async update(values, { where }) {
    const session = sessions.find(item => matches(item, where));
    if (!session) return [0];
    Object.assign(session, values);
    return [1];
  },
};

const Empleado = {
  async findByPk(id) { return employees.find(employee => employee.id_empleado === Number(id)) ?? null; },
  async findOne({ where }) { return employees.find(employee => matches(employee, where)) ?? null; },
};

const Sucursal = {
  async findByPk(id) { return branches.find(branch => branch.id_sucursal === Number(id)) ?? null; },
  async findOne({ where }) { return branches.find(branch => matches(branch, where)) ?? null; },
  async findAll({ where }) { return branches.filter(branch => matches(branch, where)); },
  async count({ where }) { return branches.filter(branch => matches(branch, where)).length; },
};

const sequelize = {
  async transaction(callback) { return callback({ id: 'test-transaction' }); },
};

require.cache[require.resolve('../src/models/index.model')] = {
  exports: { sequelize, Usuario, Sesion, Empleado, Sucursal },
};
const authService = require('../src/services/auth.service');
const branchesService = require('../src/services/branches.service');
const { hasActiveSession, hash } = require('../src/services/session');
const {
  auth: authenticate,
  requirePasswordChangeComplete,
} = require('../src/middlewares/auth');

test('ORM login creates a hashed session and returns the selected-branch principal', async () => {
  users.length = 0;
  sessions.length = 0;
  const password = 'Long-password-2026!';
  users.push({
    id_usuario: 5,
    correo: 'cajero@example.test',
    password_hash: await bcrypt.hash(password, 4),
    rol: 'CAJERO',
    activo: true,
    id_sucursal: 2,
    id_empleado: 8,
  });

  const result = await authService.login({ email: 'CAJERO@example.test', password });

  assert.equal(result.user.id, 5);
  assert.equal(result.user.branchId, 2);
  assert.equal(result.user.name, 'Cajero');
  assert.equal(await hasActiveSession(result.token, 5), true);
  assert.notEqual(sessions[0].token_hash, result.token);

  const request = { headers: { authorization: `Bearer ${result.token}` } };
  const response = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await authenticate(request, response, error => {
    if (error) throw error;
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(request.user.id, 5);
  assert.equal(request.user.branchId, 2);
});

test('ORM registration rejects invalid passwords before writing and stores only a hash', async () => {
  users.length = 0;
  sessions.length = 0;
  users.push({ id_usuario: 1, rol: 'ADMIN', activo: true, id_sucursal: 1, id_empleado: 8 });

  await assert.rejects(
    authService.register(
      { email: 'new@example.test', password: 'short', role: 'CAJERO', branchId: 2, employeeId: 9 },
      { id: 1, role: 'admin' },
    ),
    error => error.statusCode === 400,
  );
  assert.equal(users.length, 1);

  const password = 'Another-long-password-2026!';
  const result = await authService.register(
    { email: 'new@example.test', password, role: 'CAJERO', branchId: 2, employeeId: 9 },
    { id: 1, role: 'admin' },
  );
  assert.equal(result.user.email, 'new@example.test');
  assert.notEqual(users[1].password_hash, password);
  assert.equal(await bcrypt.compare(password, users[1].password_hash), true);
  assert.equal(await hasActiveSession(result.token, users[1].id_usuario), true);
});

test('hiring creates a hashed temporary login and prevents RRHH from assigning ADMIN', async () => {
  users.length = 0;
  const password = 'Temporary-password-2026!';

  const account = await authService.provisionEmployeeAccount({
    employeeId: 9,
    email: 'new@example.test',
    branchId: 2,
    role: 'CAJERO',
    password,
  }, { role: 'rrhh' }, { id: 'test-transaction' });

  assert.equal(account.debe_cambiar_password, true);
  assert.notEqual(account.password_hash, password);
  assert.equal(await bcrypt.compare(password, account.password_hash), true);
  await assert.rejects(
    authService.provisionEmployeeAccount({
      employeeId: 9,
      email: 'admin-hire@example.test',
      branchId: 2,
      role: 'ADMIN',
      password,
    }, { role: 'rrhh' }, { id: 'test-transaction' }),
    error => error.statusCode === 403,
  );
});

test('password change verifies the current password and revokes every active session', async () => {
  users.length = 0;
  sessions.length = 0;
  const currentPassword = 'Current-password-2026!';
  const newPassword = 'New-password-2026!';
  users.push({
    id_usuario: 5,
    correo: 'cajero@example.test',
    password_hash: await bcrypt.hash(currentPassword, 4),
    rol: 'CAJERO',
    activo: true,
    debe_cambiar_password: false,
    id_sucursal: 2,
    id_empleado: 8,
  });
  sessions.push(
    { token_hash: hash('session-a'), id_usuario: 5 },
    { token_hash: hash('session-b'), id_usuario: 5 },
    { token_hash: hash('other-user'), id_usuario: 6 },
  );

  await assert.rejects(
    authService.changePassword({ currentPassword: 'wrong-password', newPassword }, { id: 5 }),
    error => error.statusCode === 401,
  );
  await authService.changePassword({ currentPassword, newPassword }, { id: 5 });

  assert.equal(await bcrypt.compare(newPassword, users[0].password_hash), true);
  assert.equal(users[0].debe_cambiar_password, false);
  assert.deepEqual(sessions.map(session => session.id_usuario), [6]);
});

test('admin password reset is limited to non-admin accounts and requires first-login change', async () => {
  users.length = 0;
  sessions.length = 0;
  const temporaryPassword = 'Reset-password-2026!';
  users.push(
    {
      id_usuario: 5,
      correo: 'cajero@example.test',
      password_hash: await bcrypt.hash('Old-password-2026!', 4),
      rol: 'CAJERO',
      activo: true,
      debe_cambiar_password: false,
      id_sucursal: 2,
      id_empleado: 8,
    },
    {
      id_usuario: 6,
      correo: 'admin@example.test',
      password_hash: 'unused',
      rol: 'ADMIN',
      activo: true,
      debe_cambiar_password: false,
      id_sucursal: 1,
      id_empleado: 9,
    },
  );
  sessions.push({ token_hash: hash('old-session'), id_usuario: 5 });

  await authService.resetEmployeePassword(8, { temporaryPassword }, { role: 'admin' });
  assert.equal(users[0].debe_cambiar_password, true);
  assert.equal(await bcrypt.compare(temporaryPassword, users[0].password_hash), true);
  assert.equal(sessions.length, 0);

  const login = await authService.login({ email: users[0].correo, password: temporaryPassword });
  assert.equal(login.user.mustChangePassword, true);
  assert.equal(sessions.length, 1);

  await assert.rejects(
    authService.resetEmployeePassword(9, { temporaryPassword }, { role: 'admin' }),
    error => error.statusCode === 403,
  );
});

test('temporary-password sessions cannot access protected modules before changing the password', () => {
  const response = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  requirePasswordChangeComplete(
    { user: { mustChangePassword: true } },
    response,
    () => { nextCalled = true; },
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(nextCalled, false);
});

test('ORM branch switch rotates the active token in the same transaction', async () => {
  users.length = 0;
  sessions.length = 0;
  users.push({
    id_usuario: 5,
    correo: 'admin@example.test',
    password_hash: 'unused',
    rol: 'ADMIN',
    activo: true,
    id_sucursal: 1,
    id_empleado: 8,
  });
  const currentUser = await require('../src/services/session').loadPrincipal(5, 1);
  assert.equal(currentUser.canSwitchBranch, true);
  const currentToken = 'current-token';
  sessions.push({
    id_sesion: 1,
    token_hash: hash(currentToken),
    id_usuario: 5,
    expira: new Date(Date.now() + 60_000),
  });

  const result = await authService.switchBranch({ branchId: 2 }, currentUser, currentToken);

  assert.equal(result.user.branchId, 2);
  assert.equal(await hasActiveSession(currentToken, 5), false);
  assert.equal(await hasActiveSession(result.token, 5), true);
});

test('only ADMIN can switch branches while RRHH can still list them', async () => {
  users.length = 0;
  users.push({
    id_usuario: 6,
    correo: 'rrhh@example.test',
    rol: 'RRHH',
    activo: true,
    id_sucursal: 1,
    id_empleado: 8,
  });

  const currentUser = await require('../src/services/session').loadPrincipal(6, 1);
  assert.equal(currentUser.canSwitchBranch, false);
  await assert.rejects(
    authService.switchBranch({ branchId: 2 }, currentUser, 'rrhh-token'),
    error => error.statusCode === 403,
  );

  const branchesForRrhh = await branchesService.list(currentUser);
  assert.deepEqual(branchesForRrhh.map(branch => branch.id), [1, 2]);
});

test('branch ORM queries scope regular users and hide branches outside their assignment', async () => {
  const user = { role: 'cajero', assignedBranchId: 2 };
  assert.deepEqual(await branchesService.list(user), [{
    id: 2,
    name: 'Norte',
    address: 'Calle 2',
    department: 'La Libertad',
    active: true,
  }]);

  await assert.rejects(branchesService.get(user, 1), error => error.statusCode === 404);
  const adminBranches = await branchesService.list({ role: 'admin', assignedBranchId: 1 });
  assert.deepEqual(adminBranches.map(branch => branch.id), [1, 2]);
});

test('ORM logout deletes only the matching hashed session', async () => {
  sessions.length = 0;
  const token = 'session-token';
  sessions.push({
    id_sesion: 1,
    token_hash: hash(token),
    id_usuario: 5,
    expira: new Date(Date.now() + 60_000),
  });
  sessions.push({
    id_sesion: 2,
    token_hash: hash('other-token'),
    id_usuario: 6,
    expira: new Date(Date.now() + 60_000),
  });

  await authService.logout(token);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].id_usuario, 6);
});
