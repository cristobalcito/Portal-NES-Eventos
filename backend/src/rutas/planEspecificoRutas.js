const express = require('express');
const router = express.Router();
const { autenticarToken } = require('../middlewares/auth');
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


router.put('/:id/ajustar-asistentes', ajustarAsistentes);

router.put('/:id/reprogramar-fecha', reprogramarFecha);

module.exports = router;