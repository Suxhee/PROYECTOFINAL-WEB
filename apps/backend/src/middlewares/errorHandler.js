function errorHandler(error,req,res,next){
  if(res.headersSent) return next(error);
  const number=error.original?.number ?? error.parent?.number;
  let status=Number(error.statusCode || error.status || 500);
  if([2601,2627,57036].includes(number)) status=409;
  else if([515,547,2628,8152].includes(number)) status=400;
  else if([51002,51003,51004,52014].includes(number)) status=403;
  else if(number>=51000 && number<59000) status=409;
  if(!Number.isInteger(status)||status<400||status>599) status=500;
  // No devolver consultas, contraseñas o detalles internos del motor.
  if(status>=500) console.error(error.original?.message || error.message);
  const message=status>=500?'Error interno del servidor.':number===57036?'Ya existe un insumo con ese nombre.':number>=51000 && number<59000?'La operación fue rechazada por las reglas de la base de datos.':status===409?'El registro entra en conflicto con datos existentes.':[515,547,2628,8152].includes(number)?'Datos incompatibles con el esquema SQL.':error.message;
  res.status(status).json({success:false,message});
}
function asyncHandler(fn){return (req,res,next)=>Promise.resolve().then(()=>fn(req,res,next)).catch(next);}
function httpError(statusCode,message){return Object.assign(new Error(message),{statusCode});}
module.exports={errorHandler,asyncHandler,httpError};
