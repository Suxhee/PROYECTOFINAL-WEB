module.exports = (sequelize, DataTypes) => {

  const MOTIVOS_MERMA = ['VENCIMIENTO', 'DERRAME', 'PREPARACION', 'DANADO', 'DIFERENCIA'];

  //Insumo
  const Insumo = sequelize.define('Insumo', {
    id_insumo: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nombre: { type: DataTypes.STRING(100), allowNull: false },
    marca: { type: DataTypes.STRING(50), allowNull: true },
    cant_unidad: { type: DataTypes.DECIMAL(10, 2), allowNull: false, validate: { min: 0.01 } },
    unidad_medida: {
      type: DataTypes.STRING(10),
      allowNull: false,
      validate: { isIn: [['g', 'kg', 'ml', 'l', 'oz', 'lb', 'unidad']] },
    },
    precio_unitario: { type: DataTypes.DECIMAL(10, 2), allowNull: false, validate: { min: 0 } },
    tipo_insumo: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: { isIn: [['INSUMO', 'REVENTA']] },
    },
    activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  }, {
    tableName: 'insumo',
    schema: 'catalogo',
    scopes: { activos: { where: { activo: true } } },
  });

  //SucursalInsumo
  const SucursalInsumo = sequelize.define('SucursalInsumo', {
    id_sucursal_insumo: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    stock_actual: { type: DataTypes.DECIMAL(14, 3), allowNull: false, defaultValue: 0, validate: { min: 0 } },
    stock_minimo: { type: DataTypes.DECIMAL(14, 3), allowNull: false, defaultValue: 0, validate: { min: 0 } },
    id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
    id_insumo: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'sucursal_insumo',
    schema: 'inventario',
  });

  //Merma
  const Merma = sequelize.define('Merma', {
    id_merma: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    cantidad: { type: DataTypes.DECIMAL(14, 3), allowNull: false, validate: { min: 0.001 } },
    motivo: { type: DataTypes.STRING(30), allowNull: false, validate: { isIn: [MOTIVOS_MERMA] } },
    nota: { type: DataTypes.STRING(300), allowNull: true },
    fecha: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
    id_insumo: { type: DataTypes.INTEGER, allowNull: false },
    usuario_id: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'merma',
    schema: 'inventario',
  });

  //Movimiento
  const Movimiento = sequelize.define('Movimiento', {
    id_movimiento: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    cantidad: {
      type: DataTypes.DECIMAL(14, 3),
      allowNull: false,
      validate: {
        noEsCero(valor) {
          if (Number(valor) === 0) throw new Error('La cantidad del movimiento no puede ser cero.');
        },
      },
    },
    motivo: { type: DataTypes.STRING(30), allowNull: false }, 
    referencia: { type: DataTypes.STRING(60), allowNull: true }, 
    fecha: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
    id_insumo: { type: DataTypes.INTEGER, allowNull: false },
    usuario_id: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'movimiento',
    schema: 'inventario',
  });

  //RELACIONES
  SucursalInsumo.associate = (m) => {
    SucursalInsumo.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
    m.Sucursal.hasMany(SucursalInsumo, { foreignKey: 'id_sucursal', as: 'inventario' });

    SucursalInsumo.belongsTo(Insumo, { foreignKey: 'id_insumo', as: 'insumo' });
    Insumo.hasMany(SucursalInsumo, { foreignKey: 'id_insumo', as: 'existencias' });
  };

  Merma.associate = (m) => {
    Merma.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
    m.Sucursal.hasMany(Merma, { foreignKey: 'id_sucursal', as: 'mermas' });

    Merma.belongsTo(Insumo, { foreignKey: 'id_insumo', as: 'insumo' });
    Insumo.hasMany(Merma, { foreignKey: 'id_insumo', as: 'mermas' });

    Merma.belongsTo(m.Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
    m.Usuario.hasMany(Merma, { foreignKey: 'usuario_id', as: 'mermasRegistradas' });
  };

  Movimiento.associate = (m) => {
    Movimiento.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
    m.Sucursal.hasMany(Movimiento, { foreignKey: 'id_sucursal', as: 'movimientos' });

    Movimiento.belongsTo(Insumo, { foreignKey: 'id_insumo', as: 'insumo' });
    Insumo.hasMany(Movimiento, { foreignKey: 'id_insumo', as: 'movimientos' });

    Movimiento.belongsTo(m.Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
    m.Usuario.hasMany(Movimiento, { foreignKey: 'usuario_id', as: 'movimientosRegistrados' });
  };

  return { Insumo, SucursalInsumo, Merma, Movimiento };
};
