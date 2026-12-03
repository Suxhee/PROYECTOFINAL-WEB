module.exports = (sequelize, DataTypes) => {
  
  const METODOS_PAGO_PROVEEDOR = ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'CHEQUE','DIGITAL'];

  // Columna calculada por la base de datos 
  const calculada = (type) => ({ type, allowNull: true, set() { /* la calcula SQL Server */ } });

  //Proveedor
  const Proveedor = sequelize.define('Proveedor', {
    id_proveedor: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    compania: { type: DataTypes.STRING(50), allowNull: false, field: 'compañia' }, 
    nombre_contacto: { type: DataTypes.STRING(50), allowNull: false },
    correo: { type: DataTypes.STRING(50), allowNull: false, validate: { isEmail: true } },
    numero_telefonico: { type: DataTypes.STRING(20), allowNull: true },
    direccion: { type: DataTypes.STRING(100), allowNull: true },
    activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  }, {
    tableName: 'proveedor',
    schema: 'compras',
    scopes: { activos: { where: { activo: true } } },
  });

  //CompraInventario
  const CompraInventario = sequelize.define('CompraInventario', {
    id_compra_inventario: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha_compra: { type: DataTypes.DATEONLY, allowNull: false },
    estado: {
      type: DataTypes.STRING(15),
      allowNull: false,
      defaultValue: 'PENDIENTE',
      validate: { isIn: [['PENDIENTE', 'REGISTRADA']] },
    },
    subtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0 } },
    iva: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0 } },
    total: calculada(DataTypes.DECIMAL(14, 2)), // subtotal + iva
    numero_factura: { type: DataTypes.STRING(50), allowNull: true },
    tipo_documento: { type: DataTypes.STRING(10), allowNull: true },
    categoria: { type: DataTypes.STRING(10), allowNull: true },
    credito: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    justificacion: { type: DataTypes.STRING(500), allowNull: true },
    id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
    id_proveedor: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'compra_inventario',
    schema: 'compras',
    scopes: { pendientes: { where: { estado: 'PENDIENTE' } } },
  });

  //DetalleCompra
  // Stock que entra = cantidad_paquete * unidades_paquete * insumo.cant_unidad
  const DetalleCompra = sequelize.define('DetalleCompra', {
    id_detalle_compra: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    cantidad_paquete: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    costo_paquete: { type: DataTypes.DECIMAL(10, 2), allowNull: false, validate: { min: 0 } },
    unidades_paquete: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    subtotal: calculada(DataTypes.DECIMAL(14, 2)), // cantidad_paquete * costo_paquete
    id_compra_inventario: { type: DataTypes.INTEGER, allowNull: false },
    id_insumo: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'detalle_compra',
    schema: 'compras',
  });

  //FacturaCompra
  const FacturaCompra = sequelize.define('FacturaCompra', {
    id_factura: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0 } },
    fecha_emision: { type: DataTypes.DATEONLY, allowNull: false },
    fecha_limite: { type: DataTypes.DATEONLY, allowNull: true },
    pagada: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // la actualiza el trigger de pagos
    id_compra_inventario: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'factura_compra',
    schema: 'compras',
  });

  //PagoProveedor
  const PagoProveedor = sequelize.define('PagoProveedor', {
    id_pago: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha_pago: { type: DataTypes.DATEONLY, allowNull: false },
    monto: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0.01 } },
    metodo_pago: {
      type: DataTypes.STRING(15),
      allowNull: false,
      validate: { isIn: [METODOS_PAGO_PROVEEDOR] },
    },
    id_factura: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'pago_proveedor',
    schema: 'compras',
  });

  // RELACIONES
  CompraInventario.associate = (m) => {
    CompraInventario.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
    m.Sucursal.hasMany(CompraInventario, { foreignKey: 'id_sucursal', as: 'compras' });

    CompraInventario.belongsTo(Proveedor, { foreignKey: 'id_proveedor', as: 'proveedor' });
    Proveedor.hasMany(CompraInventario, { foreignKey: 'id_proveedor', as: 'compras' });
  };

  DetalleCompra.associate = (m) => {
    DetalleCompra.belongsTo(CompraInventario, { foreignKey: 'id_compra_inventario', as: 'compra' });
    CompraInventario.hasMany(DetalleCompra, {
      foreignKey: 'id_compra_inventario', as: 'detalles', onDelete: 'CASCADE',
    });

    DetalleCompra.belongsTo(m.Insumo, { foreignKey: 'id_insumo', as: 'insumo' });
    m.Insumo.hasMany(DetalleCompra, { foreignKey: 'id_insumo', as: 'compras' });
  };

  FacturaCompra.associate = () => {
    FacturaCompra.belongsTo(CompraInventario, { foreignKey: 'id_compra_inventario', as: 'compra' });
    CompraInventario.hasOne(FacturaCompra, { foreignKey: 'id_compra_inventario', as: 'factura' });
  };

  PagoProveedor.associate = () => {
    PagoProveedor.belongsTo(FacturaCompra, { foreignKey: 'id_factura', as: 'factura' });
    FacturaCompra.hasMany(PagoProveedor, { foreignKey: 'id_factura', as: 'pagos' });
  };

  return { Proveedor, CompraInventario, DetalleCompra, FacturaCompra, PagoProveedor };
};
