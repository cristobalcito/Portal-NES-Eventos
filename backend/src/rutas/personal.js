const express = require('express');
const router = express.Router();
const {
  obtenerPersonal,
  obtenerMisTrabajos,
  confirmarAsistencia,
  crearPersonal,
  asignarPersonalAEvento,
  actualizarAsignacionPersonal,
  eliminarAsignacionPersonal
} = require('../controladores/personalControlador');
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const { permitirGestionOperativa } = require('../middlewares/permisosOperativos');
const permitirAsignarPersonal = autorizarRoles('GERENTE_GENERAL', 'PERSONAL_OPERACIONES');
const permitirPersonalEventual = autorizarRoles('PERSONAL_EVENTUAL');

router.get('/mis-trabajos', autenticarToken, permitirPersonalEventual, obtenerMisTrabajos);
router.patch('/mis-trabajos/:id/confirmar-asistencia', autenticarToken, permitirPersonalEventual, confirmarAsistencia);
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
router.get('/', ...permitirGestionOperativa, obtenerPersonal);
router.post('/', ...permitirGestionOperativa, crearPersonal);
router.post('/asignar', autenticarToken, permitirAsignarPersonal, asignarPersonalAEvento);

module.exports = router;