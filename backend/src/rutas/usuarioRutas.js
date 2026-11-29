var express = require('express');
var router = express.Router();
var { 
  obtenerUsuarios, 
  crearUsuario, 
  modificarUsuario, 
  eliminarUsuario 
} = require('../controladores/usuarioControlador');
var { verificarGerenteGeneral } = require('../middlewares/verificarGerenteGeneral');
var { autenticarToken, autorizarRoles } = require('../middlewares/auth');

var permitirGestionUsuarios = autorizarRoles('GERENTE_GENERAL');
var permitirVerPersonalEventual = autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES');
var permitirCrearUsuarios = autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES');
var limitarCreacionJefe = function(req, res, next) {
  if (req.roles?.includes('GERENTE_GENERAL')) return next();
  if (req.roles?.includes('JEFE_OPERACIONES') && req.body?.rol === 'PERSONAL_EVENTUAL') {
    return next();
  }
  return res.status(403).json({
    exito: false,
    mensaje: 'El Jefe de Operaciones solo puede crear cuentas de Personal Eventual.'
  });
};

// El Jefe de Operaciones solo puede gestionar cuentas de Personal Eventual.
router.get('/', autenticarToken, permitirVerPersonalEventual, obtenerUsuarios);
router.post('/', autenticarToken, permitirCrearUsuarios, limitarCreacionJefe, crearUsuario);
router.put('/:rut', autenticarToken, permitirVerPersonalEventual, modificarUsuario);
router.delete('/:rut', autenticarToken, permitirVerPersonalEventual, eliminarUsuario);

module.exports = router;