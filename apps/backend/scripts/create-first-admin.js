// Requiere empleado y sucursal reales ya creados, y ninguna cuenta previa.
require('../src/config/env');
const bcrypt=require('bcryptjs');
const {query,one,sequelize,id}=require('../src/services/sql');
(async()=>{try{
  const email=process.env.ADMIN_EMAIL, password=process.env.ADMIN_PASSWORD;
  if(!email||!password||password.length<12||Buffer.byteLength(password)>72)throw new Error('Configura ADMIN_EMAIL y ADMIN_PASSWORD (12 a 72 bytes) temporalmente.');
  const branch=id(process.env.ADMIN_BRANCH_ID),emp=id(process.env.ADMIN_EMPLOYEE_ID);
  await sequelize.authenticate();
  const result=await one('EXEC seguridad.sp_crear_usuario @correo=$email,@password_hash=$digest,@rol=\'ADMIN\',@id_sucursal=$branch,@id_empleado=$emp',{email,digest:await bcrypt.hash(password,12),branch,emp});
  console.log('Usuario administrador creado:',result?.id_usuario);
}catch(e){console.error('No se pudo crear el administrador:',e.name);process.exitCode=1;}finally{await sequelize.close();}})();
