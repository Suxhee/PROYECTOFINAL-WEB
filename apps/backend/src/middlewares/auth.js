const { one } = require('../services/sql');
const { verify, hash, loadPrincipal } = require('../services/session');
async function auth(req,res,next){
  const match=/^Bearer (\S+)$/i.exec(req.headers.authorization || '');
  if(!match) return res.status(401).json({success:false,message:'Token requerido.'});
  let claims;
  try {claims=verify(match[1]);} catch {return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});}
  const branchId = Number(claims.branchId);
  if (!claims.sub || !Number.isSafeInteger(branchId) || branchId <= 0) {
    return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});
  }
  try {
    const row=await one('EXEC seguridad.sp_validar_sesion @token_hash=$digest',{digest:hash(match[1])});
    if(!row || String(row.id_usuario)!==claims.sub) return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});
    const user = await loadPrincipal(row.id_usuario, branchId);
    if (!user) return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});
    req.user=user;req.token=match[1];next();
  } catch(error){next(error);}
}
module.exports={auth};
