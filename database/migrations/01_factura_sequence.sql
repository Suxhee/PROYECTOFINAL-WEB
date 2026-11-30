-- Ejecutar en la base de Orígenes SV seleccionada, después de crear los esquemas.
SET XACT_ABORT ON;
BEGIN TRY
  IF OBJECT_ID(N'ventas.factura_pedido', N'U') IS NULL
    THROW 54020, 'Selecciona la base de Origenes SV antes de ejecutar la migracion.', 1;

  BEGIN TRANSACTION;
  DECLARE @ultimo BIGINT;
  SELECT @ultimo = MAX(TRY_CONVERT(BIGINT, SUBSTRING(correlativo, 5, 10)))
  FROM ventas.factura_pedido WITH (TABLOCKX, HOLDLOCK)
  WHERE LEFT(correlativo, 4) IN ('FCF-', 'CCF-')
    AND LEN(correlativo) = 14
    AND SUBSTRING(correlativo, 5, 10) NOT LIKE '%[^0-9]%';

  IF OBJECT_ID(N'ventas.sq_correlativo_factura', N'SO') IS NULL
  BEGIN
    IF @ultimo >= 2147483647
      THROW 54021, 'Se agoto el rango INT del correlativo de facturas.', 1;

    DECLARE @sql NVARCHAR(200) = N'CREATE SEQUENCE ventas.sq_correlativo_factura AS INT START WITH '
      + CONVERT(NVARCHAR(20), COALESCE(@ultimo, 0) + 1)
      + N' INCREMENT BY 1 NO CYCLE;';
    EXEC sys.sp_executesql @sql;
  END;
  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
