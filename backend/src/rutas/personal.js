const express = require('express');
const router = express.Router();
const {
  obtenerPersonal,
  crearPersonal,
  asignarPersonalAEvento
} = require('../controladores/personalControlador');
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const permitirAsignarPersonal = autorizarRoles('GERENTE_GENERAL', 'PERSONAL_OPERACIONES');

router.get('/', obtenerPersonal);
router.post('/', crearPersonal);
router.post('/asignar', autenticarToken, permitirAsignarPersonal, asignarPersonalAEvento);

module.exports = router;