-- SOLO desarrollo local. Ejecutar después de instalar los siete scripts SQL.
-- Seleccionar OrigenesSV u OrigenesSV_Dev en SSMS antes de ejecutar.
-- Cuenta de demostración: admin@origenes.test / OrigenesLocalDemo2026!
-- No ejecutar en producción ni en una base compartida o con usuarios reales.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() NOT IN ('origenes_sv','OrigenesSV_Dev')
    THROW 51000, 'Selecciona la base local de Origenes SV.', 1;
IF OBJECT_ID('seguridad.sp_crear_usuario','P') IS NULL
    THROW 51000, 'Instala primero los scripts de la base de datos.', 1;
IF EXISTS (SELECT 1 FROM seguridad.usuario)
    THROW 51000, 'Ya existen usuarios. No se cambiara ninguna cuenta.', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @sucursal INT, @cargo INT, @empleado INT;
    IF NOT EXISTS (SELECT 1 FROM catalogo.sucursal WHERE nombre='Sucursal Demo Local')
        INSERT INTO catalogo.sucursal (nombre,departamento,correo)
        VALUES ('Sucursal Demo Local','San Salvador','sucursal-demo@origenes.test');
    SELECT @sucursal=id_sucursal FROM catalogo.sucursal WHERE nombre='Sucursal Demo Local' AND activa=1;
    IF @sucursal IS NULL THROW 51000, 'La sucursal demo no esta activa.', 1;
    IF NOT EXISTS (SELECT 1 FROM rrhh.cargo_empleado WHERE nombre_cargo='Administrador')
        INSERT INTO rrhh.cargo_empleado (nombre_cargo,descripcion) VALUES ('Administrador','Cargo de prueba local');
    SELECT @cargo=id_cargo FROM rrhh.cargo_empleado WHERE nombre_cargo='Administrador';
    IF NOT EXISTS (SELECT 1 FROM rrhh.empleado WHERE correo='admin@origenes.test')
        INSERT INTO rrhh.empleado (nombre,dui,correo,id_cargo,fecha_ingreso,salario_mensual)
        VALUES ('Administrador demo local','00000000-0','admin@origenes.test',@cargo,CAST(GETDATE() AS DATE),600.00);
    SELECT @empleado=id_empleado FROM rrhh.empleado WHERE correo='admin@origenes.test' AND activo=1;
    IF @empleado IS NULL THROW 51000, 'El empleado demo no esta activo.', 1;
    IF NOT EXISTS (SELECT 1 FROM rrhh.asignacion_sucursal WHERE id_empleado=@empleado AND id_sucursal=@sucursal AND activa=1)
        INSERT INTO rrhh.asignacion_sucursal (fecha_asignacion,activa,id_sucursal,id_empleado)
        VALUES (CAST(GETDATE() AS DATE),1,@sucursal,@empleado);
    IF NOT EXISTS (SELECT 1 FROM caja.caja WHERE id_sucursal=@sucursal AND numero_caja=1)
        INSERT INTO caja.caja (numero_caja,abierta,id_sucursal) VALUES (1,1,@sucursal);
    EXEC seguridad.sp_crear_usuario @correo='admin@origenes.test',
        @password_hash='$2b$12$qAix5uuWc8JJFhEy35x9GOwuGBwmb3jS8my83Bt2uaG/qBTXact0O',@rol='ADMIN',@id_sucursal=@sucursal,@id_empleado=@empleado;
    COMMIT TRANSACTION;
    PRINT 'Cuenta demo creada correctamente.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;