function roles(...allowedRoles){
  const allowed=allowedRoles.map(x=>x.toUpperCase());
  return (req,res,next)=>{
    if(!req.user) return res.status(401).json({success:false,message:'Autenticación requerida.'});
    if(!allowed.includes(req.user.rol)) return res.status(403).json({success:false,message:'No tienes permiso para esta operación.'});
    next();
  };
}
module.exports={roles};
