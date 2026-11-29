const {query,one,id,ok,fail,pending,text}=require('../services/sql');
const base=`SELECT i.id_insumo AS id,i.nombre AS name,i.unidad_medida AS unit,i.precio_unitario AS unitCost,i.cant_unidad AS unitsPerPackage,i.tipo_insumo AS type,i.activo AS active,s.id_sucursal AS branchId,s.stock_actual AS quantity,s.stock_minimo AS minimumQuantity FROM inventario.sucursal_insumo s JOIN catalogo.insumo i ON i.id_insumo=s.id_insumo WHERE s.id_sucursal=$branch AND i.activo=1`;
const params=req=>({branch:req.user.branchId});
const listarInsumos=async(req,res)=>ok(res,await query(base+' ORDER BY i.nombre,i.id_insumo',params(req)));
const obtenerInsumo=async(req,res)=>{const row=await one(base+' AND i.id_insumo=$id',{...params(req),id:id(req.params.id)});if(!row)fail(404,'Insumo no encontrado.');return ok(res,row);};
const alertasStockBajo=async(req,res)=>ok(res,await query(base+' AND s.stock_actual<=s.stock_minimo ORDER BY i.nombre',params(req)));
const listarMovimientos=async(req,res)=>ok(res,await query('SELECT TOP (200) id_movimiento AS id,id_insumo AS inventoryItemId,cantidad AS quantity,motivo AS reason,referencia AS reference,fecha AS date FROM inventario.movimiento WHERE id_sucursal=$branch ORDER BY fecha DESC,id_movimiento DESC',params(req)));
async function ajustarStock(req,res){
  const value=req.body.cantidadReal??req.body.quantity;
  if(value==null||value===''||typeof value==='boolean'||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>99999999999)fail(400,'Cantidad real inválida.');
  if(req.body.type&&req.body.type!=='conteo')fail(400,'Este endpoint recibe conteos físicos, no entradas o salidas.');
  const row=await one('EXEC inventario.sp_ajustar_stock @id_usuario=$uid,@id_sucursal=$branch,@id_insumo=$insumo,@cantidad_real=$quantity,@nota=$note',{uid:req.user.id,branch:req.user.branchId,insumo:id(req.params.id),quantity:Math.round(Number(value)*1000)/1000,note:text(req.body.nota??req.body.note,'Nota',300)});
  return ok(res,row);
}
module.exports={listarInsumos,obtenerInsumo,alertasStockBajo,listarMovimientos,crearInsumo:pending('Crear insumo'),actualizarInsumo:pending('Editar insumo'),eliminarInsumo:pending('Desactivar insumo'),ajustarStock};
