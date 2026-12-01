// Consultas sobre los esquemas de database/01_tables.sql y 02_schemas.sql.
// Todos los parámetros de usuario viajan como parámetros enlazados, no como texto SQL.
const { sequelize } = require('../models/index.model');
const { QueryTypes } = require('sequelize');
const { httpError } = require('../middlewares/errorHandler');
const query = (sql, bind = {}, transaction) => sequelize.query(sql, { bind, type: QueryTypes.SELECT, transaction });
const one = async (...args) => (await query(...args))[0] || null;
const fail = (statusCode, message) => { throw httpError(statusCode, message); };
const paged = (res, data, { page, limit }, total) => res.status(200).json({
  success: true,
  data,
  pagination: {
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  },
});
const id = (v, name='ID') => { const n = Number(v); if (!Number.isSafeInteger(n) || n<1 || n>2147483647) fail(400, `${name} inválido.`); return n; };
const amount = (v, name='Monto') => { if (v === '' || v == null || typeof v === 'boolean' || !Number.isFinite(Number(v)) || Number(v)<0 || Number(v)>999999999999) fail(400, `${name} inválido.`); return Math.round(Number(v)*100)/100; };
const text = (v, name, max, optional=false) => { if(optional && (v == null || v === '')) return null; if(typeof v !== 'string' || !v.trim() || v.trim().length>max) fail(400, `${name} inválido.`); return v.trim(); };
const ok = (res, data, status=200) => res.status(status).json({success:true,data});
const pending = name => (req,res) => res.status(501).json({success:false,message:`${name}: pendiente de adaptar al esquema SQL vigente.`});
const actor = req => ({ uid: req.user.id, branch: req.user.branchId, emp: req.user.employeeId });
module.exports = { query, one, fail, id, amount, text, ok, paged, pending, actor, sequelize };
