const { Op } = require('sequelize');
const { sequelize, Product, Recipe, RecipeItem, InventoryItem } = require('../models/index.model');
const { round2 } = require('../utils/taxCalculations'); 

const TIPOS_PRODUCTO = ['elaborado', 'reventa']; // elaborado=lleva receta / reventa=se vende tal cual


const incluirReceta = [ // Al traer una receta, incluye su producto y la lista de insumos con su info.
  { model: Product, as: 'product' }, 
  { model: RecipeItem, as: 'items', include: [{ model: InventoryItem, as: 'inventoryItem' }] }, 
];

//==============================================
//            FUNCIONES AUXILIARES
//==============================================

const agregarCosto = (receta) => {// Calcula el costo de produccion de la receta y el margen de ganancia frente al precio.
  const datos = receta.toJSON(); 
  let costoUnitario = 0;

  datos.items = (datos.items || []).map((it) => {
    const costoLinea = Number(it.quantity) * Number(it.inventoryItem?.cost || 0);
    costoUnitario += costoLinea;
    return { ...it, lineCost: round2(costoLinea) };
  });

  datos.unitCost = round2(costoUnitario);
  if (datos.product) {
    const precio = Number(datos.product.price);
    datos.margin = round2(precio - datos.unitCost); // ganancia en dinero
    datos.marginPct = precio > 0 ? round2(((precio - datos.unitCost) / precio) * 100) : 0; // ganancia en %
  }
  return datos;
};

const validarInsumos = async (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return 'La receta debe tener al menos un insumo';
  }
  const ids = new Set(); // Set no permite repetidos, sirve para detectar insumos duplicados
  for (const it of items) {
    if (!it.inventoryItemId || !(Number(it.quantity) > 0)) {
      return 'Cada insumo requiere inventoryItemId y quantity mayor a 0';
    }
    if (ids.has(Number(it.inventoryItemId))) {
      return 'Hay insumos repetidos en la receta';
    }
    ids.add(Number(it.inventoryItemId));
  }

  const encontrados = await InventoryItem.count({ where: { id: [...ids] } });   // Verifica en la BD que todos los insumos existan.
  if (encontrados !== ids.size) return 'Uno o más insumos no existen';
  return null;
};


//==============================================
//                  CONTROLLERS
//==============================================

// -------------PRODUCTOS (MENU) ----------------

/*GET /api/recipes/products?q=&category=&type=&active=
LISTA EL MENU*/  
const listarProductos = async (req, res, next) => {
  try {
    const { q, category, type, active } = req.query;
    const where = { active: active === 'false' ? false : true }; // por defecto solo los activos
    if (q) where.name = { [Op.iLike]: `%${q}%` }; 
    if (category) where.category = category;
    if (type) where.type = type;

    const productos = await Product.findAll({ where, order: [['category', 'ASC'], ['name', 'ASC']] });
    return res.json({ success: true, data: productos });
  } catch (error) {
    next(error);
  }
};

/*GET /api/recipes/products/:id
UN PRODUCTO POR ID*/   
const obtenerProducto = async (req, res, next) => {
  try {
    const producto = await Product.findByPk(req.params.id);
    if (!producto) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado' });
    }
    return res.json({ success: true, data: producto });
  } catch (error) {
    next(error);
  }
};

/*POST /api/recipes/products
CREA UN PRODUCTO DEL MENU*/ 
const crearProducto = async (req, res, next) => {
  try {
    const { name, sku, category, description, price, type = 'elaborado', inventoryItemId } = req.body;

    if (!name || price === undefined || Number.isNaN(Number(price)) || Number(price) <= 0) {
      return res.status(400).json({ success: false, message: 'name y price (mayor a 0) son obligatorios' });
    }
    if (!TIPOS_PRODUCTO.includes(type)) {
      return res.status(400).json({ success: false, message: `type debe ser: ${TIPOS_PRODUCTO.join(', ')}` });
    }
 
    if (type === 'reventa') {
      if (!inventoryItemId) {
        return res.status(400).json({ success: false, message: 'Un producto de reventa requiere inventoryItemId' });
      }
      const insumoStock = await InventoryItem.findByPk(inventoryItemId);
      if (!insumoStock) {
        return res.status(404).json({ success: false, message: 'El insumo de inventario indicado no existe' });
      }
    }

    const producto = await Product.create({
      name: name.trim(),
      sku,
      category,
      description,
      price: Number(price),
      type,
      inventoryItemId: type === 'reventa' ? inventoryItemId : null, // los elaborados no lo usan
    });

    return res.status(201).json({ success: true, data: producto });
  } catch (error) {
    next(error);
  }
};

/*PUT /api/recipes/products/:id
EDITA UN PRODUCTO*/ 
const actualizarProducto = async (req, res, next) => {
  try {
    const producto = await Product.findByPk(req.params.id);
    if (!producto) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado' });
    }

    const permitidos = ['name', 'sku', 'category', 'description', 'price', 'inventoryItemId', 'active'];
    const cambios = {};
    for (const campo of permitidos) {
      if (req.body[campo] !== undefined) cambios[campo] = req.body[campo];
    }
    if (cambios.price !== undefined && (Number.isNaN(Number(cambios.price)) || Number(cambios.price) <= 0)) {
      return res.status(400).json({ success: false, message: 'price debe ser un número mayor a 0' });
    }
    
    await producto.update(cambios);
    return res.json({ success: true, data: producto });
  } catch (error) {
    next(error);
  }
};

