const express = require('express');
const router = express.Router();
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const editarEvento = [autenticarToken, autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES', 'PRODUCCION_OPERACIONES', 'COMERCIAL_OPERACIONES')];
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
router.post('/', crearPlanEspecifico);

// PUT /api/planes-especificos/:idPE
router.put('/:idPE', modificarPlanEspecifico);

// DELETE /api/planes-especificos/:idPE
router.delete('/:idPE', eliminarPlanEspecifico);


router.put('/:id/ajustar-asistentes', ...editarEvento, ajustarAsistentes);

router.put('/:id/reprogramar-fecha', ...editarEvento, reprogramarFecha);

module.exports = router;