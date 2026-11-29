const express = require('express');
const router = express.Router();
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const { permitirGestionOperativa } = require('../middlewares/permisosOperativos');
const {
  obtenerMantenciones,
  obtenerMantencion,
  registrarMantencion,
  actualizarMantencion,
  aprobarGastoMantencion,
  finalizarMantencion
} = require('../controladores/mantencionesControlador');

router.get('/', ...permitirGestionOperativa, obtenerMantenciones);
router.get('/:id', ...permitirGestionOperativa, obtenerMantencion);
router.post('/', ...permitirGestionOperativa, registrarMantencion);
router.put('/:id', ...permitirGestionOperativa, actualizarMantencion);
router.patch('/:id/aprobar-gasto', autenticarToken, autorizarRoles('GERENTE_GENERAL'), aprobarGastoMantencion);
router.patch('/:id/finalizar', autenticarToken, autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES'), finalizarMantencion);

module.exports = router;