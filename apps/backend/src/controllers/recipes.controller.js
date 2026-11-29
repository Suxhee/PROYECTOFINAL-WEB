const {query,one,id,ok,fail,pending}=require('../services/sql');
const products=`SELECT id_producto AS id,nombre AS name,precio AS price,disponible AS active,descripcion AS description,CASE tipo_producto WHEN 'ELABORADO' THEN 'elaborado' ELSE 'empacado' END AS type FROM catalogo.producto`;
const recipes=`SELECT d.id_detalle AS id,r.id_receta AS recipeId,r.id_producto AS productId,d.id_insumo AS inventoryId,d.cantidad_insumo AS quantity,i.unidad_medida AS unit FROM catalogo.detalle_receta d JOIN catalogo.receta r ON r.id_receta=d.id_receta JOIN catalogo.insumo i ON i.id_insumo=d.id_insumo WHERE r.receta_disponible=1`;
const listarProductos=async(req,res)=>ok(res,await query(products+' ORDER BY nombre'));
const obtenerProducto=async(req,res)=>{const row=await one(products+' WHERE id_producto=$id',{id:id(req.params.id)});if(!row)fail(404,'Producto no encontrado.');return ok(res,row);};
const listarRecetas=async(req,res)=>ok(res,await query(recipes+' ORDER BY r.id_producto,d.id_detalle'));
const obtenerReceta=async(req,res)=>{const row=await one(recipes+' AND d.id_detalle=$id',{id:id(req.params.id)});if(!row)fail(404,'Detalle de receta no encontrado.');return ok(res,row);};
const obtenerRecetaPorProducto=async(req,res)=>ok(res,await query(recipes+' AND r.id_producto=$id',{id:id(req.params.productId)}));
module.exports={listarProductos,obtenerProducto,listarRecetas,obtenerReceta,obtenerRecetaPorProducto,crearProducto:pending('Crear producto'),actualizarProducto:pending('Editar producto'),eliminarProducto:pending('Desactivar producto'),crearReceta:pending('Crear receta'),actualizarReceta:pending('Editar receta'),eliminarReceta:pending('Desactivar receta')};
