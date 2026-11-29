import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from '../src/api/client.js';

test('usa el campo error cuando el backend no envía message', async () => {
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ error: 'Token requerido' }),
    {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    },
  );

  try {
    await assert.rejects(get('/protected'), /Token requerido/);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});
