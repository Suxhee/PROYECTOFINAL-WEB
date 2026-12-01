const sqlBusinessMessages = new Map([
  [52002, 'Esta caja está deshabilitada. Selecciona otra caja disponible.'],
  [52004, 'Esta caja ya tiene un turno abierto.'],
  [52005, 'Ya tienes un turno abierto. Ciérralo antes de abrir otro.'],
  [52013, 'El turno ya no está abierto. Actualiza el estado de Caja.'],
  [52061, 'El turno ya no está abierto. Actualiza el estado de Caja.'],
  [52063, 'Los totales cambiaron. Actualiza el resumen y explica cualquier diferencia antes de cerrar.'],
  [56002, 'El proveedor ya no está disponible. Selecciona un proveedor activo.'],
  [56008, 'Ya existe una compra de este proveedor con ese número de factura.'],
  [56033, 'El importe supera el saldo pendiente. Actualiza la factura y revisa el monto.'],
  [57036, 'Ya existe un insumo con ese nombre.'],
  [58105, 'La sucursal destino no existe o está inactiva.'],
  [58106, 'El empleado tiene un turno abierto y no puede ser recolocado.'],
  [58107, 'Ya existe un empleado con ese DUI.'],
  [58108, 'Ya existe un empleado con ese correo.'],
  [58109, 'El empleado no tiene una asignación activa única.'],
]);
const publicMessage = Symbol('publicMessage');

function errorHandler(error,req,res,next){
  if(res.headersSent) return next(error);
  const number=error.original?.number ?? error.parent?.number;
  let status=Number(error.statusCode || error.status || 500);
  const uniqueConflict = [2601, 2627].includes(number);
  const invalidData = [515, 547, 2628, 8152].includes(number);
  if(uniqueConflict) status=409;
  else if(invalidData) status=400;
  else if([51002,51003,51004,52014].includes(number)) status=403;
  else if(number>=51000 && number<59000) status=409;
  if(!Number.isInteger(status)||status<400||status>599) status=500;
  let message = 'No se pudo procesar la solicitud.';
  if (status >= 500) {
    console.error('Error interno del servidor.', { status, sqlNumber: Number.isInteger(number) ? number : undefined });
    message = 'Error interno del servidor.';
  } else if (error[publicMessage] && number == null) {
    message = error.message;
  } else if (sqlBusinessMessages.has(number)) {
    message = sqlBusinessMessages.get(number);
  } else if (number >= 51000 && number < 59000) {
    message = 'La operación fue rechazada por las reglas de la base de datos.';
  } else if (uniqueConflict || status === 409) {
    message = 'El registro entra en conflicto con datos existentes.';
  } else if (invalidData) {
    message = 'Datos incompatibles con el esquema SQL.';
  }
  res.status(status).json({success:false,message});
}
function asyncHandler(fn){return (req,res,next)=>Promise.resolve().then(()=>fn(req,res,next)).catch(next);}
function httpError(statusCode,message){return Object.assign(new Error(message),{statusCode,[publicMessage]:true});}
module.exports={errorHandler,asyncHandler,httpError};
