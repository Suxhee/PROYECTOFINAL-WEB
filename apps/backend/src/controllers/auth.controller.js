const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { query, one, id, text, fail, ok } = require('../services/sql');
const { hash, issue, principal } = require('../services/session');
async function profile(uid) {
  const row = await one(`SELECT u.id_usuario,u.correo,u.rol,u.id_sucursal,u.id_empleado,e.nombre FROM seguridad.usuario u JOIN rrhh.empleado e ON e.id_empleado=u.id_empleado WHERE u.id_usuario=$uid AND u.activo=1 AND e.activo=1`,{uid});
  if(!row) fail(401,'Usuario no disponible.');
  return {...principal(row),name:row.nombre,email:row.correo};
}
async function iniciarSesion(req,res) {
  const email=text(req.body.email,'Correo',150).toLowerCase();
  const password=req.body.password;
  if(typeof password!=='string' || !password.length || Buffer.byteLength(password)>72) fail(400,'Contraseña inválida.');
  // El hash se obtiene únicamente a través del procedimiento oficial.
  const row=await one('EXEC seguridad.sp_obtener_credencial @correo=$email',{email});
  if(!row || !await bcrypt.compare(password,row.password_hash)) fail(401,'Credenciales inválidas.');
  const user=await profile(row.id_usuario);
  const token=issue(user.id);
  await query('EXEC seguridad.sp_crear_sesion @id_usuario=$uid,@token_hash=$digest,@minutos=$minutes',{uid:user.id,digest:hash(token),minutes:env.JWT_SESSION_MINUTES});
  return ok(res,{user,token});
}
async function registrar(req,res) {
  const email=text(req.body.email,'Correo',150).toLowerCase();
  const password=req.body.password;
  if(typeof password!=='string' || !password.length || Buffer.byteLength(password)>72) fail(400,'Contraseña inválida.');
  if(password.length<12 || Buffer.byteLength(password)>72) fail(400,'Contraseña de 12 a 72 bytes requerida.');
  const role=text(req.body.role,'Rol',20).toUpperCase();
  if(!['ADMIN','GERENTE','CAJERO','BODEGA','COMPRAS','RRHH'].includes(role)) fail(400,'Rol inválido.');
  const row=await one('EXEC seguridad.sp_crear_usuario @id_usuario_solicitante=$uid,@correo=$email,@password_hash=$digest,@rol=$role,@id_sucursal=$branch,@id_empleado=$emp',{uid:req.user.id,email,digest:await bcrypt.hash(password,12),role,branch:id(req.body.branchId),emp:id(req.body.employeeId)});
  return ok(res,{id:row.id_usuario},201);
}
const perfil=async(req,res)=>ok(res,await profile(req.user.id));
const cerrarSesion=async(req,res)=>{await query('EXEC seguridad.sp_cerrar_sesion @token_hash=$digest',{digest:hash(req.token)});return ok(res,null);};
module.exports={iniciarSesion,registrar,perfil,cerrarSesion};
