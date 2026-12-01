const test=require('node:test');
const assert=require('node:assert/strict');
const {errorHandler,httpError}=require('../src/middlewares/errorHandler');
// Mock del límite de acceso SQL; verifica contratos, no el motor ni procedimientos.
const calls=[];let rows=[];
let queryError;
async function query(sql,bind){
  calls.push({sql,bind});
  if(queryError && sql.includes(queryError.procedure)) throw queryError.error;
  return rows;
}
const mock={query,one:async(sql,bind)=>{
  if(sql.includes('WHERE dui=$dui') || sql.includes('LOWER(correo)=LOWER($correo)')) return null;
  return (await query(sql,bind))[0]||null;
},id:Number,amount:Number,text:v=>v,ok:(res,data,status=200)=>{res.data=data;res.status=status;return res;},paged:(res,data,{page,limit},total)=>{res.data=data;res.pagination={page,limit,total,pages:Math.ceil(total/limit)};return res;},fail:(statusCode,message)=>{throw httpError(statusCode,message);},pending:()=>()=>{},actor:r=>({uid:r.user.id,branch:r.user.branchId,emp:r.user.employeeId})};
require.cache[require.resolve('../src/services/sql')]={exports:mock};
require.cache[require.resolve('../src/config/env')]={exports:{JWT_SESSION_MINUTES:480}};
require.cache[require.resolve('../src/services/session')]={exports:{
 hash:token=>`hash-${token}`,
 issue:()=>'demo-token',
 loadPrincipal:async id=>({id,branchId:2})
}};
const inv=require('../src/controllers/inventory.controller');
const caja=require('../src/controllers/cashRegister.controller');
const branches=require('../src/controllers/branches.controller');
const sales=require('../src/controllers/sales.controller');
const purchases=require('../src/controllers/purchases.controller');
const auth=require('../src/controllers/auth.controller');
const bcrypt=require('bcryptjs');
const req={user:{id:5,branchId:2,employeeId:8}};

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

test('preserva el 409 de Caja y el 422 por retiro superior al disponible',async()=>{
  rows=[];
  await assert.rejects(caja.cajaActual(req,{}),error=>{
    assertPublicError(error,409,'No hay turno abierto.');
    return true;
  });
  rows=[{id:7}];
  queryError={procedure:'sp_api_movimiento',error:{original:{number:52062}}};
  try {
    const request={...req,body:{turnoId:7,tipo:'retiro',monto:10,concepto:'Prueba'}};
    await assert.rejects(caja.registrarMovimiento(request,{}),error=>{
      assertPublicError(error,422,'El retiro excede el efectivo disponible.');
      return true;
    });
  } finally {
    queryError=undefined;
  }
});

test('57036 al desactivar un insumo informa que no está configurado',async()=>{
  queryError={procedure:'sp_api_desactivar_insumo',error:{original:{number:57036}}};
  try {
    await assert.rejects(inv.eliminarInsumo({...req,params:{id:4}},{}),error=>{
      assertPublicError(error,409,'El insumo no está configurado en esta sucursal.');
      return true;
    });
  } finally {
    queryError=undefined;
  }
});

