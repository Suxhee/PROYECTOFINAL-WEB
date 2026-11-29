module.exports = (sequelize, DataTypes) => {

  //CargoEmpleado
  const CargoEmpleado = sequelize.define('CargoEmpleado', {
    id_cargo: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nombre_cargo: { type: DataTypes.STRING(20), allowNull: false },
    descripcion: { type: DataTypes.STRING(200), allowNull: true },
  }, {
    tableName: 'cargo_empleado',
    schema: 'rrhh',
  });

  //Empleado
  const Empleado = sequelize.define('Empleado', {
    id_empleado: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nombre: { type: DataTypes.STRING(150), allowNull: false },
    dui: { type: DataTypes.STRING(20), allowNull: false, validate: { is: /^[0-9]{8}-[0-9]$/ } },
    correo: { type: DataTypes.STRING(100), allowNull: false, validate: { isEmail: true } },
    telefono: { type: DataTypes.STRING(20), allowNull: true },
    fecha_ingreso: { type: DataTypes.DATEONLY, allowNull: true },
    fecha_nacimiento: { type: DataTypes.DATEONLY, allowNull: true },
    activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    salario_mensual: { type: DataTypes.DECIMAL(12, 2), allowNull: true, validate: { min: 0.01 } },
    numero_isss: { type: DataTypes.STRING(30), allowNull: true },
    numero_afp: { type: DataTypes.STRING(30), allowNull: true },
    id_cargo: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'empleado',
    schema: 'rrhh',
    scopes: { activos: { where: { activo: true } } },
  });

  // AsignacionSucursal
  const AsignacionSucursal = sequelize.define('AsignacionSucursal', {
    id_asignacion: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha_asignacion: { type: DataTypes.DATEONLY, allowNull: false },
    fecha_fin: { type: DataTypes.DATEONLY, allowNull: true },
    activa: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
    id_empleado: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'asignacion_sucursal',
    schema: 'rrhh',
    scopes: { activas: { where: { activa: true } } },
  });
  // Un empleado tiene una sola asignacion activa
  // Para abrir un turno de caja debe tener una asignacion activa en esa sucursal

  //PeriodoPago
  const PeriodoPago = sequelize.define('PeriodoPago', {
    id_periodo: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha_inicio: { type: DataTypes.DATEONLY, allowNull: false },
    fecha_fin: { type: DataTypes.DATEONLY, allowNull: false },
    fecha_pago: { type: DataTypes.DATEONLY, allowNull: false },
    estado: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: { isIn: [['PENDIENTE', 'PAGADO', 'CANCELADO']] },
    },
  }, {
    tableName: 'periodo_pago',
    schema: 'nomina',
  });

  // ConfiguracionDeduccion
  const ConfiguracionDeduccion = sequelize.define('ConfiguracionDeduccion', {
    id_configuracion: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nombre: { type: DataTypes.STRING(50), allowNull: false }, // ISSS, AFP, RENTA...
    porcentaje: { type: DataTypes.DECIMAL(5, 2), allowNull: false, validate: { min: 0, max: 100 } },
    limite_base: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0, validate: { min: 0 } },
    fecha_inicio: { type: DataTypes.DATEONLY, allowNull: false },
    fecha_fin: { type: DataTypes.DATEONLY, allowNull: true },
    activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  }, {
    tableName: 'configuracion_deduccion',
    schema: 'nomina',
    scopes: { activas: { where: { activo: true } } },
  });

  // Planilla
  const Planilla = sequelize.define('Planilla', {
    id_planilla: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha_generacion: { type: DataTypes.DATEONLY, allowNull: false },
    total_bruto: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    total_deducciones: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    total_neto: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    estado: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: { isIn: [['BORRADOR', 'GENERADA', 'PAGADA', 'ANULADA']] },
    },
    id_periodo: { type: DataTypes.INTEGER, allowNull: false },
    sucursal_id: { type: DataTypes.INTEGER, allowNull: true },
  }, {
    tableName: 'planilla',
    schema: 'nomina',
  });

  //DetallePlanilla
  const DetallePlanilla = sequelize.define('DetallePlanilla', {
    id_detalle_planilla: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    salario_bruto: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    salario_neto: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    total_deducciones: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    isss: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    afp: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    renta: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    base_gravada: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    nombre_snapshot: { type: DataTypes.STRING(150), allowNull: true }, // nombre del empleado al generar
    regla_version: { type: DataTypes.STRING(60), allowNull: true },    // configuraciones aplicadas
    id_planilla: { type: DataTypes.INTEGER, allowNull: false },
    id_empleado: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'detalle_planilla',
    schema: 'nomina',
  });

  //DetalleDeduccion
  const DetalleDeduccion = sequelize.define('DetalleDeduccion', {
    id_deduccion: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    concepto: { type: DataTypes.STRING(200), allowNull: false },
    base_calculo: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    porcentaje: { type: DataTypes.DECIMAL(5, 2), allowNull: false, validate: { min: 0, max: 100 } },
    monto_deduccion: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    id_configuracion: { type: DataTypes.INTEGER, allowNull: false },
    id_detalle_planilla: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'detalle_deduccion',
    schema: 'nomina',
  });

  //RELACIONES
  Empleado.associate = () => {
    Empleado.belongsTo(CargoEmpleado, { foreignKey: 'id_cargo', as: 'cargo' });
    CargoEmpleado.hasMany(Empleado, { foreignKey: 'id_cargo', as: 'empleados' });
  };

  AsignacionSucursal.associate = (m) => {
    AsignacionSucursal.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
    m.Sucursal.hasMany(AsignacionSucursal, { foreignKey: 'id_sucursal', as: 'asignaciones' });

    AsignacionSucursal.belongsTo(Empleado, { foreignKey: 'id_empleado', as: 'empleado' });
    Empleado.hasMany(AsignacionSucursal, { foreignKey: 'id_empleado', as: 'asignaciones' });
  };

  Planilla.associate = (m) => {
    Planilla.belongsTo(PeriodoPago, { foreignKey: 'id_periodo', as: 'periodo' });
    PeriodoPago.hasMany(Planilla, { foreignKey: 'id_periodo', as: 'planillas' });

    Planilla.belongsTo(m.Sucursal, { foreignKey: 'sucursal_id', as: 'sucursal' });
    m.Sucursal.hasMany(Planilla, { foreignKey: 'sucursal_id', as: 'planillas' });
  };

  DetallePlanilla.associate = () => {
    DetallePlanilla.belongsTo(Planilla, { foreignKey: 'id_planilla', as: 'planilla' });
    Planilla.hasMany(DetallePlanilla, { foreignKey: 'id_planilla', as: 'detalles' });

    DetallePlanilla.belongsTo(Empleado, { foreignKey: 'id_empleado', as: 'empleado' });
    Empleado.hasMany(DetallePlanilla, { foreignKey: 'id_empleado', as: 'pagosDeNomina' });
  };

  DetalleDeduccion.associate = () => {
    DetalleDeduccion.belongsTo(ConfiguracionDeduccion, { foreignKey: 'id_configuracion', as: 'configuracion' });
    ConfiguracionDeduccion.hasMany(DetalleDeduccion, { foreignKey: 'id_configuracion', as: 'aplicaciones' });

    DetalleDeduccion.belongsTo(DetallePlanilla, { foreignKey: 'id_detalle_planilla', as: 'detallePlanilla' });
    DetallePlanilla.hasMany(DetalleDeduccion, {
      foreignKey: 'id_detalle_planilla', as: 'deducciones', onDelete: 'CASCADE',
    });
  };

  return {
    CargoEmpleado, Empleado, AsignacionSucursal,
    PeriodoPago, ConfiguracionDeduccion, Planilla, DetallePlanilla, DetalleDeduccion,
  };
};
