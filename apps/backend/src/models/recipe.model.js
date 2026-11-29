module.exports = (sequelize, DataTypes) => {

  //Receta
  const Receta = sequelize.define('Receta', {
    id_receta: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    receta_disponible: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    id_producto: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'receta',
    schema: 'catalogo',
    scopes: { disponibles: { where: { receta_disponible: true } } },
  });

  //DetalleReceta
  const DetalleReceta = sequelize.define('DetalleReceta', {
    id_detalle: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    cantidad_insumo: { type: DataTypes.DECIMAL(14, 3), allowNull: false, validate: { min: 0.001 } },
    id_receta: { type: DataTypes.INTEGER, allowNull: false },
    id_insumo: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'detalle_receta',
    schema: 'catalogo',
  });

  //RELACIONES
  Receta.associate = (m) => {
    Receta.belongsTo(m.Producto, { foreignKey: 'id_producto', as: 'producto' });
    m.Producto.hasMany(Receta, { foreignKey: 'id_producto', as: 'recetas' });
  };

  DetalleReceta.associate = (m) => {
    DetalleReceta.belongsTo(Receta, { foreignKey: 'id_receta', as: 'receta' });
    Receta.hasMany(DetalleReceta, { foreignKey: 'id_receta', as: 'detalles', onDelete: 'CASCADE' });

    DetalleReceta.belongsTo(m.Insumo, { foreignKey: 'id_insumo', as: 'insumo' });
    m.Insumo.hasMany(DetalleReceta, { foreignKey: 'id_insumo', as: 'usosEnRecetas' });
  };

  return { Receta, DetalleReceta };
};
