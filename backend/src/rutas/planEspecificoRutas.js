const express = require('express');
const router = express.Router();
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const { permitirGestionOperativa } = require('../middlewares/permisosOperativos');
const editarEvento = [autenticarToken, autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES', 'PRODUCCION_OPERACIONES', 'COMERCIAL_OPERACIONES')];
const reprogramarEvento = [autenticarToken, autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES')];
const {
  crearPlanEspecifico,
  modificarPlanEspecifico,
  eliminarPlanEspecifico,
  obtenerPlanesEspecificos,
  obtenerRecursosHorario,
  ajustarAsistentes,
  reprogramarFecha 
} = require('../controladores/planEspecificoControlador');

// GET /api/planes-especificos
// Obtiene la lista completa de planes específicos / eventos para el horario compartido
router.get('/', autenticarToken, obtenerPlanesEspecificos); 
router.get('/recursos', autenticarToken, obtenerRecursosHorario);

// POST /api/planes-especificos
router.post('/', ...permitirGestionOperativa, crearPlanEspecifico);

// PUT /api/planes-especificos/:idPE
router.put('/:idPE', ...reprogramarEvento, modificarPlanEspecifico);

// DELETE /api/planes-especificos/:idPE
router.delete('/:idPE', ...permitirGestionOperativa, eliminarPlanEspecifico);


router.put('/:id/ajustar-asistentes', ...editarEvento, ajustarAsistentes);

router.put('/:id/reprogramar-fecha', ...reprogramarEvento, reprogramarFecha);

module.exports = router;