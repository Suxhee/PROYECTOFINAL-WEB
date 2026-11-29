const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const required = ['DB_HOST','DB_NAME','DB_USER','DB_PASSWORD','JWT_SECRET'];
const missing = required.filter(key => !process.env[key]);
if (missing.length) throw new Error(`Faltan variables en apps/backend/.env: ${missing.join(', ')}`);
if (process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres aleatorios.');
function integer(name, fallback, max) {
  const n = Number(process.env[name] || fallback);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`${name} inválido`);
  return n;
}
integer('DB_PORT',1433,65535);
module.exports = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: integer('PORT',3000,65535),
  CORS_ORIGIN: (process.env.CORS_ORIGIN || 'http://127.0.0.1:5173').split(',').map(x=>x.trim()).filter(Boolean),
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_SESSION_MINUTES: integer('JWT_SESSION_MINUTES',480,10080),
};
