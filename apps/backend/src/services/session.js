const jwt = require('jsonwebtoken');
const { createHash, randomUUID } = require('node:crypto');
const env = require('../config/env');
const issuer = 'origenes-sv-api', audience = 'origenes-sv-web';
const hash = token => createHash('sha256').update(token).digest('hex');
const issue = uid => jwt.sign({sub:String(uid)},env.JWT_SECRET,{algorithm:'HS256',issuer,audience,jwtid:randomUUID(),expiresIn:env.JWT_SESSION_MINUTES*60});
const verify = token => jwt.verify(token,env.JWT_SECRET,{algorithms:['HS256'],issuer,audience});
const principal = row => ({id:row.id_usuario, role:row.rol.toLowerCase(), rol:row.rol, branchId:row.id_sucursal, employeeId:row.id_empleado});
module.exports = { hash, issue, verify, principal };
