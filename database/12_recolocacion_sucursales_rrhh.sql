-- Migracion incremental para recolocacion de empleados y cambio de sucursal de RRHH.
-- Ejecutar una sola vez sobre la base existente. No modifica datos historicos.

CREATE OR ALTER PROCEDURE seguridad.sp_asegurar_permiso
  @id_usuario INT,
  @roles_permitidos VARCHAR(200) = NULL,
  @id_sucursal INT = NULL,
  @id_empleado INT = NULL OUTPUT,
  @rol VARCHAR(20) = NULL OUTPUT
AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @activo BIT, @sucursal_usuario INT;

  SET @id_empleado = NULL;
  SET @rol = NULL;

  SELECT @rol = u.rol,
         @id_empleado = u.id_empleado,
         @sucursal_usuario = u.id_sucursal,
         @activo = CASE WHEN u.activo = 1 AND e.activo = 1 THEN 1 ELSE 0 END
  FROM seguridad.usuario AS u
  JOIN rrhh.empleado AS e ON e.id_empleado = u.id_empleado
  WHERE u.id_usuario = @id_usuario;

  IF @rol IS NULL THROW 51001, 'El usuario no existe.', 1;
  IF @activo = 0 THROW 51002, 'El usuario o empleado estan inactivos.', 1;
  IF @roles_permitidos IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM STRING_SPLIT(@roles_permitidos, ',') WHERE LTRIM(RTRIM(value)) = @rol)
    THROW 51003, 'El rol del usuario no tiene permiso para esta operacion.', 1;
  IF @id_sucursal IS NOT NULL AND @rol <> 'ADMIN' AND @sucursal_usuario <> @id_sucursal
    THROW 51004, 'El usuario no pertenece a la sucursal de esta operacion.', 1;
END
GO

CREATE OR ALTER PROCEDURE seguridad.sp_cambiar_sucursal_sesion
  @token_hash_actual VARCHAR(64),
  @token_hash_nuevo VARCHAR(64),
  @id_sucursal INT,
  @minutos INT = 480
AS
BEGIN
  SET NOCOUNT ON;
  SET XACT_ABORT ON;

  BEGIN TRY
    IF @token_hash_actual IS NULL OR LEN(@token_hash_actual) <> 64
       OR @token_hash_nuevo IS NULL OR LEN(@token_hash_nuevo) <> 64
       OR @token_hash_actual = @token_hash_nuevo
      THROW 51020, 'Los hashes de sesion no son validos.', 1;
    IF @minutos IS NULL OR @minutos < 1 OR @minutos > 10080
      THROW 51021, 'La duracion de la sesion no es valida.', 1;

    BEGIN TRANSACTION;

    DECLARE @id_usuario INT;
    SELECT @id_usuario = u.id_usuario
    FROM seguridad.sesion AS s WITH (UPDLOCK, HOLDLOCK)
    JOIN seguridad.usuario AS u ON u.id_usuario = s.id_usuario
    WHERE s.token_hash = @token_hash_actual
      AND s.expira > SYSDATETIME()
      AND u.activo = 1;

    IF @id_usuario IS NULL
      THROW 51004, 'La sesion no esta autorizada para cambiar de sucursal.', 1;

    EXEC seguridad.sp_asegurar_permiso
      @id_usuario = @id_usuario,
      @roles_permitidos = 'ADMIN,RRHH';

    IF NOT EXISTS (
      SELECT 1 FROM catalogo.sucursal
      WHERE id_sucursal = @id_sucursal AND activa = 1
    )
      THROW 51004, 'La sucursal no esta autorizada o activa.', 1;

    UPDATE seguridad.sesion
    SET token_hash = @token_hash_nuevo,
        expira = DATEADD(MINUTE, @minutos, SYSDATETIME())
    WHERE token_hash = @token_hash_actual;

    IF @@ROWCOUNT <> 1
      THROW 51004, 'La sesion ya no esta vigente.', 1;

    COMMIT TRANSACTION;
    SELECT @id_usuario AS id_usuario;
  END TRY
  BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
  END CATCH
END
GO

