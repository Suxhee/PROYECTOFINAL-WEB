-- SOLO desarrollo local. Crear usuarios de prueba para cada rol de la API.
-- Los seis usuarios usan la contraseña demo 123. No ejecutar en producción.
USE origenes_sv;
GO
select * from seguridad.usuario;
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'origenes_sv'
    THROW 51000, 'Selecciona la base origenes_sv.', 1;
IF OBJECT_ID('seguridad.sp_crear_usuario','P') IS NULL
    THROW 51000, 'Instala primero los scripts de esquema 01 a 07.', 1;
IF EXISTS (SELECT 1 FROM seguridad.usuario WHERE correo NOT LIKE '%@origenes.test')
    THROW 51000, 'La base contiene usuarios fuera del entorno local de demostracion.', 1;

DECLARE @demo TABLE
(
    orden INT PRIMARY KEY,
    rol VARCHAR(20) NOT NULL,
    correo VARCHAR(100) NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    dui VARCHAR(20) NOT NULL,
    cargo VARCHAR(20) NOT NULL,
    password_hash VARCHAR(255) NOT NULL
);

INSERT INTO @demo (orden,rol,correo,nombre,dui,cargo,password_hash)
VALUES
    (1,'ADMIN',   'admin@origenes.test',   'Administrador demo', '99999991-1','Admin Demo',   '$2a$12$weKGkzUitlvUp6frc5XqA.J7shwtzHLoPyXLkfcqGfAZNVB/pzxfm'),
    (2,'GERENTE', 'gerente@origenes.test', 'Gerente demo',       '99999992-2','Gerente Demo', '$2a$12$.b6GG1M0xHMtIqBsWvBrqetVhxHGJWsfyhsa7gsZ2TvGwiqEwSU0C'),
    (3,'CAJERO',  'cajero@origenes.test',  'Cajero demo',        '99999993-3','Cajero Demo',  '$2a$12$gNzgLmOHIVr84a7ohbMyH.DYnf/fJ.90Ysl4iMInAhz0TU8hHrBaW'),
    (4,'BODEGA',  'bodega@origenes.test',  'Bodega demo',        '99999994-4','Bodega Demo',  '$2a$12$chBfhFh.9feN9p8.SQ2/1.CJVY3WYqCX/tN8BFctZ6kvFKXMrQXIK'),
    (5,'COMPRAS', 'compras@origenes.test', 'Compras demo',       '99999995-5','Compras Demo', '$2a$12$jFp05Y9i7Cmyyef37WHBgOx8zw1aF3a/r04L8cojXPSmqDvjpl/6O'),
    (6,'RRHH',    'rrhh@origenes.test',    'RRHH demo',          '99999996-6','RRHH Demo',    '$2a$12$alb.acE/KXjNXwfb57iYJuhekMBmH2VaXAWdpp.1FpdLDq1evBnua');

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @admin_id INT, @branch_id INT;
    SELECT @admin_id=id_usuario, @branch_id=id_sucursal
    FROM seguridad.usuario
    WHERE correo='admin@origenes.test';

    IF EXISTS
    (
        SELECT 1 FROM seguridad.usuario
        WHERE correo='admin@origenes.test' AND (rol<>'ADMIN' OR activo<>1)
    )
        THROW 51000, 'La cuenta admin@origenes.test existe pero no esta activa como ADMIN.', 1;

    IF @admin_id IS NOT NULL
    BEGIN
        IF NOT EXISTS
        (
            SELECT 1
            FROM seguridad.usuario u
            JOIN rrhh.empleado e ON e.id_empleado=u.id_empleado
            JOIN catalogo.sucursal s ON s.id_sucursal=u.id_sucursal
            WHERE u.id_usuario=@admin_id AND u.activo=1 AND e.activo=1 AND s.activa=1
        )
            THROW 51000, 'El administrador demo o su sucursal no esta activo.', 1;
    END
    ELSE
    BEGIN
        IF EXISTS (SELECT 1 FROM seguridad.usuario)
            THROW 51000, 'Hay usuarios demo, pero falta un ADMIN activo; revisa seguridad.usuario antes de continuar.', 1;

        SELECT @branch_id=id_sucursal
        FROM catalogo.sucursal
        WHERE correo='sucursal-demo@origenes.test';

        IF @branch_id IS NOT NULL AND NOT EXISTS
            (SELECT 1 FROM catalogo.sucursal WHERE id_sucursal=@branch_id AND activa=1)
            THROW 51000, 'La sucursal demo existe pero esta inactiva.', 1;

        IF @branch_id IS NULL
        BEGIN
            IF EXISTS (SELECT 1 FROM catalogo.sucursal WHERE nombre='Sucursal Demo Local')
                THROW 51000, 'El nombre de sucursal demo ya esta ocupado por otra cuenta.', 1;

            INSERT INTO catalogo.sucursal (nombre,departamento,correo)
            VALUES ('Sucursal Demo Local','San Salvador','sucursal-demo@origenes.test');
            SET @branch_id=SCOPE_IDENTITY();
        END
    END

    IF NOT EXISTS (SELECT 1 FROM caja.caja WHERE id_sucursal=@branch_id)
        INSERT INTO caja.caja (numero_caja,abierta,id_sucursal)
        VALUES (1,1,@branch_id);

    DECLARE
        @orden INT, @rol VARCHAR(20), @correo VARCHAR(100), @nombre VARCHAR(150),
        @dui VARCHAR(20), @cargo VARCHAR(20), @hash VARCHAR(255),
        @cargo_id INT, @empleado_id INT, @usuario_id INT,
        @sucursal_usuario INT, @rol_existente VARCHAR(20), @empleado_usuario INT,
        @activo BIT;

    DECLARE demo_users CURSOR LOCAL FAST_FORWARD FOR
        SELECT orden,rol,correo,nombre,dui,cargo,password_hash
        FROM @demo
        ORDER BY orden;

    OPEN demo_users;
    FETCH NEXT FROM demo_users
        INTO @orden,@rol,@correo,@nombre,@dui,@cargo,@hash;

    WHILE @@FETCH_STATUS=0
    BEGIN
        SET @cargo_id=NULL;
        SELECT @cargo_id=id_cargo
        FROM rrhh.cargo_empleado
        WHERE nombre_cargo=@cargo;

        IF @cargo_id IS NULL
        BEGIN
            INSERT INTO rrhh.cargo_empleado (nombre_cargo,descripcion)
            VALUES (@cargo,'Cargo ficticio para probar roles');
            SET @cargo_id=SCOPE_IDENTITY();
        END

        SET @empleado_id=NULL;
        SELECT @empleado_id=id_empleado, @activo=activo
        FROM rrhh.empleado
        WHERE correo=@correo;

        IF @empleado_id IS NULL
        BEGIN
            IF EXISTS (SELECT 1 FROM rrhh.empleado WHERE dui=@dui)
                THROW 51000, 'Uno de los DUI ficticios ya esta asignado a otro empleado.', 1;

            INSERT INTO rrhh.empleado
                (nombre,dui,correo,fecha_ingreso,salario_mensual,id_cargo)
            VALUES
                (@nombre,@dui,@correo,CAST(GETDATE() AS DATE),600.00,@cargo_id);
            SET @empleado_id=SCOPE_IDENTITY();
            SET @activo=1;
        END
        ELSE IF @activo<>1
            THROW 51000, 'Uno de los empleados demo esta inactivo; no se modifico.', 1;

        SET @usuario_id=NULL;
        SET @rol_existente=NULL;
        SET @sucursal_usuario=NULL;
        SET @empleado_usuario=NULL;
        SET @activo=NULL;
        SELECT
            @usuario_id=id_usuario,
            @rol_existente=rol,
            @sucursal_usuario=id_sucursal,
            @empleado_usuario=id_empleado,
            @activo=activo
        FROM seguridad.usuario
        WHERE correo=@correo;

        IF @usuario_id IS NOT NULL
        BEGIN
            IF @rol_existente<>@rol OR @activo<>1 OR @empleado_usuario<>@empleado_id
                THROW 51000, 'Una cuenta demo ya existe con datos incompatibles; no se modifico.', 1;
            IF NOT EXISTS (SELECT 1 FROM catalogo.sucursal WHERE id_sucursal=@sucursal_usuario AND activa=1)
                THROW 51000, 'La sucursal asignada a una cuenta demo esta inactiva.', 1;

            UPDATE seguridad.usuario
            SET password_hash=@hash
            WHERE id_usuario=@usuario_id;

            IF @rol='ADMIN' SET @admin_id=@usuario_id;
        END
        ELSE
        BEGIN
            SET @sucursal_usuario=@branch_id;
            EXEC seguridad.sp_crear_usuario
                @id_usuario_solicitante=@admin_id,
                @correo=@correo,
                @password_hash=@hash,
                @rol=@rol,
                @id_sucursal=@sucursal_usuario,
                @id_empleado=@empleado_id,
                @id_usuario=@usuario_id OUTPUT;

            IF @rol='ADMIN' SET @admin_id=@usuario_id;
        END

        IF NOT EXISTS
        (
            SELECT 1 FROM rrhh.asignacion_sucursal
            WHERE id_sucursal=@sucursal_usuario AND id_empleado=@empleado_id AND activa=1
        )
            INSERT INTO rrhh.asignacion_sucursal (fecha_asignacion,activa,id_sucursal,id_empleado)
            VALUES (CAST(GETDATE() AS DATE),1,@sucursal_usuario,@empleado_id);

        FETCH NEXT FROM demo_users
            INTO @orden,@rol,@correo,@nombre,@dui,@cargo,@hash;
    END

    CLOSE demo_users;
    DEALLOCATE demo_users;

    COMMIT TRANSACTION;

    SELECT correo,rol,'123' AS contraseña_demo
    FROM seguridad.usuario
    WHERE correo IN
    (
        'admin@origenes.test','gerente@origenes.test','cajero@origenes.test',
        'bodega@origenes.test','compras@origenes.test','rrhh@origenes.test'
    )
    ORDER BY CASE rol
        WHEN 'ADMIN' THEN 1 WHEN 'GERENTE' THEN 2 WHEN 'CAJERO' THEN 3
        WHEN 'BODEGA' THEN 4 WHEN 'COMPRAS' THEN 5 WHEN 'RRHH' THEN 6
    END;
END TRY
BEGIN CATCH
    IF CURSOR_STATUS('local','demo_users') >= 0 CLOSE demo_users;
    IF CURSOR_STATUS('local','demo_users') > -3 DEALLOCATE demo_users;
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
