function roles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Auth Required",
      });
    }

    const rolUsuario = String(req.user.rol ?? req.user.role).toUpperCase();

    if (!allowedRoles.map((r) => r.toUpperCase()).includes(rolUsuario)) {
      return res.status(403).json({
        error: "Forbidden user role",
      });
    }

    next();
  };
}

module.exports = { roles };