CREATE OR ALTER PROCEDURE rrhh.sp_api_guardar_empleado
 @uid INT,@branch INT,@destination_branch INT=NULL,@employee INT=NULL,@nombre VARCHAR(150)=NULL,@dui VARCHAR(20)=NULL,@correo VARCHAR(100)=NULL,
 @cargo VARCHAR(20)=NULL,@salario DECIMAL(12,2)=NULL,@ingreso DATE=NULL,@activo BIT=1
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 DECLARE @self INT,@cargoId INT,@usuarioId INT,@activeAssignments INT,@sourceAssignmentId INT,@sourceAssignmentDate DATE;
 BEGIN TRY
  EXEC seguridad.sp_asegurar_permiso @id_usuario=@uid,@roles_permitidos='ADMIN,RRHH',@id_empleado=@self OUTPUT;
  IF @branch IS NULL OR NOT EXISTS(SELECT 1 FROM catalogo.sucursal WHERE id_sucursal=@branch AND activa=1)
    THROW 58105,'La sucursal no existe o esta inactiva.',1;
  IF @destination_branch IS NULL SET @destination_branch=@branch;
  IF NOT EXISTS(SELECT 1 FROM catalogo.sucursal WHERE id_sucursal=@destination_branch AND activa=1)
    THROW 58105,'La sucursal destino no existe o esta inactiva.',1;

  BEGIN TRAN;
  IF @employee IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM rrhh.asignacion_sucursal WITH(UPDLOCK,HOLDLOCK)
    WHERE id_empleado=@employee AND id_sucursal=@branch AND activa=1
      AND fecha_asignacion<=CAST(SYSDATETIME() AS DATE)
      AND (fecha_fin IS NULL OR fecha_fin>=CAST(SYSDATETIME() AS DATE))
  )
    THROW 58100,'Empleado fuera de la sucursal.',1;
  IF @employee=@self AND @activo=0 THROW 58101,'No puedes desactivar tu propio empleado.',1;
  IF @activo=0 AND EXISTS(SELECT 1 FROM caja.turno_caja WITH(UPDLOCK,HOLDLOCK) WHERE id_empleado=@employee AND fecha_cierre IS NULL)
    THROW 58102,'El empleado tiene un turno abierto.',1;

  IF @employee IS NOT NULL AND @nombre IS NULL AND @activo=0
    UPDATE rrhh.empleado SET activo=0 WHERE id_empleado=@employee;
  ELSE
  BEGIN
    IF @nombre IS NULL OR @dui IS NULL OR @correo IS NULL OR @cargo IS NULL OR @salario IS NULL OR @salario<=0 OR @ingreso IS NULL OR @ingreso>CAST(SYSDATETIME() AS DATE)
      THROW 58103,'Datos del empleado incompletos.',1;
    IF EXISTS(SELECT 1 FROM rrhh.empleado WHERE dui=@dui AND (@employee IS NULL OR id_empleado<>@employee))
      THROW 58107,'Ya existe un empleado con ese DUI.',1;
    IF EXISTS(SELECT 1 FROM rrhh.empleado WHERE LOWER(correo)=LOWER(@correo) AND (@employee IS NULL OR id_empleado<>@employee))
      THROW 58108,'Ya existe un empleado con ese correo.',1;

    SELECT @cargoId=id_cargo FROM rrhh.cargo_empleado WITH(UPDLOCK,HOLDLOCK) WHERE LOWER(nombre_cargo)=LOWER(@cargo);
    IF @cargoId IS NULL
    BEGIN
      IF LOWER(@cargo) NOT IN ('barista','cajero','gerente') THROW 58104,'Cargo no configurado.',1;
      INSERT rrhh.cargo_empleado(nombre_cargo,descripcion) VALUES(LOWER(@cargo),NULL);
      SET @cargoId=CONVERT(INT,SCOPE_IDENTITY());
    END;

    IF @employee IS NULL
    BEGIN
      INSERT rrhh.empleado(nombre,dui,correo,id_cargo,salario_mensual,fecha_ingreso,activo)
      VALUES(@nombre,@dui,@correo,@cargoId,@salario,@ingreso,1);
      SET @employee=CONVERT(INT,SCOPE_IDENTITY());
      INSERT rrhh.asignacion_sucursal(fecha_asignacion,id_sucursal,id_empleado,activa)
      VALUES(@ingreso,@destination_branch,@employee,1);
    END
    ELSE
    BEGIN
      IF @destination_branch<>@branch
      BEGIN
        SELECT @activeAssignments=COUNT(*)
        FROM rrhh.asignacion_sucursal WITH(UPDLOCK,HOLDLOCK)
        WHERE id_empleado=@employee AND activa=1;

        IF @activeAssignments<>1
          THROW 58109,'El empleado no tiene una asignacion activa unica.',1;

        SELECT @sourceAssignmentId=id_asignacion,@sourceAssignmentDate=fecha_asignacion
        FROM rrhh.asignacion_sucursal WITH(UPDLOCK,HOLDLOCK)
        WHERE id_empleado=@employee AND id_sucursal=@branch AND activa=1;

        IF @sourceAssignmentId IS NULL
          THROW 58100,'Empleado fuera de la sucursal.',1;

        IF EXISTS(SELECT 1 FROM caja.turno_caja WITH(UPDLOCK,HOLDLOCK) WHERE id_empleado=@employee AND fecha_cierre IS NULL)
          THROW 58106,'El empleado tiene un turno abierto y no puede ser recolocado.',1;

        UPDATE rrhh.asignacion_sucursal
        SET activa=0,
            fecha_fin=CASE
              WHEN CAST(SYSDATETIME() AS DATE)>@sourceAssignmentDate
                THEN DATEADD(DAY,-1,CAST(SYSDATETIME() AS DATE))
              ELSE @sourceAssignmentDate
            END
        WHERE id_asignacion=@sourceAssignmentId;

        INSERT rrhh.asignacion_sucursal(fecha_asignacion,fecha_fin,id_sucursal,id_empleado,activa)
        VALUES(CAST(SYSDATETIME() AS DATE),NULL,@destination_branch,@employee,1);

        UPDATE seguridad.usuario SET id_sucursal=@destination_branch
        WHERE id_empleado=@employee AND activo=1;

        SELECT @usuarioId=id_usuario FROM seguridad.usuario WHERE id_empleado=@employee AND activo=1;
        IF @usuarioId IS NOT NULL
          DELETE FROM seguridad.sesion WHERE id_usuario=@usuarioId;
      END;

      UPDATE rrhh.empleado
      SET nombre=@nombre,dui=@dui,correo=@correo,id_cargo=@cargoId,
          salario_mensual=@salario,fecha_ingreso=@ingreso,activo=@activo
      WHERE id_empleado=@employee;
    END;
  END;

  COMMIT;
  SELECT @employee AS id_empleado;
 END TRY
 BEGIN CATCH
  IF @@TRANCOUNT>0 ROLLBACK;
  THROW;
 END CATCH
END;
GO
