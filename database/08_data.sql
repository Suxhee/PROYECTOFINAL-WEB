-- SOLO desarrollo local. Ejecutar después de instalar los siete scripts SQL.
-- Ejecutar después de npm run setup y seleccionar la base local en SSMS.
-- Inicia sesión con admin@origenes.test / 123; este script no crea cuentas.
-- No ejecutar en producción ni en una base compartida o con usuarios reales.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> 'origenes_sv' AND DB_NAME() NOT LIKE 'OrigenesSV[_]%'
    THROW 51000, 'Selecciona la base local de Origenes SV.', 1;
IF OBJECT_ID('seguridad.sp_crear_usuario','P') IS NULL
    THROW 51000, 'Instala primero los scripts de la base de datos.', 1;
IF EXISTS (SELECT 1 FROM seguridad.usuario WHERE correo NOT LIKE '%@origenes.test')
    THROW 51000, 'La base contiene cuentas fuera del entorno de demostracion.', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @sucursal INT, @usuario INT;
    SELECT @usuario=id_usuario,@sucursal=id_sucursal
    FROM seguridad.usuario
    WHERE correo='admin@origenes.test' AND rol='ADMIN' AND activo=1;
    IF @usuario IS NULL OR @sucursal IS NULL
        THROW 51000, 'Ejecuta npm run setup y usa su cuenta ADMIN local antes de cargar el catálogo.', 1;
    IF NOT EXISTS (SELECT 1 FROM catalogo.sucursal WHERE id_sucursal=@sucursal AND activa=1)
        THROW 51000, 'La sucursal del administrador demo no esta activa.', 1;

    DECLARE @cafe INT, @leche INT, @galleta INT, @producto_cafe INT, @producto_galleta INT, @receta INT;
    IF NOT EXISTS (SELECT 1 FROM catalogo.insumo WHERE nombre='Cafe de origen demo')
        INSERT INTO catalogo.insumo (nombre,cant_unidad,unidad_medida,precio_unitario,tipo_insumo)
        VALUES ('Cafe de origen demo',1,'g',0.01,'INSUMO');
    SELECT @cafe=id_insumo FROM catalogo.insumo WHERE nombre='Cafe de origen demo';
    IF NOT EXISTS (SELECT 1 FROM catalogo.insumo WHERE nombre='Leche demo')
        INSERT INTO catalogo.insumo (nombre,cant_unidad,unidad_medida,precio_unitario,tipo_insumo)
        VALUES ('Leche demo',1,'ml',0.01,'INSUMO');
    SELECT @leche=id_insumo FROM catalogo.insumo WHERE nombre='Leche demo';
    IF NOT EXISTS (SELECT 1 FROM catalogo.insumo WHERE nombre='Galleta empacada demo')
        INSERT INTO catalogo.insumo (nombre,cant_unidad,unidad_medida,precio_unitario,tipo_insumo)
        VALUES ('Galleta empacada demo',1,'unidad',0.35,'REVENTA');
    SELECT @galleta=id_insumo FROM catalogo.insumo WHERE nombre='Galleta empacada demo';

    IF NOT EXISTS (SELECT 1 FROM inventario.sucursal_insumo WHERE id_sucursal=@sucursal AND id_insumo=@cafe)
        INSERT INTO inventario.sucursal_insumo (stock_actual,stock_minimo,id_sucursal,id_insumo)
        VALUES (5000,500,@sucursal,@cafe);
    IF NOT EXISTS (SELECT 1 FROM inventario.sucursal_insumo WHERE id_sucursal=@sucursal AND id_insumo=@leche)
        INSERT INTO inventario.sucursal_insumo (stock_actual,stock_minimo,id_sucursal,id_insumo)
        VALUES (20000,2000,@sucursal,@leche);
    IF NOT EXISTS (SELECT 1 FROM inventario.sucursal_insumo WHERE id_sucursal=@sucursal AND id_insumo=@galleta)
        INSERT INTO inventario.sucursal_insumo (stock_actual,stock_minimo,id_sucursal,id_insumo)
        VALUES (30,5,@sucursal,@galleta);
    IF NOT EXISTS (SELECT 1 FROM catalogo.producto WHERE nombre='Cafe de origen demo')
        INSERT INTO catalogo.producto (nombre,tipo_producto,precio,disponible,categoria)
        VALUES ('Cafe de origen demo','ELABORADO',3.39,1,'Cafés');
    SELECT @producto_cafe=id_producto FROM catalogo.producto WHERE nombre='Cafe de origen demo';
    IF NOT EXISTS (SELECT 1 FROM catalogo.producto WHERE nombre='Galleta empacada demo')
        INSERT INTO catalogo.producto (nombre,tipo_producto,precio,disponible,categoria,id_insumo_reventa)
        VALUES ('Galleta empacada demo','REVENTA',1.13,1,'Empacados',@galleta);
    SELECT @producto_galleta=id_producto FROM catalogo.producto WHERE nombre='Galleta empacada demo';

    IF NOT EXISTS (SELECT 1 FROM catalogo.receta WHERE id_producto=@producto_cafe)
        INSERT INTO catalogo.receta (id_producto,receta_disponible) VALUES (@producto_cafe,1);
    SELECT @receta=id_receta FROM catalogo.receta WHERE id_producto=@producto_cafe;
    IF NOT EXISTS (SELECT 1 FROM catalogo.detalle_receta WHERE id_receta=@receta AND id_insumo=@cafe)
        INSERT INTO catalogo.detalle_receta (cantidad_insumo,id_receta,id_insumo) VALUES (18,@receta,@cafe);
    IF NOT EXISTS (SELECT 1 FROM catalogo.detalle_receta WHERE id_receta=@receta AND id_insumo=@leche)
        INSERT INTO catalogo.detalle_receta (cantidad_insumo,id_receta,id_insumo) VALUES (180,@receta,@leche);

    IF NOT EXISTS (SELECT 1 FROM compras.proveedor WHERE correo='proveedor-demo@origenes.test')
        INSERT INTO compras.proveedor ([compañia],nombre_contacto,correo,numero_telefonico,direccion)
        VALUES ('Proveedor Demo SV','Contacto demo','proveedor-demo@origenes.test','70000000','San Salvador');

    IF NOT EXISTS (SELECT 1 FROM nomina.configuracion_deduccion WHERE nombre='ISSS Demo' AND fecha_inicio=DATEFROMPARTS(YEAR(GETDATE()),1,1))
        INSERT INTO nomina.configuracion_deduccion (nombre,porcentaje,limite_base,fecha_inicio,activo)
        VALUES ('ISSS Demo',3,0,DATEFROMPARTS(YEAR(GETDATE()),1,1),1);
    IF NOT EXISTS (SELECT 1 FROM nomina.configuracion_deduccion WHERE nombre='AFP Demo' AND fecha_inicio=DATEFROMPARTS(YEAR(GETDATE()),1,1))
        INSERT INTO nomina.configuracion_deduccion (nombre,porcentaje,limite_base,fecha_inicio,activo)
        VALUES ('AFP Demo',7.25,0,DATEFROMPARTS(YEAR(GETDATE()),1,1),1);
    IF NOT EXISTS (SELECT 1 FROM nomina.configuracion_deduccion WHERE nombre='RENTA Demo' AND fecha_inicio=DATEFROMPARTS(YEAR(GETDATE()),1,1))
        INSERT INTO nomina.configuracion_deduccion (nombre,porcentaje,limite_base,fecha_inicio,activo)
        VALUES ('RENTA Demo',10,0,DATEFROMPARTS(YEAR(GETDATE()),1,1),1);

    INSERT INTO inventario.movimiento (cantidad,motivo,referencia,fecha,id_sucursal,id_insumo,usuario_id)
    SELECT si.stock_actual,'AJUSTE','SEED-LOCAL',SYSDATETIME(),si.id_sucursal,si.id_insumo,@usuario
    FROM inventario.sucursal_insumo si
    WHERE si.id_sucursal=@sucursal AND si.id_insumo IN (@cafe,@leche,@galleta)
      AND NOT EXISTS (SELECT 1 FROM inventario.movimiento m WHERE m.referencia='SEED-LOCAL' AND m.id_sucursal=si.id_sucursal AND m.id_insumo=si.id_insumo);
    COMMIT TRANSACTION;
    PRINT 'Catalogo de demostracion cargado correctamente.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;