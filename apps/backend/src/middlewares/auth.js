const { verify, hasActiveSession, loadPrincipal } = require('../services/session');
async function auth(req,res,next){
  const match=/^Bearer (\S+)$/i.exec(req.headers.authorization || '');
  if(!match) return res.status(401).json({success:false,message:'Token requerido.'});
  let claims;
  try {claims=verify(match[1]);} catch {return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});}
  const branchId = Number(claims.branchId);
  const userId = Number(claims.sub);
  if (!Number.isSafeInteger(userId) || userId <= 0 ||
      String(userId) !== claims.sub ||
      !Number.isSafeInteger(branchId) || branchId <= 0) {
    return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});
  }
  try {
    if (!await hasActiveSession(match[1], userId)) {
      return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});
    }
    const user = await loadPrincipal(userId, branchId);
    if (!user) return res.status(401).json({success:false,message:'Sesión inválida o vencida.'});
    req.user=user;req.token=match[1];return next();
  } catch(error){return next(error);}
}

function requirePasswordChangeComplete(req, res, next) {
  if (req.user?.mustChangePassword) {
    return res.status(403).json({
      success: false,
      message: 'Debes cambiar tu contraseña antes de continuar.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
  }
  return next();
}

module.exports = { auth, requirePasswordChangeComplete };
