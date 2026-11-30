module.exports = (sequelize, DataTypes) => {

  const Producto = sequelize.define('Producto', {
    id_producto: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nombre: { type: DataTypes.STRING(50), allowNull: false },
    descripcion: { type: DataTypes.STRING(200), allowNull: true },
    tipo_producto: {
      type: DataTypes.STRING(15),
      allowNull: false,
      validate: { isIn: [['ELABORADO', 'REVENTA']] },
    },
    precio: { type: DataTypes.DECIMAL(10, 2), allowNull: false, validate: { min: 0 } }, //iva
    disponible: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  }, {
    tableName: 'producto',
    schema: 'catalogo',
    scopes: {
      disponibles: { where: { disponible: true } },
      elaborados: { where: { tipo_producto: 'ELABORADO' } },
      reventa: { where: { tipo_producto: 'REVENTA' } },
    },
  });

  return { Producto };
};
