
module.exports = (sequelize, DataTypes) => {
  
  const METODOS_PAGO_CAJA = ['EFECTIVO', 'TARJETA', 'DIGITAL'];

  //Columna calculada por la base de datos 
  const calculada = (type) => ({ type, allowNull: true, set() {  } });

  //Columna NVARCHAR que guarda un JSON
  const columnaJson = (nombre, largo, { allowNull }) => ({
    type: DataTypes.STRING(largo),
    allowNull,
    get() {
      const valor = this.getDataValue(nombre);
      return valor ? JSON.parse(valor) : null;
    },
    set(valor) {
      this.setDataValue(
        nombre,
        valor === null || valor === undefined
          ? null
          : (typeof valor === 'string' ? valor : JSON.stringify(valor))
      );
    },
  });

  //Pedido
  // El total lo calcula el trigger ventas.tr_detalle_pedido_total
  const Pedido = sequelize.define('Pedido', {
    id_pedido: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    tipo_pedido: {
      type: DataTypes.STRING(15),
      allowNull: false,
      validate: { isIn: [['LOCAL', 'DOMICILIO', 'LLEVAR']] },
    },
    estado: {
      type: DataTypes.STRING(15),
      allowNull: false,
      defaultValue: 'PENDIENTE',
      validate: { isIn: [['PENDIENTE', 'ENTREGADO', 'CANCELADO']] },
    },
    fecha: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    total: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0, validate: { min: 0 } },
    id_empleado: { type: DataTypes.INTEGER, allowNull: false },
    id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'pedido',
    schema: 'ventas',
    scopes: {
      pendientes: { where: { estado: 'PENDIENTE' } },
      entregados: { where: { estado: 'ENTREGADO' } },
    },
  });

  //DetallePedido
  const DetallePedido = sequelize.define('DetallePedido', {
    id_detalle: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    cantidad: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    precio_unitario: { type: DataTypes.DECIMAL(10, 2), allowNull: false, validate: { min: 0 } },
    sub_total: calculada(DataTypes.DECIMAL(14, 2)), // cantidad * precio_unitario
    id_pedido: { type: DataTypes.INTEGER, allowNull: false },
    id_producto: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'detalle_pedido',
    schema: 'ventas',
  });

  //FacturaPedido
  const FacturaPedido = sequelize.define('FacturaPedido', {
    id_factura_pedido: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha_emision: { type: DataTypes.DATEONLY, allowNull: false },
    sub_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0 } },
    iva: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0 } },
    total: calculada(DataTypes.DECIMAL(14, 2)),
    pagada: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // la actualiza el trigger de pagos
    tipo_documento: { type: DataTypes.STRING(3), allowNull: true, validate: { isIn: [['FCF', 'CCF']] } },
    correlativo: { type: DataTypes.STRING(30), allowNull: true },
    cliente_json: columnaJson('cliente_json', 1000, { allowNull: true }),
    clave_idempotencia: { type: DataTypes.STRING(64), allowNull: true },
    solicitud_hash: { type: DataTypes.STRING(64), allowNull: true },
    id_pedido: { type: DataTypes.INTEGER, allowNull: false },
    usuario_id: { type: DataTypes.INTEGER, allowNull: true },
  }, {
    tableName: 'factura_pedido',
    schema: 'ventas',
  });

  //Caja
  const Caja = sequelize.define('Caja', {
    id_caja: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    numero_caja: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    abierta: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    id_sucursal: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'caja',
    schema: 'caja',
  });

  // TurnoCaja
  const TurnoCaja = sequelize.define('TurnoCaja', {
    id_turno: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    id_empleado: { type: DataTypes.INTEGER, allowNull: false },
    id_caja: { type: DataTypes.INTEGER, allowNull: false },
    fecha_inicio: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    fecha_cierre: { type: DataTypes.DATE, allowNull: true }, // NULL = turno abierto
    monto_inicial: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0 } },
    monto_esperado: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
    monto_cierre: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
    diferencia: calculada(DataTypes.DECIMAL(14, 2)), // monto_cierre - monto_esperado
    cierre_json: columnaJson('cierre_json', 2000, { allowNull: true }),
  }, {
    tableName: 'turno_caja',
    schema: 'caja',
    scopes: { abiertos: { where: { fecha_cierre: null } } },
  });

  //PagoCaja
  const PagoCaja = sequelize.define('PagoCaja', {
    id_pago: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha_pago: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    metodo_pago: { type: DataTypes.STRING(15), allowNull: false, validate: { isIn: [METODOS_PAGO_CAJA] } },
    monto_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0.01 } },
    referencia: { type: DataTypes.STRING(100), allowNull: true },
    monto_recibido: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
    cambio: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
    id_turno: { type: DataTypes.INTEGER, allowNull: false },
    id_factura_pedido: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'pago_caja',
    schema: 'caja',
  });

  // MovimientoEfectivo
  const MovimientoEfectivo = sequelize.define('MovimientoEfectivo', {
    id_movimiento: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    tipo: { type: DataTypes.STRING(7), allowNull: false, validate: { isIn: [['ingreso', 'retiro']] } },
    monto: { type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0.01 } },
    concepto: { type: DataTypes.STRING(500), allowNull: false },
    id_turno: { type: DataTypes.INTEGER, allowNull: false },
    id_empleado: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'movimiento_efectivo',
    schema: 'caja',
  });

  //CuadreParcial
  const CuadreParcial = sequelize.define('CuadreParcial', {
    id_cuadre: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fecha: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    detalle_json: columnaJson('detalle_json', 3000, { allowNull: false }),
    nota: { type: DataTypes.STRING(300), allowNull: true },
    id_turno: { type: DataTypes.INTEGER, allowNull: false },
    usuario_id: { type: DataTypes.INTEGER, allowNull: false },
  }, {
    tableName: 'cuadre_parcial',
    schema: 'caja',
  });

  //RELACIONES
  Pedido.associate = (m) => {
    Pedido.belongsTo(m.Empleado, { foreignKey: 'id_empleado', as: 'empleado' });
    m.Empleado.hasMany(Pedido, { foreignKey: 'id_empleado', as: 'pedidos' });

    Pedido.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
    m.Sucursal.hasMany(Pedido, { foreignKey: 'id_sucursal', as: 'pedidos' });
  };

  DetallePedido.associate = (m) => {
    DetallePedido.belongsTo(Pedido, { foreignKey: 'id_pedido', as: 'pedido' });
    Pedido.hasMany(DetallePedido, { foreignKey: 'id_pedido', as: 'detalles', onDelete: 'CASCADE' });

    DetallePedido.belongsTo(m.Producto, { foreignKey: 'id_producto', as: 'producto' });
    m.Producto.hasMany(DetallePedido, { foreignKey: 'id_producto', as: 'ventas' });
  };

  FacturaPedido.associate = (m) => {
    FacturaPedido.belongsTo(Pedido, { foreignKey: 'id_pedido', as: 'pedido' });
    Pedido.hasOne(FacturaPedido, { foreignKey: 'id_pedido', as: 'factura' });

    FacturaPedido.belongsTo(m.Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
    m.Usuario.hasMany(FacturaPedido, { foreignKey: 'usuario_id', as: 'facturasEmitidas' });
  };

  Caja.associate = (m) => {
    Caja.belongsTo(m.Sucursal, { foreignKey: 'id_sucursal', as: 'sucursal' });
    m.Sucursal.hasMany(Caja, { foreignKey: 'id_sucursal', as: 'cajas' });
  };

  TurnoCaja.associate = (m) => {
    TurnoCaja.belongsTo(m.Empleado, { foreignKey: 'id_empleado', as: 'cajero' });
    m.Empleado.hasMany(TurnoCaja, { foreignKey: 'id_empleado', as: 'turnos' });

    TurnoCaja.belongsTo(Caja, { foreignKey: 'id_caja', as: 'caja' });
    Caja.hasMany(TurnoCaja, { foreignKey: 'id_caja', as: 'turnos' });
  };

  PagoCaja.associate = () => {
    PagoCaja.belongsTo(TurnoCaja, { foreignKey: 'id_turno', as: 'turno' });
    TurnoCaja.hasMany(PagoCaja, { foreignKey: 'id_turno', as: 'pagos' });

    PagoCaja.belongsTo(FacturaPedido, { foreignKey: 'id_factura_pedido', as: 'factura' });
    FacturaPedido.hasMany(PagoCaja, { foreignKey: 'id_factura_pedido', as: 'pagos' });
  };

  MovimientoEfectivo.associate = (m) => {
    MovimientoEfectivo.belongsTo(TurnoCaja, { foreignKey: 'id_turno', as: 'turno' });
    TurnoCaja.hasMany(MovimientoEfectivo, { foreignKey: 'id_turno', as: 'movimientosEfectivo' });

    MovimientoEfectivo.belongsTo(m.Empleado, { foreignKey: 'id_empleado', as: 'empleado' });
    m.Empleado.hasMany(MovimientoEfectivo, { foreignKey: 'id_empleado', as: 'movimientosEfectivo' });
  };

  CuadreParcial.associate = (m) => {
    CuadreParcial.belongsTo(TurnoCaja, { foreignKey: 'id_turno', as: 'turno' });
    TurnoCaja.hasMany(CuadreParcial, { foreignKey: 'id_turno', as: 'cuadresParciales' });

    CuadreParcial.belongsTo(m.Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
    m.Usuario.hasMany(CuadreParcial, { foreignKey: 'usuario_id', as: 'cuadresRegistrados' });
  };

  return {
    Pedido,
    DetallePedido,
    FacturaPedido,
    Caja,
    TurnoCaja,
    PagoCaja,
    MovimientoEfectivo,
    CuadreParcial,
  };
};
