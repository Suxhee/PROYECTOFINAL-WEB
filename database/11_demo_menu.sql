/*
  Menu inicial de demostracion para Origenes SV.
*/
USE origenes_sv;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
  BEGIN TRANSACTION;

  IF COL_LENGTH('catalogo.producto', 'categoria') IS NULL
    THROW 51100, 'Falta catalogo.producto.categoria. Ejecuta primero database/03_procedures.sql.', 1;

  IF NOT EXISTS (SELECT 1 FROM catalogo.sucursal WHERE activa = 1)
    THROW 51101, 'No hay sucursales activas para inicializar el menu.', 1;

  DECLARE @usuario INT;
  SELECT TOP (1) @usuario = id_usuario
  FROM seguridad.usuario
  WHERE activo = 1 AND rol IN ('ADMIN', 'GERENTE')
  ORDER BY CASE rol WHEN 'ADMIN' THEN 0 ELSE 1 END, id_usuario;

  IF @usuario IS NULL
    THROW 51102, 'Se requiere un usuario ADMIN o GERENTE activo para registrar los movimientos de stock.', 1;

  DECLARE @insumos TABLE (
    nombre VARCHAR(100) NOT NULL PRIMARY KEY,
    unidad VARCHAR(10) NOT NULL,
    cant_unidad NUMERIC(10,2) NOT NULL,
    precio_unitario NUMERIC(10,2) NOT NULL,
    stock_inicial NUMERIC(14,3) NOT NULL,
    stock_minimo NUMERIC(14,3) NOT NULL
  );

  INSERT INTO @insumos (nombre, unidad, cant_unidad, precio_unitario, stock_inicial, stock_minimo)
  VALUES
    ('Masa de maiz', 'g', 1000, 1.50, 10000, 1000),
    ('Quesillo', 'g', 1000, 4.00, 10000, 1000),
    ('Frijol refrito', 'g', 1000, 1.50, 10000, 1000),
    ('Chicharron', 'g', 1000, 5.00, 5000, 500),
    ('Loroco', 'g', 1000, 3.00, 5000, 500),
    ('Yuca', 'g', 1000, 1.25, 10000, 1000),
    ('Aceite vegetal', 'ml', 1000, 2.00, 10000, 1000),
    ('Curtido', 'g', 1000, 1.50, 5000, 500),
    ('Platano', 'g', 1000, 1.50, 10000, 1000),
    ('Gallina', 'g', 1000, 5.00, 5000, 500),
    ('Papa', 'g', 1000, 1.20, 10000, 1000),
    ('Zanahoria', 'g', 1000, 1.20, 5000, 500),
    ('Tomate', 'g', 1000, 1.50, 5000, 500),
    ('Sal', 'g', 1000, 0.80, 3000, 300),
    ('Hoja de platano', 'unidad', 1, 0.05, 100, 10),
    ('Leche', 'ml', 1000, 1.40, 10000, 1000),
    ('Chocolate en polvo', 'g', 1000, 4.00, 5000, 500),
    ('Azucar', 'g', 1000, 1.20, 5000, 500),
    ('Canela', 'g', 1000, 3.00, 3000, 300),
    ('Cafe molido', 'g', 1000, 8.00, 5000, 500),
    ('Agua', 'ml', 1000, 0.10, 20000, 2000),
    ('Limon', 'unidad', 1, 0.15, 200, 20),
    ('Maiz dulce', 'g', 1000, 2.00, 5000, 500),
    ('Huevo', 'unidad', 1, 0.25, 100, 10),
    ('Harina de arroz', 'g', 1000, 2.50, 5000, 500),
    ('Miel de panela', 'g', 1000, 2.00, 5000, 500),
    ('Mantequilla', 'g', 1000, 4.00, 3000, 300);

  -- Evita reutilizar accidentalmente un insumo inactivo o con unidad incompatible.
  IF EXISTS (
    SELECT 1
    FROM @insumos x
    JOIN catalogo.insumo i ON i.nombre = x.nombre
    WHERE i.unidad_medida <> x.unidad OR i.activo = 0
  )
    THROW 51103, 'Hay un insumo del menu con unidad distinta o inactivo. Revisa catalogo.insumo antes de ejecutar.', 1;

  INSERT INTO catalogo.insumo (nombre, cant_unidad, unidad_medida, precio_unitario, tipo_insumo)
  SELECT x.nombre, x.cant_unidad, x.unidad, x.precio_unitario, 'INSUMO'
  FROM @insumos x
  WHERE NOT EXISTS (SELECT 1 FROM catalogo.insumo i WHERE i.nombre = x.nombre);

  DECLARE @idsInsumo TABLE (nombre VARCHAR(100) PRIMARY KEY, id_insumo INT NOT NULL);
  INSERT INTO @idsInsumo (nombre, id_insumo)
  SELECT x.nombre, i.id_insumo
  FROM @insumos x
  JOIN catalogo.insumo i ON i.nombre = x.nombre;

  DECLARE @stockNuevo TABLE (
    id_sucursal INT NOT NULL,
    id_insumo INT NOT NULL,
    cantidad NUMERIC(14,3) NOT NULL
  );

  INSERT INTO inventario.sucursal_insumo (stock_actual, stock_minimo, id_sucursal, id_insumo)
  OUTPUT inserted.id_sucursal, inserted.id_insumo, inserted.stock_actual
    INTO @stockNuevo (id_sucursal, id_insumo, cantidad)
  SELECT x.stock_inicial, x.stock_minimo, s.id_sucursal, ii.id_insumo
  FROM catalogo.sucursal s
  CROSS JOIN @insumos x
  JOIN @idsInsumo ii ON ii.nombre = x.nombre
  WHERE s.activa = 1
    AND NOT EXISTS (
      SELECT 1 FROM inventario.sucursal_insumo si
      WHERE si.id_sucursal = s.id_sucursal AND si.id_insumo = ii.id_insumo
    );

  INSERT INTO inventario.movimiento (cantidad, motivo, referencia, fecha, id_sucursal, id_insumo, usuario_id)
  SELECT n.cantidad, 'AJUSTE', 'SEED-MENU-DEMO-2026', SYSDATETIME(), n.id_sucursal, n.id_insumo, @usuario
  FROM @stockNuevo n
  WHERE NOT EXISTS (
    SELECT 1 FROM inventario.movimiento m
    WHERE m.referencia = 'SEED-MENU-DEMO-2026'
      AND m.id_sucursal = n.id_sucursal AND m.id_insumo = n.id_insumo
  );

  DECLARE @productos TABLE (
    nombre VARCHAR(50) NOT NULL PRIMARY KEY,
    categoria VARCHAR(50) NOT NULL,
    precio NUMERIC(10,2) NOT NULL,
    descripcion VARCHAR(200) NOT NULL
  );

  INSERT INTO @productos (nombre, categoria, precio, descripcion)
  VALUES
    ('Pupusa de queso', 'Pupusas', 1.25, 'Pupusa de masa de maiz rellena de quesillo.'),
    ('Pupusa revuelta', 'Pupusas', 1.50, 'Pupusa con quesillo, frijol y chicharron.'),
    ('Pupusa de frijol con queso', 'Pupusas', 1.25, 'Pupusa rellena de frijol refrito y quesillo.'),
    ('Pupusa de loroco con queso', 'Pupusas', 1.50, 'Pupusa de quesillo y loroco.'),
    ('Yuca frita con chicharron', 'Platos tipicos', 3.50, 'Yuca frita servida con chicharron y curtido.'),
    ('Platano frito con frijoles', 'Platos tipicos', 2.75, 'Platano frito acompañado de frijoles refritos.'),
    ('Sopa de gallina', 'Platos tipicos', 5.50, 'Sopa de gallina con papa, zanahoria y tomate.'),
    ('Tamal de pollo', 'Platos tipicos', 2.50, 'Tamal de pollo envuelto en hoja de platano.'),
    ('Chocolate caliente', 'Bebidas calientes', 2.00, 'Chocolate caliente preparado con leche y canela.'),
    ('Cafe de olla', 'Bebidas calientes', 1.75, 'Cafe con canela y azucar.'),
    ('Limonada', 'Bebidas frias', 1.50, 'Limonada natural.'),
    ('Atol de elote', 'Bebidas calientes', 2.00, 'Atol de maiz dulce con leche y canela.'),
    ('Nuegados con miel', 'Postres', 2.50, 'Nuegados de harina de arroz con miel de panela.'),
    ('Quesadilla salvadorena', 'Postres', 2.50, 'Quesadilla horneada de harina de arroz y quesillo.');

  IF EXISTS (
    SELECT 1 FROM @productos x
    JOIN catalogo.producto p ON p.nombre = x.nombre
    WHERE p.tipo_producto <> 'ELABORADO'
  )
    THROW 51104, 'Un nombre del menu ya existe como producto de reventa. No se modifico ese producto.', 1;

  INSERT INTO catalogo.producto (nombre, descripcion, tipo_producto, precio, disponible, categoria)
  SELECT x.nombre, x.descripcion, 'ELABORADO', x.precio, 1, x.categoria
  FROM @productos x
  WHERE NOT EXISTS (SELECT 1 FROM catalogo.producto p WHERE p.nombre = x.nombre);

  -- Reactiva solo los productos de esta carta que ya existian como ELABORADO.
  UPDATE p SET disponible = 1
  FROM catalogo.producto p
  JOIN @productos x ON x.nombre = p.nombre
  WHERE p.tipo_producto = 'ELABORADO' AND p.disponible = 0;

  DECLARE @recetas TABLE (
    producto VARCHAR(50) NOT NULL,
    insumo VARCHAR(100) NOT NULL,
    cantidad NUMERIC(14,3) NOT NULL,
    PRIMARY KEY (producto, insumo)
  );

  INSERT INTO @recetas (producto, insumo, cantidad)
  VALUES
    ('Pupusa de queso', 'Masa de maiz', 100), ('Pupusa de queso', 'Quesillo', 45), ('Pupusa de queso', 'Aceite vegetal', 5),
    ('Pupusa revuelta', 'Masa de maiz', 100), ('Pupusa revuelta', 'Quesillo', 25), ('Pupusa revuelta', 'Frijol refrito', 20), ('Pupusa revuelta', 'Chicharron', 25), ('Pupusa revuelta', 'Aceite vegetal', 5),
    ('Pupusa de frijol con queso', 'Masa de maiz', 100), ('Pupusa de frijol con queso', 'Frijol refrito', 35), ('Pupusa de frijol con queso', 'Quesillo', 35), ('Pupusa de frijol con queso', 'Aceite vegetal', 5),
    ('Pupusa de loroco con queso', 'Masa de maiz', 100), ('Pupusa de loroco con queso', 'Quesillo', 35), ('Pupusa de loroco con queso', 'Loroco', 15), ('Pupusa de loroco con queso', 'Aceite vegetal', 5),
    ('Yuca frita con chicharron', 'Yuca', 200), ('Yuca frita con chicharron', 'Aceite vegetal', 20), ('Yuca frita con chicharron', 'Chicharron', 50), ('Yuca frita con chicharron', 'Curtido', 50),
    ('Platano frito con frijoles', 'Platano', 180), ('Platano frito con frijoles', 'Aceite vegetal', 10), ('Platano frito con frijoles', 'Frijol refrito', 60),
    ('Sopa de gallina', 'Gallina', 120), ('Sopa de gallina', 'Agua', 400), ('Sopa de gallina', 'Papa', 100), ('Sopa de gallina', 'Zanahoria', 30), ('Sopa de gallina', 'Tomate', 50), ('Sopa de gallina', 'Sal', 3),
    ('Tamal de pollo', 'Masa de maiz', 100), ('Tamal de pollo', 'Gallina', 50), ('Tamal de pollo', 'Tomate', 20), ('Tamal de pollo', 'Hoja de platano', 1),
    ('Chocolate caliente', 'Leche', 220), ('Chocolate caliente', 'Chocolate en polvo', 25), ('Chocolate caliente', 'Azucar', 10), ('Chocolate caliente', 'Canela', 1),
    ('Cafe de olla', 'Cafe molido', 18), ('Cafe de olla', 'Agua', 180), ('Cafe de olla', 'Azucar', 8), ('Cafe de olla', 'Canela', 1),
    ('Limonada', 'Limon', 1), ('Limonada', 'Agua', 250), ('Limonada', 'Azucar', 18),
    ('Atol de elote', 'Maiz dulce', 120), ('Atol de elote', 'Leche', 120), ('Atol de elote', 'Azucar', 15), ('Atol de elote', 'Canela', 1),
    ('Nuegados con miel', 'Harina de arroz', 60), ('Nuegados con miel', 'Huevo', 1), ('Nuegados con miel', 'Aceite vegetal', 15), ('Nuegados con miel', 'Miel de panela', 30),
    ('Quesadilla salvadorena', 'Harina de arroz', 60), ('Quesadilla salvadorena', 'Quesillo', 35), ('Quesadilla salvadorena', 'Huevo', 1), ('Quesadilla salvadorena', 'Azucar', 20), ('Quesadilla salvadorena', 'Mantequilla', 10), ('Quesadilla salvadorena', 'Leche', 30);

  -- Conserva recetas ya configuradas y reactiva recetas previas de estos productos.
  UPDATE r SET receta_disponible = 1
  FROM catalogo.receta r
  JOIN catalogo.producto p ON p.id_producto = r.id_producto
  JOIN @productos x ON x.nombre = p.nombre
  WHERE p.disponible = 1 AND p.tipo_producto = 'ELABORADO' AND r.receta_disponible = 0;

  INSERT INTO catalogo.receta (id_producto, receta_disponible)
  SELECT p.id_producto, 1
  FROM catalogo.producto p
  JOIN @productos x ON x.nombre = p.nombre
  WHERE p.disponible = 1 AND p.tipo_producto = 'ELABORADO'
    AND NOT EXISTS (SELECT 1 FROM catalogo.receta r WHERE r.id_producto = p.id_producto);

  -- Agrega la receta de ejemplo solo cuando el producto todavía no tiene ingredientes.
  INSERT INTO catalogo.detalle_receta (cantidad_insumo, id_receta, id_insumo)
  SELECT x.cantidad, r.id_receta, ii.id_insumo
  FROM @recetas x
  JOIN @idsInsumo ii ON ii.nombre = x.insumo
  JOIN catalogo.producto p ON p.nombre = x.producto AND p.disponible = 1 AND p.tipo_producto = 'ELABORADO'
  JOIN catalogo.receta r ON r.id_producto = p.id_producto AND r.receta_disponible = 1
  WHERE NOT EXISTS (SELECT 1 FROM catalogo.detalle_receta d WHERE d.id_receta = r.id_receta);

  IF EXISTS (
    SELECT 1
    FROM catalogo.producto p
    JOIN @productos x ON x.nombre = p.nombre
    JOIN catalogo.receta r ON r.id_producto = p.id_producto AND r.receta_disponible = 1
    WHERE p.disponible = 1 AND p.tipo_producto = 'ELABORADO'
      AND NOT EXISTS (SELECT 1 FROM catalogo.detalle_receta d WHERE d.id_receta = r.id_receta)
  )
    THROW 51105, 'Una receta activa del menu no tiene ingredientes. Revisa catalogo.detalle_receta.', 1;

  IF (SELECT COUNT(*) FROM catalogo.producto WHERE disponible = 1 AND tipo_producto = 'ELABORADO') < 12
    THROW 51106, 'El catalogo aun no llega a 12 productos elaborados activos.', 1;

  COMMIT TRANSACTION;

  PRINT 'Menu inicial cargado. Se agregaron hasta 14 productos elaborados con recetas.';
  SELECT p.nombre, p.precio, p.categoria, r.id_receta,
         COUNT(d.id_detalle) AS ingredientes_receta
  FROM catalogo.producto p
  JOIN @productos x ON x.nombre = p.nombre
  LEFT JOIN catalogo.receta r ON r.id_producto = p.id_producto AND r.receta_disponible = 1
  LEFT JOIN catalogo.detalle_receta d ON d.id_receta = r.id_receta
  WHERE p.disponible = 1 AND p.tipo_producto = 'ELABORADO'
  GROUP BY p.nombre, p.precio, p.categoria, r.id_receta
  ORDER BY p.nombre;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
GO