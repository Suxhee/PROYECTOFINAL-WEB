const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models/index.model');
const env = require('../config/env');

const ROLES_VALIDOS = ['admin', 'gerente', 'cajero', 'barista']; //roles existentes
const JWT_ISSUER = 'order-system-api';
const JWT_AUDIENCE = 'order-system-web';

//==============================================
//            FUNCIONES AUXILIARES
//==============================================

const firmarToken = (usuario) =>   //crea el token con el ID y el rol del usuario
  jwt.sign({ id: usuario.id, role: usuario.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN || '8h',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

const limpiarUsuario = (usuario) => {  //Devuelve el usuario sin la contraseña para no mandarla al Frontend
  const { password, ...rest } = usuario.toJSON();
  return rest;
};

//==============================================
//                 CONTROLLERS
//==============================================

/* POST /api/auth/register
CREA UN USUARIO NUEVO */
const registrar = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ success: false, message: 'name, email y password son obligatorios' });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ success: false, message: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const existe = await User.findOne({ where: { email } });
    if (existe) {
      return res.status(409).json({ success: false, message: 'El correo ya está registrado' });
    }

    // Solo un admin autenticado puede asignar roles distintos a cajero
    const solicitanteEsAdmin = req.user && req.user.role === 'admin';
    const rolFinal = solicitanteEsAdmin && ROLES_VALIDOS.includes(role) ? role : 'cajero';

    const passwordCifrada = await bcrypt.hash(password, 10);
    const usuario = await User.create({ name, email, password: passwordCifrada, role: rolFinal });

    return res.status(201).json({
      success: true,
      data: { user: limpiarUsuario(usuario), token: firmarToken(usuario) },
    });
  } catch (error) {
    next(error);
  }
};

/*POST /api/auth/login
VALIDA CORREO Y CONTRASEÑA*/ 
const iniciarSesion = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ success: false, message: 'email y password son obligatorios' });
    }

    const usuario = await User.findOne({ where: { email } });
    const passwordValida = usuario ? await bcrypt.compare(password, usuario.password) : false; //revisa si la contra escrita coincide con la cifrada

    if (!usuario || !passwordValida) {
      return res.status(401).json({ success: false, message: 'Credenciales inválidas' });
    }
    if (usuario.active === false) {
      return res.status(403).json({ success: false, message: 'Usuario desactivado' });
    }

    return res.json({
      success: true,
      data: { user: limpiarUsuario(usuario), token: firmarToken(usuario) },
    });
  } catch (error) {
    next(error);
  }
};

/*GET /api/auth/me
DATOS DEL USUARIO QUE TIENE LA SESION INICIADA*/ 
const perfil = async (req, res, next) => {
  try {
    const usuario = await User.findByPk(req.user.id); 
    if (!usuario) {
      return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    }
    return res.json({ success: true, data: limpiarUsuario(usuario) });
  } catch (error) {
    next(error);
  }
};



module.exports = { registrar, iniciarSesion, perfil };