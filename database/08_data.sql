SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @sucursales_demo TABLE
    (
        id_sucursal INT NULL,
        nombre VARCHAR(50) NOT NULL,
        direccion VARCHAR(200) NOT NULL,
        departamento VARCHAR(20) NOT NULL,
        correo VARCHAR(100) NOT NULL
    );

    INSERT INTO @sucursales_demo (nombre, direccion, departamento, correo)
    VALUES
        ('Sucursal Multiplaza', 'Centro Comercial Multiplaza, Antiguo Cuscatlan', 'La Libertad', 'multiplaza@origenes.test'),
        ('Sucursal Metrocentro', 'Centro Comercial Metrocentro, San Salvador', 'San Salvador', 'metrocentro@origenes.test'),
        ('Sucursal Galerias', 'Centro Comercial Galerias, San Salvador', 'San Salvador', 'galerias@origenes.test');

    IF EXISTS
    (
        SELECT 1
        FROM @sucursales_demo demo
        JOIN catalogo.sucursal existente
            ON existente.nombre = demo.nombre OR existente.correo = demo.correo
        WHERE existente.nombre <> demo.nombre OR existente.correo <> demo.correo
    )
        THROW 51000, 'Una sucursal demo comparte nombre o correo con otra sucursal existente.', 1;

    INSERT INTO catalogo.sucursal (nombre, direccion, departamento, correo)
    SELECT demo.nombre, demo.direccion, demo.departamento, demo.correo
    FROM @sucursales_demo demo
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM catalogo.sucursal existente
        WHERE existente.correo = demo.correo
    );

    UPDATE demo
    SET id_sucursal = sucursal.id_sucursal
    FROM @sucursales_demo demo
    JOIN catalogo.sucursal sucursal ON sucursal.correo = demo.correo;

    IF EXISTS (SELECT 1 FROM @sucursales_demo WHERE id_sucursal IS NULL)
        THROW 51000, 'No se pudieron resolver las sucursales demo creadas.', 1;

    INSERT INTO caja.caja (numero_caja, abierta, id_sucursal)
    SELECT numeros.numero_caja, 1, demo.id_sucursal
    FROM @sucursales_demo demo
    CROSS JOIN (VALUES (1), (2)) numeros(numero_caja)
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM caja.caja existente
        WHERE existente.id_sucursal = demo.id_sucursal
          AND existente.numero_caja = numeros.numero_caja
    );

    -- Solo consulta un usuario existente para registrar el movimiento; nunca crea usuarios.
    DECLARE @sucursal INT, @usuario INT;
    SELECT TOP (1)
        @usuario = id_usuario,
        @sucursal = id_sucursal
    FROM seguridad.usuario
    WHERE correo = 'admin@origenes.test';

    IF @sucursal IS NULL
        SELECT TOP (1) @sucursal = id_sucursal FROM catalogo.sucursal;

    DECLARE @cafe INT, @leche INT, @galleta INT, @producto_cafe INT, @producto_galleta INT, @receta INT;

    IF NOT EXISTS (SELECT 1 FROM catalogo.insumo WHERE nombre = 'Cafe de origen demo')
        INSERT INTO catalogo.insumo (nombre, cant_unidad, unidad_medida, precio_unitario, tipo_insumo)
        VALUES ('Cafe de origen demo', 1, 'g', 0.01, 'INSUMO');
    SELECT @cafe = id_insumo FROM catalogo.insumo WHERE nombre = 'Cafe de origen demo';

    IF NOT EXISTS (SELECT 1 FROM catalogo.insumo WHERE nombre = 'Leche demo')
        INSERT INTO catalogo.insumo (nombre, cant_unidad, unidad_medida, precio_unitario, tipo_insumo)
        VALUES ('Leche demo', 1, 'ml', 0.01, 'INSUMO');
    SELECT @leche = id_insumo FROM catalogo.insumo WHERE nombre = 'Leche demo';

    IF NOT EXISTS (SELECT 1 FROM catalogo.insumo WHERE nombre = 'Galleta empacada demo')
        INSERT INTO catalogo.insumo (nombre, cant_unidad, unidad_medida, precio_unitario, tipo_insumo)
        VALUES ('Galleta empacada demo', 1, 'unidad', 0.35, 'REVENTA');
    SELECT @galleta = id_insumo FROM catalogo.insumo WHERE nombre = 'Galleta empacada demo';

    INSERT INTO inventario.sucursal_insumo (stock_actual, stock_minimo, id_sucursal, id_insumo)
    SELECT insumo.stock_actual, insumo.stock_minimo, objetivo.id_sucursal, insumo.id_insumo
    FROM
    (
        SELECT id_sucursal FROM @sucursales_demo
        UNION
        SELECT @sucursal WHERE @sucursal IS NOT NULL
    ) objetivo
    CROSS JOIN
    (
        VALUES
            (@cafe, 5000, 500),
            (@leche, 20000, 2000),
            (@galleta, 30, 5)
    ) insumo(id_insumo, stock_actual, stock_minimo)
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM inventario.sucursal_insumo existente
        WHERE existente.id_sucursal = objetivo.id_sucursal
          AND existente.id_insumo = insumo.id_insumo
    );

    IF NOT EXISTS (SELECT 1 FROM catalogo.producto WHERE nombre = 'Cafe de origen demo')
        INSERT INTO catalogo.producto (nombre, tipo_producto, precio, disponible, categoria)
        VALUES ('Cafe de origen demo', 'ELABORADO', 3.39, 1, 'Cafés');
    SELECT @producto_cafe = id_producto FROM catalogo.producto WHERE nombre = 'Cafe de origen demo';

    IF NOT EXISTS (SELECT 1 FROM catalogo.producto WHERE nombre = 'Galleta empacada demo')
        INSERT INTO catalogo.producto (nombre, tipo_producto, precio, disponible, categoria, id_insumo_reventa)
        VALUES ('Galleta empacada demo', 'REVENTA', 1.13, 1, 'Empacados', @galleta);
    SELECT @producto_galleta = id_producto FROM catalogo.producto WHERE nombre = 'Galleta empacada demo';

    IF NOT EXISTS (SELECT 1 FROM catalogo.receta WHERE id_producto = @producto_cafe)
        INSERT INTO catalogo.receta (id_producto, receta_disponible) VALUES (@producto_cafe, 1);
    SELECT @receta = id_receta FROM catalogo.receta WHERE id_producto = @producto_cafe;

    IF NOT EXISTS (SELECT 1 FROM catalogo.detalle_receta WHERE id_receta = @receta AND id_insumo = @cafe)
        INSERT INTO catalogo.detalle_receta (cantidad_insumo, id_receta, id_insumo) VALUES (18, @receta, @cafe);

    IF NOT EXISTS (SELECT 1 FROM catalogo.detalle_receta WHERE id_receta = @receta AND id_insumo = @leche)
        INSERT INTO catalogo.detalle_receta (cantidad_insumo, id_receta, id_insumo) VALUES (180, @receta, @leche);

    IF NOT EXISTS (SELECT 1 FROM compras.proveedor WHERE correo = 'proveedor-demo@origenes.test')
        INSERT INTO compras.proveedor ([compañia], nombre_contacto, correo, numero_telefonico, direccion)
        VALUES ('Proveedor Demo SV', 'Contacto demo', 'proveedor-demo@origenes.test', '70000000', 'San Salvador');

    IF NOT EXISTS (SELECT 1 FROM nomina.configuracion_deduccion WHERE nombre = 'ISSS Demo' AND fecha_inicio = DATEFROMPARTS(YEAR(GETDATE()), 1, 1))
        INSERT INTO nomina.configuracion_deduccion (nombre, porcentaje, limite_base, fecha_inicio, activo)
        VALUES ('ISSS Demo', 3, 0, DATEFROMPARTS(YEAR(GETDATE()), 1, 1), 1);

    IF NOT EXISTS (SELECT 1 FROM nomina.configuracion_deduccion WHERE nombre = 'AFP Demo' AND fecha_inicio = DATEFROMPARTS(YEAR(GETDATE()), 1, 1))
        INSERT INTO nomina.configuracion_deduccion (nombre, porcentaje, limite_base, fecha_inicio, activo)
        VALUES ('AFP Demo', 7.25, 0, DATEFROMPARTS(YEAR(GETDATE()), 1, 1), 1);

    IF NOT EXISTS (SELECT 1 FROM nomina.configuracion_deduccion WHERE nombre = 'RENTA Demo' AND fecha_inicio = DATEFROMPARTS(YEAR(GETDATE()), 1, 1))
        INSERT INTO nomina.configuracion_deduccion (nombre, porcentaje, limite_base, fecha_inicio, activo)
        VALUES ('RENTA Demo', 10, 0, DATEFROMPARTS(YEAR(GETDATE()), 1, 1), 1);

    IF @usuario IS NOT NULL
    BEGIN
        INSERT INTO inventario.movimiento (cantidad, motivo, referencia, fecha, id_sucursal, id_insumo, usuario_id)
        SELECT si.stock_actual, 'AJUSTE', 'SEED-LOCAL', SYSDATETIME(), si.id_sucursal, si.id_insumo, @usuario
        FROM inventario.sucursal_insumo si
        WHERE
          (
              EXISTS (SELECT 1 FROM @sucursales_demo demo WHERE demo.id_sucursal = si.id_sucursal)
              OR si.id_sucursal = @sucursal
          )
          AND si.id_insumo IN (@cafe, @leche, @galleta)
          AND si.stock_actual > 0
          AND NOT EXISTS (
              SELECT 1
              FROM inventario.movimiento m
              WHERE m.referencia = 'SEED-LOCAL'
                AND m.id_sucursal = si.id_sucursal
                AND m.id_insumo = si.id_insumo
          );
    END

    COMMIT TRANSACTION;
    PRINT 'Catalogo de demostracion cargado correctamente.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;