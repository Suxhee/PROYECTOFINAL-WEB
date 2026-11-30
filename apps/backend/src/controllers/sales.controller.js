const {query,one,id,ok,fail,pending}=require('../services/sql');
const { checkout } = require('../services/checkout');
const base=`SELECT p.id_pedido AS id,p.fecha AS date,p.total,p.estado AS status,p.id_sucursal AS branchId,f.id_factura_pedido AS invoiceId,f.correlativo,f.sub_total AS subtotal,f.iva,f.tipo_documento AS documentType,f.pagada AS paid FROM ventas.pedido p LEFT JOIN ventas.factura_pedido f ON f.id_pedido=p.id_pedido WHERE p.id_sucursal=$branch`;
const params=req=>({branch:req.user.branchId});
const listarVentas=async(req,res)=>ok(res,await query(base+' ORDER BY p.fecha DESC,p.id_pedido DESC OFFSET 0 ROWS FETCH NEXT 200 ROWS ONLY',params(req)));
const obtenerVenta=async(req,res)=>{const sid=id(req.params.id);const row=await one(base+' AND p.id_pedido=$sid',{...params(req),sid});if(!row)fail(404,'Pedido no encontrado.');const items=await query('SELECT id_producto AS productId,cantidad AS quantity,precio_unitario AS unitPrice FROM ventas.detalle_pedido WHERE id_pedido=$sid',{sid});return ok(res,{...row,items});};
const resumenDiario=async(req,res)=>ok(res,await query("SELECT COUNT(*) AS count,COALESCE(SUM(f.total),0) AS total FROM ventas.factura_pedido f JOIN ventas.pedido p ON p.id_pedido=f.id_pedido WHERE p.id_sucursal=$branch AND f.pagada=1 AND CONVERT(date,f.fecha_emision)=CONVERT(date,SYSDATETIME())",params(req)));
const crearVenta = async (req, res) => ok(res, await checkout(req.body, req.user), 201);
module.exports={listarVentas,obtenerVenta,resumenDiario,crearVenta,anularVenta:pending('Anular venta')};
