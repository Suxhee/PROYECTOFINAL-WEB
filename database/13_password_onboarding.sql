-- Marca las cuentas nuevas o restablecidas para exigir cambio de contraseña.
-- Ejecutar una sola vez sobre bases existentes.

IF COL_LENGTH('seguridad.usuario', 'debe_cambiar_password') IS NULL
BEGIN
  ALTER TABLE seguridad.usuario
    ADD debe_cambiar_password BIT NOT NULL
      CONSTRAINT df_usuario_debe_cambiar_password DEFAULT 0;
END
GO
