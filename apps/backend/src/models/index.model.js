const { Sequelize, DataTypes } = require('sequelize');

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 1433,
    dialect: 'mssql',
    dialectOptions: {
      options: {
        encrypt: process.env.DB_ENCRYPT !== 'false',
        trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
        requestTimeout: 30000,
      },
    },
    pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
    logging: process.env.DB_LOGGING === 'true' ? console.log : false,
    define: {
      timestamps: false,      // las tablas no tienen createdAt / updatedAt
      freezeTableName: true,  
      hasTrigger: true, //tablas con triggers
    },
  }
);

const definiciones = [
  require('./user.model'),       // Sucursal, Usuario, Sesion
  require('./product.model'),    // Producto
  require('./recipe.model'),     // Receta, DetalleReceta
  require('./inventory.model'),  // Insumo, SucursalInsumo, Merma, Movimiento
  require('./sales.model'),      // Pedido, DetallePedido, FacturaPedido, Caja, TurnoCaja, PagoCaja, CuadreParcial
  require('./purchase.model'),   // Proveedor, CompraInventario, DetalleCompra, FacturaCompra, PagoProveedor
  require('./employee.model'),   // CargoEmpleado, Empleado, AsignacionSucursal y nomina
];

const models = Object.assign({}, ...definiciones.map((definir) => definir(sequelize, DataTypes)));

// Las relaciones se crean cuando ya existen todos los modelos
Object.values(models).forEach((modelo) => {
  if (typeof modelo.associate === 'function') modelo.associate(models);
});

// Verificar que haya conexion con la base de datos.
async function conectar() {
  await sequelize.authenticate();
  return sequelize;
}

module.exports = { sequelize, Sequelize, conectar, ...models };
