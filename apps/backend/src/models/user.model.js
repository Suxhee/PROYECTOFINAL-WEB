module.exports = (sequelize, DataTypes) => {

    const ROLES = ['ADMIN', 'GERENTE', 'CAJERO', 'BODEGA', 'COMPRAS', 'RRHH'];
  
    //Sucursal
    const Sucursal = sequelize.define('Sucursal', {
      id_sucursal: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      nombre: { type: DataTypes.STRING(50), allowNull: false },
      direccion: { type: DataTypes.STRING(200), allowNull: true },
      departamento: { type: DataTypes.STRING(20), allowNull: false },
      telefono: { type: DataTypes.STRING(20), allowNull: true },
      correo: { type: DataTypes.STRING(100), allowNull: false, validate: { isEmail: true } },
      activa: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    }, {
      tableName: 'sucursal',
      schema: 'catalogo',
      scopes: { activas: { where: { activa: true } } },
    });
  
    // Usuario
    //La aplicacion debe validar el login con el procedimiento seguridad.sp_obtener_credencial
    //'conPassword' existe solo por si de verdad se necesita leerlo. (recuperacion)
    const Usuario = sequelize.define('Usuario', {
      id_usuario: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      correo: { type: DataTypes.STRING(150), allowNull: false, validate: { isEmail: true } },
      password_hash: { type: DataTypes.STRING(255), allowNull: false },
      rol: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [ROLES] } },
      activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      debe_cambiar_password: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
      id_empleado: { type: DataTypes.INTEGER, allowNull: false },
    }, {
      tableName: 'usuario',
      schema: 'seguridad',
      defaultScope: { attributes: { exclude: ['password_hash'] } },
      scopes: { conPassword: {} },
    });
  
    //Sesion
    // token_hash es el SHA-256 (64 caracteres hex) del token, nunca el token.
    const Sesion = sequelize.define('Sesion', {
      id_sesion: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      token_hash: { type: DataTypes.STRING(64), allowNull: false },
      expira: { type: DataTypes.DATE, allowNull: false },
      id_usuario: { type: DataTypes.INTEGER, allowNull: false },
    }, {
      tableName: 'sesion',
      schema: 'seguridad',
    });
  
    //RELACIONES
    Usuario.associate = (m) => {
      Usuario.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
      m.Sucursal.hasMany(Usuario, { foreignKey: 'id_sucursal', as: 'usuarios' });
  
      Usuario.belongsTo(m.Empleado, { foreignKey: 'id_empleado', as: 'empleado' });
      m.Empleado.hasOne(Usuario, { foreignKey: 'id_empleado', as: 'usuario' });
    };
  
    Sesion.associate = (m) => {
      Sesion.belongsTo(m.Usuario, { foreignKey: 'id_usuario', as: 'usuario' });
      m.Usuario.hasMany(Sesion, { foreignKey: 'id_usuario', as: 'sesiones' });
    };
  
    return { Sucursal, Usuario, Sesion };
  };