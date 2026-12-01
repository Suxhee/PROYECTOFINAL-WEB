const test=require('node:test');
const assert=require('node:assert/strict');
const {errorHandler,httpError}=require('../src/middlewares/errorHandler');
// Mock del límite de acceso SQL; verifica contratos, no el motor ni procedimientos.
const calls=[];let rows=[];
async function query(sql,bind){
  calls.push({sql,bind});
  return rows;
}
const mock={query,one:async(sql,bind)=>{
  if(sql.includes('WHERE dui=$dui') || sql.includes('LOWER(correo)=LOWER($correo)')) return null;
  return (await query(sql,bind))[0]||null;
},id:Number,amount:Number,text:v=>v,ok:(res,data,status=200)=>{res.data=data;res.status=status;return res;},paged:(res,data,{page,limit},total)=>{res.data=data;res.pagination={page,limit,total,pages:Math.ceil(total/limit)};return res;},fail:(statusCode,message)=>{throw httpError(statusCode,message);},pending:()=>()=>{},actor:r=>({uid:r.user.id,branch:r.user.branchId,emp:r.user.employeeId})};
require.cache[require.resolve('../src/services/sql')]={exports:mock};
require.cache[require.resolve('../src/config/env')]={exports:{JWT_SESSION_MINUTES:480}};
require.cache[require.resolve('../src/models/index.model')]={exports:{
 sequelize:{},
 Usuario:{},
 Sesion:{},
 Empleado:{},
 Sucursal:{},
}};
const req={user:{id:5,branchId:2,employeeId:8}};
const saleCalls=[];
const saleResult={id:19,orderId:20,correlativo:'FCF-0000000001',total:3.39};
require.cache[require.resolve('../src/services/sales.service')]={
  exports:{
    registerSale:async(body,user)=>{
      saleCalls.push({body,user});
      return saleResult;
    },
  },
};
const sales=require('../src/controllers/sales.controller');
const purchaseCalls=[];
const purchaseResult={id:31,supplierId:4,total:22.6};
require.cache[require.resolve('../src/services/purchases.service')]={
  exports:{
    createPurchase:async(body,user)=>{
      purchaseCalls.push({body,user});
      return purchaseResult;
    },
  },
};
const purchases=require('../src/controllers/purchases.controller');
const payrollCalls=[];
const payrollResult={id:9,estado:'GENERADA'};
require.cache[require.resolve('../src/services/payrollOperations.service')]={
  exports:{
    saveEmployee:async(...args)=>{
      payrollCalls.push(['saveEmployee',...args]);
      return payrollResult;
    },
    generatePayroll:async(...args)=>{
      payrollCalls.push(['generatePayroll',...args]);
      return payrollResult;
    },
  },
};
const rrhh=require('../src/controllers/payroll.controller');

function assertPublicError(error,status,message){
  const res={
    status(code){this.statusCode=code;return this;},
    json(body){this.body=body;return this;},
  };
  errorHandler(error,{},res,err=>{throw err;});
  assert.equal(res.statusCode,status);
  assert.deepEqual(res.body,{success:false,message});
}

test('traduce únicamente los códigos SQL de negocio conocidos',()=>{
  const cases=[
    [52002,'Esta caja está deshabilitada. Selecciona otra caja disponible.'],
    [52004,'Esta caja ya tiene un turno abierto.'],
    [52005,'Ya tienes un turno abierto. Ciérralo antes de abrir otro.'],
    [52013,'El turno ya no está abierto. Actualiza el estado de Caja.'],
    [52061,'El turno ya no está abierto. Actualiza el estado de Caja.'],
    [52063,'Los totales cambiaron. Actualiza el resumen y explica cualquier diferencia antes de cerrar.'],
    [56002,'El proveedor ya no está disponible. Selecciona un proveedor activo.'],
    [56008,'Ya existe una compra de este proveedor con ese número de factura.'],
    [56033,'El importe supera el saldo pendiente. Actualiza la factura y revisa el monto.'],
    [57036,'Ya existe un insumo con ese nombre.'],
    [58107,'Ya existe un empleado con ese DUI.'],
    [58108,'Ya existe un empleado con ese correo.'],
  ];
  for(const [number,message] of cases){
    assertPublicError({original:{number,message:'Detalle interno de SQL'}},409,message);
  }
  for(const number of [2601,2627]){
    assertPublicError({parent:{number}},409,'El registro entra en conflicto con datos existentes.');
  }
});

test('los errores inesperados y 3915 no revelan detalles internos',()=>{
  assertPublicError({original:{number:3915,message:'Detalle interno de SQL'}},500,'Error interno del servidor.');
  assertPublicError(Error('Información sensible'),500,'Error interno del servidor.');
  assertPublicError(httpError(500,'Información sensible'),500,'Error interno del servidor.');
  assertPublicError(Object.assign(Error('Contenido de la solicitud'),{status:400}),400,'No se pudo procesar la solicitud.');
});
test('ventas: el controlador delega el contrato del POS al servicio y responde HTTP',async()=>{
 const body={turnoId:7,tipoComprobante:'CF',metodoPago:'efectivo',montoRecibido:5,idempotencyKey:'demo-key',items:[{productId:3,quantity:1}]};
 const res={
   status(code){this.statusCode=code;return this;},
   json(payload){this.payload=payload;return this;},
 };
 await sales.crearVenta({...req,body},res);
 assert.deepEqual(saleCalls.pop(),{body,user:req.user});
 assert.equal(res.statusCode,201);
 assert.deepEqual(res.payload,{success:true,data:saleResult});
});
test('compras: el controlador delega el alta al servicio y mantiene la respuesta HTTP',async()=>{
 const body={supplierId:4,date:'2026-11-29',items:[{inventoryItemId:8,quantityPackages:2,unitsPerPackage:10,packageCost:10}]};
 const res={status(code){this.statusCode=code;return this;},json(payload){this.payload=payload;return this;}};
 await purchases.crearCompra({...req,body},res);
 assert.deepEqual(purchaseCalls.pop(),{body,user:req.user});
 assert.equal(res.statusCode,201);
 assert.deepEqual(res.payload,{success:true,data:purchaseResult});
});
test('RRHH: el controlador delega el alta y generación de planilla al servicio',async()=>{
 const body={nombre:'Prueba',dui:'12345678-9'};
 const employeeResponse={status(code){this.statusCode=code;return this;},json(payload){this.payload=payload;return this;}};
 await rrhh.crearEmpleado({...req,body},employeeResponse);
 assert.deepEqual(payrollCalls.pop(),['saveEmployee',body,req.user]);
 assert.equal(employeeResponse.statusCode,201);
 const period={anio:2024,mes:2,quincena:2};
 const payrollResponse={status(code){this.statusCode=code;return this;},json(payload){this.payload=payload;return this;}};
 await rrhh.generarPlanilla({...req,body:period},payrollResponse);
 assert.deepEqual(payrollCalls.pop(),['generatePayroll',period,req.user]);
 assert.equal(payrollResponse.statusCode,201);
 assert.deepEqual(payrollResponse.payload,{success:true,data:payrollResult});
});
