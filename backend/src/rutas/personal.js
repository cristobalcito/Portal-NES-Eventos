const express = require('express');
const router = express.Router();
const {
  obtenerPersonal,
  obtenerMisTrabajos,
  crearPersonal,
  asignarPersonalAEvento,
  actualizarAsignacionPersonal,
  eliminarAsignacionPersonal
} = require('../controladores/personalControlador');
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const permitirAsignarPersonal = autorizarRoles('GERENTE_GENERAL', 'PERSONAL_OPERACIONES');
const permitirPersonalEventual = autorizarRoles('PERSONAL_EVENTUAL');

router.get('/mis-trabajos', autenticarToken, permitirPersonalEventual, obtenerMisTrabajos);
router.patch(
  '/asignaciones/:id',
  autenticarToken,
  permitirAsignarPersonal,
  actualizarAsignacionPersonal
);
router.delete(
  '/asignaciones/:id',
  autenticarToken,
  permitirAsignarPersonal,
  eliminarAsignacionPersonal
);
router.get('/', obtenerPersonal);
router.post('/', crearPersonal);
router.post('/asignar', autenticarToken, permitirAsignarPersonal, asignarPersonalAEvento);

module.exports = router;