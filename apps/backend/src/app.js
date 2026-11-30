const express = require('express');
const cors = require('cors');// permite que el frontend pueda llamar a esta API.
const helmet = require('helmet');// agrega cabeceras de seguridad HTTP.
const morgan = require('morgan');//muestra en consola cada peticion que lleg.

const env = require('./config/env'); 
const { errorHandler: manejadorErrores } = require('./middlewares/errorHandler');


//-------Rutas de cada modulo.-------
const rutasAuth = require('./routes/auth.routes');
const rutasVentas = require('./routes/sales.routes'); 
const rutasInventario = require('./routes/inventory.routes');
const rutasRecetas = require('./routes/recipes.routes');
const rutasCompras = require('./routes/purchases.routes');
const rutasCaja = require('./routes/cashRegister.routes');
const rutasPlanilla = require('./routes/payroll.routes');
const rutasSucursales = require('./routes/branches.routes');

const app = express();// Crea la aplicacion de Express.

// ---------- Middlewares globales----------
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true })); // solo acepta peticiones del frontend configurado
app.use(express.json({ limit: '1mb' })); // permite leer el JSON que manda el frontend en req.body
app.use(express.urlencoded({ extended: true })); // permite leer datos de formularios HTML
if (env.NODE_ENV !== 'test') app.use(morgan('dev')); // el log de peticiones no se muestra en pruebas

app.get('/api/health', (req, res) => {// Ruta simple para comprobar que la API esta viva.
  res.json({ success: true, service: 'Orígenes SV API', status: 'ok', timestamp: new Date().toISOString() });
});

// ---------- Rutas de la API (REST) ----------
app.use('/api/auth', rutasAuth);
app.use('/api/branches', rutasSucursales);
app.use('/api/sales', rutasVentas);
app.use('/api/inventory', rutasInventario);
app.use('/api/recipes', rutasRecetas);
app.use('/api/products', require('./routes/products.routes'));
app.use('/api/purchases', rutasCompras);
app.use('/api/cash-register', rutasCaja);
app.use('/api/payroll', rutasPlanilla);

// ---------- Si ninguna ruta coincidió, respondemos que no existe(404) ----------
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
});

// ---------- Manejo de errores ----------
app.use(manejadorErrores);


module.exports = app;