test('los errores inesperados y 3915 no revelan detalles internos',()=>{
  assertPublicError({original:{number:3915,message:'Detalle interno de SQL'}},500,'Error interno del servidor.');
  assertPublicError(Error('Información sensible'),500,'Error interno del servidor.');
  assertPublicError(httpError(500,'Información sensible'),500,'Error interno del servidor.');
  assertPublicError(Object.assign(Error('Contenido de la solicitud'),{status:400}),400,'No se pudo procesar la solicitud.');
});
test('inventario se limita a la sucursal autenticada',async()=>{rows=[{id:4,name:'Cafe',quantity:3}];const res={};await inv.listarInsumos(req,res);assert.equal(calls.at(-1).bind.branch,2);assert.equal(res.data[0].id,4);});
test('inventario: paginación de movimientos fija sucursal, orden y desplazamiento',async()=>{
 rows=[{total:251}];
 const res={};
 await inv.listarMovimientos({...req,query:{page:'3',limit:'25'}},res);
 const pageQuery=calls.at(-1);
 assert.match(pageQuery.sql,/ORDER BY fecha DESC,id_movimiento DESC\s+OFFSET \$offset ROWS FETCH NEXT \$limit ROWS ONLY/);
 assert.deepEqual(pageQuery.bind,{branch:2,offset:50,limit:25});
 assert.deepEqual(res.pagination,{page:3,limit:25,total:251,pages:11});
});
test('ventas: pagina resultados con orden estable y metadatos',async()=>{
 rows=[{total:251}];
 const res={};
 await sales.listarVentas({...req,query:{page:'3',limit:'25'}},res);
 const pageQuery=calls.at(-1);
 assert.match(pageQuery.sql,/ORDER BY p\.fecha DESC,p\.id_pedido DESC\s+OFFSET \$offset ROWS FETCH NEXT \$limit ROWS ONLY/);
 assert.deepEqual(pageQuery.bind,{branch:2,offset:50,limit:25});
 assert.deepEqual(res.pagination,{page:3,limit:25,total:251,pages:11});
});
test('ventas: rechaza página inválida antes de consultar SQL',async()=>{
 calls.length=0;
 await assert.rejects(sales.listarVentas({...req,query:{page:'0'}},{}),error=>error.statusCode===400);
 assert.equal(calls.length,0);
});
test('inventario: registra insumos mediante el procedimiento SQL',async()=>{rows=[{id_insumo:9},{id:9,name:'Canela'}];const res={};await inv.crearInsumo({...req,body:{name:'Canela',unit:'g'}},res);const registro=calls.findLast(call=>call.sql.includes('sp_api_guardar_insumo'));assert.equal(registro.bind.name,'Canela');assert.equal(res.status,201);});
test('inventario: informa cuando el nombre del insumo ya existe',()=>{const res={status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};errorHandler({original:{number:57036}}, {}, res, error=>{throw error;});assert.equal(res.statusCode,409);assert.equal(res.body.message,'Ya existe un insumo con ese nombre.');});
test('caja cerrada conserva forma de respuesta',async()=>{rows=[];const res={};await caja.estadoCaja(req,res);assert.deepEqual(res.data,{abierta:false,caja:null,ultimoCierre:null});assert.deepEqual(calls.at(-1).bind,{branch:2,emp:8,admin:0});});
test('apertura no permite suplantar al empleado',async()=>{await assert.rejects(caja.abrirCaja({...req,body:{cajeroId:9,montoInicial:20}},{}),e=>e.statusCode===403);});
test('ajuste físico usa el procedimiento y los identificadores de la sesión',async()=>{rows=[{stock_actual:4,diferencia:1}];const res={};await inv.ajustarStock({...req,params:{id:'3'},body:{cantidadReal:4,nota:'Conteo'}},res);assert.match(calls.at(-1).sql,/sp_ajustar_stock/);assert.equal(calls.at(-1).bind.uid,5);assert.equal(calls.at(-1).bind.branch,2);});
test('caja: suma fondo, ventas y movimientos en el efectivo esperado',async()=>{
 rows=[{id:7,montoInicial:50,efectivo:25,tarjeta:10,digital:3,neto:-5,fechaCierre:null}];const res={};await caja.cajaActual(req,res);assert.equal(res.data.efectivoEsperado,70);assert.equal(res.data.tarjetaEsperada,10);assert.equal(res.data.digitalEsperado,3);
});
test('historial y cajas activas respetan rol y sucursal',async()=>{rows=[];await caja.listarCierres({...req,user:{...req.user,role:'admin'}},{});assert.equal(calls.at(-1).bind.admin,1);assert.match(calls.at(-1).sql,/fecha_cierre IS NOT NULL/);await caja.listarActivas({...req,user:{...req.user,role:'cajero'}},{});assert.equal(calls.at(-1).bind.admin,0);assert.match(calls.at(-1).sql,/fecha_cierre IS NULL/);});
test('actividad de turno valida acceso y pagina sin confundir una página vacía con un turno inexistente',async()=>{
 rows=[{id_turno:17,total:1}];
 const res={};
 await caja.listarActividad({...req,params:{id:'17'},query:{page:'2',limit:'25'}},res);
 assert.deepEqual(res.pagination,{page:2,limit:25,total:1,pages:1});
 assert.match(calls.at(-1).sql,/ORDER BY actividad\.fecha DESC, actividad\.tipo, actividad\.id DESC\s+OFFSET \$offset ROWS FETCH NEXT \$limit ROWS ONLY/);
 assert.equal(calls.at(-1).bind.offset,25);
});
test('movimientos: rechazo de turno ajeno y uso de procedimiento SQL',async()=>{rows=[{id:7}];await assert.rejects(caja.registrarMovimiento({...req,body:{turnoId:8,tipo:'retiro',monto:5,concepto:'Prueba'}},{}),e=>e.statusCode===409);rows=[{id:7,id_movimiento:11}];await caja.registrarMovimiento({...req,body:{turnoId:7,tipo:'ingreso',monto:5,concepto:'Prueba'}},{});assert.ok(calls.some(c=>c.sql.includes('sp_api_movimiento')&&c.bind.uid===5&&c.bind.turno===7));});
const rrhh=require('../src/controllers/payroll.controller');
test('RRHH: crea empleado por procedimiento y devuelve el registro de la sucursal activa',async()=>{
 rows=[{id_empleado:12,id:12,nombre:'Prueba'}];const res={};await rrhh.crearEmpleado({...req,body:{nombre:'Prueba',dui:'12345678-9',correo:'prueba@example.test',cargo:'cajero',salarioMensual:600,fechaIngreso:'2025-01-01'}},res);assert.equal(res.status,201);assert.ok(calls.some(c=>c.sql.includes('sp_api_guardar_empleado')&&c.bind.uid===5&&c.bind.branch===2&&c.bind.correo==='prueba@example.test'));
});
test('RRHH: el registro no envia el parametro de recolocacion a la firma antigua',async()=>{
 rows=[{id_empleado:13,id:13,nombre:'Alta compatible'}];const res={};
 await rrhh.crearEmpleado({...req,body:{nombre:'Alta compatible',dui:'12345678-9',correo:'alta@example.test',cargo:'cajero',salarioMensual:700,fechaIngreso:'2025-01-01',branchId:2}},res);
 const registro=calls.findLast(c=>c.sql.includes('sp_api_guardar_empleado'));
 assert.equal(res.status,201);
 assert.match(registro.sql,/@employee=\$employee/);
 assert.doesNotMatch(registro.sql,/destination_branch/);
 assert.equal(registro.bind.destination,2);
});
test('RRHH: edita sin trasladar usando la firma compatible',async()=>{
 rows=[{id:14,id_empleado:14,nombre:'Edicion',dui:'12345678-9',correo:'edicion@example.test',cargo:'cajero',salarioMensual:650,fechaIngreso:'2025-01-01',activo:true,branchId:2}];
 const res={};
 await rrhh.actualizarEmpleado({...req,params:{id:'14'},body:{nombre:'Edicion',dui:'12345678-9',correo:'edicion@example.test',cargo:'cajero',salarioMensual:650,fechaIngreso:'2025-01-01',activo:true,branchId:2}},res);
 const registro=calls.findLast(c=>c.sql.includes('sp_api_guardar_empleado'));
 assert.equal(res.status,200);
 assert.doesNotMatch(registro.sql,/destination_branch/);
});
test('RRHH: recoloca con destino distinto usando la firma ampliada',async()=>{
 rows=[{id:15,id_empleado:15,nombre:'Traslado',dui:'12345678-9',correo:'traslado@example.test',cargo:'cajero',salarioMensual:650,fechaIngreso:'2025-01-01',activo:true,branchId:2}];
 const res={};
 await rrhh.actualizarEmpleado({...req,params:{id:'15'},body:{nombre:'Traslado',dui:'12345678-9',correo:'traslado@example.test',cargo:'cajero',salarioMensual:650,fechaIngreso:'2025-01-01',activo:true,branchId:3}},res);
 const registro=calls.findLast(c=>c.sql.includes('sp_api_guardar_empleado'));
 assert.equal(res.status,200);
 assert.match(registro.sql,/destination_branch=\$destination/);
 assert.equal(registro.bind.destination,3);
});
test('RRHH: la quincena seleccionada se traduce al rango de fechas, sin salario mensual en frontend',async()=>{
 rows=[{id_planilla:9,id:9,regla_version:'QUINCENA-ACADEMICA:1,2,3',salarioQuincenal:300}];const res={};await rrhh.generarPlanilla({...req,body:{anio:2024,mes:2,quincena:2}},res);assert.equal(res.status,201);assert.ok(calls.some(c=>c.sql.includes('sp_api_generar_periodo')&&c.bind.branch===2&&c.bind.start==='2024-02-16'&&c.bind.end==='2024-02-29'));assert.equal(res.data.calculoAcademico,true);
});
test('sucursales: admin lista todas y conserva el estado booleano',async()=>{
 rows=[{id:2,name:'Norte',address:'Calle 1',department:'San Salvador',active:1}];
 const res={};
 await branches.listarSucursales({...req,user:{...req.user,role:'admin',assignedBranchId:1}},res);
 assert.deepEqual(calls.at(-1).bind,{admin:1,assigned:1});
 assert.equal(res.data[0].active,true);
});
test('sucursales: detalle de usuario normal queda limitado a su asignada',async()=>{
 rows=[];
 await assert.rejects(
  branches.obtenerSucursal({...req,user:{...req.user,role:'cajero',assignedBranchId:2},params:{id:'3'}},{}),
  error=>error.statusCode===404
 );
 assert.deepEqual(calls.at(-1).bind,{admin:0,assigned:2,branch:3});
});
test('ventas: registra el contrato del POS con sucursal, turno e idempotencia',async()=>{
 rows=[{id_factura_pedido:19,id_pedido:20,correlativo:'FCF-0000000001',fecha:'2026-11-29',subtotal:3,iva:0.39,total:3.39,tipoDocumento:'FCF',metodoPago:'EFECTIVO',montoRecibido:5,cambio:1.61,productId:3,name:'Cafe',quantity:1,price:3.39}];
 const res={};
 await sales.crearVenta({...req,body:{turnoId:7,tipoComprobante:'CF',metodoPago:'efectivo',montoRecibido:5,idempotencyKey:'demo-key',items:[{productId:3,quantity:1}]}},res);
 const registro=calls.findLast(call=>call.sql.includes('sp_api_registrar_venta'));
 assert.equal(registro.bind.uid,5);
 assert.equal(registro.bind.branch,2);
 assert.equal(registro.bind.turnId,7);
 assert.deepEqual(JSON.parse(registro.bind.items),[{productId:3,quantity:1}]);
 assert.equal(res.data.pago.cambio,1.61);
 assert.equal(res.data.productos[0].nombre,'Cafe');
});
test('compras: registra el detalle en unidades de paquete y valida fechas fuera de SQL DATE',async()=>{
 rows=[{id_compra_inventario:31,id:31,supplierId:4,supplierName:'Proveedor',branchId:2,documentNumber:'F-31',documentType:'factura',category:'costo',date:'2026-11-29',subtotal:20,iva:2.6,total:22.6,paymentCondition:'credito',paymentStatus:'pendiente',dueDate:'2026-12-29',balanceDue:22.6}];
 const res={};
 await purchases.crearCompra({...req,body:{supplierId:4,date:'2026-11-29',documentNumber:'F-31',documentType:'factura',category:'costo',paymentCondition:'credito',creditDays:30,items:[{inventoryItemId:8,quantityPackages:2,unitsPerPackage:10,packageCost:10}]}},res);
 const registro=calls.findLast(call=>call.sql.includes('sp_api_registrar_compra'));
 assert.deepEqual(JSON.parse(registro.bind.items),[{inventoryItemId:8,quantityPackages:2,unitsPerPackage:10,packageCost:10}]);
 assert.equal(registro.bind.dueDate,'2026-12-29');
 await assert.rejects(purchases.crearCompra({...req,body:{supplierId:4,date:'9999-12-31',documentNumber:'F-32',documentType:'factura',category:'costo',paymentCondition:'credito',creditDays:1,items:[{inventoryItemId:8,quantityPackages:2,unitsPerPackage:10,packageCost:10}]}},{}),error=>error.statusCode===400);
});
test('registro almacena el hash de la contraseña elegida',async()=>{
 rows=[{id_usuario:77}];
 const res={};
 const password='MiClaveSegura-2026!';
 await auth.registrar({...req,body:{email:'demo@example.test',password,role:'CAJERO',branchId:2,employeeId:8}},res);
 const registro=calls.findLast(call=>call.sql.includes('sp_crear_usuario'));
 assert.ok(await bcrypt.compare(password,registro.bind.passwordHash));
 assert.equal(await bcrypt.compare('123',registro.bind.passwordHash),false);
 assert.equal(res.status,201);
});
test('registro rechaza contraseñas menores a 12 bytes',async()=>{
 calls.length=0;
 await assert.rejects(
  auth.registrar({...req,body:{email:'demo@example.test',password:'123',role:'CAJERO',branchId:2,employeeId:8}},{}),
  error=>error.statusCode===400
 );
 assert.equal(calls.length,0);
});
test('registro rechaza contraseñas que superan 72 bytes',async()=>{
 calls.length=0;
 await assert.rejects(
  auth.registrar({...req,body:{email:'demo@example.test',password:'a'.repeat(73),role:'CAJERO',branchId:2,employeeId:8}},{}),
  error=>error.statusCode===400
 );
 assert.equal(calls.length,0);
});
