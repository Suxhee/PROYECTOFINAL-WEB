import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  cambiarSucursal,
  listarSucursales,
  obtenerSucursal,
} from '../src/api/branches.js';
import {
  guardarSesion,
  obtenerSesion,
  obtenerToken,
} from '../src/api/session.js';

const originals = {
  window: Object.getOwnPropertyDescriptor(globalThis, 'window'),
  sessionStorage: Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage'),
  fetch: Object.getOwnPropertyDescriptor(globalThis, 'fetch'),
};

let requests;
let storage;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function restoreGlobal(name, descriptor) {
  if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  else delete globalThis[name];
}

function crearSesion() {
  guardarSesion({
    token: 'token-anterior',
    user: {
      id: 8,
      role: 'admin',
      assignedBranchId: 1,
      assignedBranchName: 'Sucursal asignada',
      branchId: 1,
      branchName: 'Sucursal asignada',
      canSwitchBranch: true,
    },
  });
}

beforeEach(() => {
  requests = [];
  storage = new Map();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: new EventTarget(),
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
  });
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    return jsonResponse({ success: true, data: [] });
  };
});

afterEach(() => {
  restoreGlobal('window', originals.window);
  restoreGlobal('sessionStorage', originals.sessionStorage);
  restoreGlobal('fetch', originals.fetch);
});

test('lists only active authorized branches with the session token', async () => {
  crearSesion();
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    return jsonResponse({
      success: true,
      data: [
        { id: 1, name: 'Centro', address: 'Calle 1', department: 'San Salvador', active: true },
        { id: 2, name: 'Inactiva', address: '', department: 'La Libertad', active: false },
      ],
    });
  };

  const branches = await listarSucursales();

  assert.deepEqual(branches.map(branch => branch.id), [1]);
  assert.equal(requests[0].url, '/api/branches');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer token-anterior');
});

test('gets one branch and validates the returned identifier', async () => {
  crearSesion();
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    return jsonResponse({
      success: true,
      data: { id: 2, name: 'Norte', address: '', department: 'San Salvador', active: true },
    });
  };

  const branch = await obtenerSucursal(2);

  assert.equal(branch.id, 2);
  assert.equal(branch.nombre, 'Norte');
  assert.equal(requests[0].url, '/api/branches/2');
});

test('rotates the token while preserving the assigned branch', async () => {
  crearSesion();
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    return jsonResponse({
      success: true,
      data: {
        token: 'token-nuevo',
        user: {
          id: 8,
          role: 'admin',
          assignedBranchId: 1,
          assignedBranchName: 'Sucursal asignada',
          branchId: 2,
          branchName: 'Sucursal consultada',
          canSwitchBranch: true,
        },
      },
    });
  };

  const user = await cambiarSucursal(2);

  assert.equal(requests[0].url, '/api/auth/switch-branch');
  assert.deepEqual(JSON.parse(requests[0].options.body), { branchId: 2 });
  assert.equal(user.assignedBranchId, 1);
  assert.equal(user.branchId, 2);
  assert.equal(obtenerToken(), 'token-nuevo');
  assert.equal(obtenerSesion().user.branchId, 2);
});

test('rejects branch changes from RRHH even if a cached session says it can switch', async () => {
  crearSesion();
  const sesion = obtenerSesion();
  guardarSesion({
    ...sesion,
    user: { ...sesion.user, role: 'rrhh', canSwitchBranch: true },
  });

  await assert.rejects(
    cambiarSucursal(2),
    /No tienes permiso para cambiar de sucursal/,
  );
  assert.equal(requests.length, 0);
});