/*DELETE /api/recipes/products/:id
BAJA LOGICA (las ventas historicas lo siguen usando)*/ 
const eliminarProducto = async (req, res, next) => {
  try {
    const producto = await Product.findByPk(req.params.id);
    if (!producto) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado' });
    }
    await producto.update({ active: false });
    return res.json({ success: true, message: 'Producto desactivado' });
  } catch (error) {
    next(error);
  }
};

// --------------------- RECETAS -----------------------

/*GET /api/recipes 
TODAS LAS RECETAS CON SU COSTO Y MARGEN*/  
const listarRecetas = async (req, res, next) => {
  try {
    const recetas = await Recipe.findAll({ include: incluirReceta, order: [['id', 'ASC']] });
    return res.json({ success: true, data: recetas.map(agregarCosto) });
  } catch (error) {
    next(error);
  }
};

/*GET /api/recipes/:id
UNA RECETA POR ID*/ 
const obtenerReceta = async (req, res, next) => {
  try {
    const receta = await Recipe.findByPk(req.params.id, { include: incluirReceta });
    if (!receta) {
      return res.status(404).json({ success: false, message: 'Receta no encontrada' });
    }
    return res.json({ success: true, data: agregarCosto(receta) });
  } catch (error) {
    next(error);
  }
};

/* GET /api/recipes/product/:productId
LA RECETA DE UN PRODUCTO ESPECIFICO*/ 
const obtenerRecetaPorProducto = async (req, res, next) => {
  try {
    const receta = await Recipe.findOne({ where: { productId: req.params.productId }, include: incluirReceta });
    if (!receta) {
      return res.status(404).json({ success: false, message: 'Este producto no tiene receta' });
    }
    return res.json({ success: true, data: agregarCosto(receta) });
  } catch (error) {
    next(error);
  }
};

/*POST /api/recipes
CREA UNA RECETA NUEVA*/
const crearReceta = async (req, res, next) => {
  try {
    const { productId, notes, items } = req.body;

    if (!productId) {
      return res.status(400).json({ success: false, message: 'productId es obligatorio' });
    }
    const producto = await Product.findByPk(productId);
    if (!producto) {
      return res.status(404).json({ success: false, message: 'Producto no encontrado' });
    }
    
    if (producto.type !== 'elaborado') { // Solo los productos elaborados llevan receta.
      return res.status(400).json({ success: false, message: 'Solo los productos elaborados tienen receta' });
    }
    
    if (await Recipe.findOne({ where: { productId } })) {// Un producto tiene una sola receta.
      return res.status(409).json({ success: false, message: 'Este producto ya tiene receta, edítala' });
    }
    const errorInsumos = await validarInsumos(items);
    if (errorInsumos) {
      return res.status(400).json({ success: false, message: errorInsumos });
    }

    const recipeId = await sequelize.transaction(async (t) => {  // se guarda la receta y sus insumos juntos. si algo falla, no se guarda nada.
      const receta = await Recipe.create({ productId, notes }, { transaction: t });
      await RecipeItem.bulkCreate( 
        items.map((it) => ({
          recipeId: receta.id,
          inventoryItemId: it.inventoryItemId,
          quantity: Number(it.quantity),
        })),
        { transaction: t }
      );
      return receta.id;
    });

    const creada = await Recipe.findByPk(recipeId, { include: incluirReceta });  // Se vuelve a consultar para devolver la receta completa con sus insumos.
    return res.status(201).json({ success: true, data: agregarCosto(creada) });
  } catch (error) {
    next(error);
  }
};

/*PUT /api/recipes/:id
EDITA NOTAS, REEMPLAZA TODA LA LISTA DE INSUMOS SI ES REQUERIDO*/ 
const actualizarReceta = async (req, res, next) => {
  try {
    const receta = await Recipe.findByPk(req.params.id);
    if (!receta) {
      return res.status(404).json({ success: false, message: 'Receta no encontrada' });
    }
    const { notes, items } = req.body;

    if (items !== undefined) {  // Si mandan insumos nuevos, se validan antes de tocar la BD.
      const errorInsumos = await validarInsumos(items);
      if (errorInsumos) {
        return res.status(400).json({ success: false, message: errorInsumos });
      }
    }

    await sequelize.transaction(async (t) => {
      if (notes !== undefined) await receta.update({ notes }, { transaction: t });
      if (items !== undefined) {
       
        await RecipeItem.destroy({ where: { recipeId: receta.id }, transaction: t });
        await RecipeItem.bulkCreate(
          items.map((it) => ({
            recipeId: receta.id,
            inventoryItemId: it.inventoryItemId,
            quantity: Number(it.quantity),
          })),
          { transaction: t }
        );
      }
    });

    const actualizada = await Recipe.findByPk(receta.id, { include: incluirReceta });
    return res.json({ success: true, data: agregarCosto(actualizada) });
  } catch (error) {
    next(error);
  }
};

/* DELETE /api/recipes/:id
ELIMINA LA RECETA Y SUS INSUMOS*/ 
const eliminarReceta = async (req, res, next) => {
  try {
    const receta = await Recipe.findByPk(req.params.id);
    if (!receta) {
      return res.status(404).json({ success: false, message: 'Receta no encontrada' });
    }
    await sequelize.transaction(async (t) => {
      await RecipeItem.destroy({ where: { recipeId: receta.id }, transaction: t }); // primero los hijos
      await receta.destroy({ transaction: t }); // luego la receta
    });
    return res.json({ success: true, message: 'Receta eliminada' });
  } catch (error) {
    next(error);
  }
};



module.exports = {
  listarProductos,
  obtenerProducto,
  crearProducto,
  actualizarProducto,
  eliminarProducto,
  listarRecetas,
  obtenerReceta,
  obtenerRecetaPorProducto,
  crearReceta,
  actualizarReceta,
  eliminarReceta,
};
