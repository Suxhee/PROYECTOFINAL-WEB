USE origenes_sv;
GO

IF OBJECT_ID(N'ventas.sq_correlativo_factura', N'SO') IS NULL
BEGIN
    DECLARE @siguiente INT;
    SELECT @siguiente = ISNULL(MAX(TRY_CONVERT(INT, RIGHT(correlativo, 10))), 0) + 1
    FROM ventas.factura_pedido
    WHERE correlativo IS NOT NULL;

    DECLARE @sql NVARCHAR(200) =
        N'CREATE SEQUENCE ventas.sq_correlativo_factura AS INT START WITH '
        + CONVERT(NVARCHAR(11), @siguiente)
        + N' INCREMENT BY 1;';
    EXEC sys.sp_executesql @sql;
END
GO
