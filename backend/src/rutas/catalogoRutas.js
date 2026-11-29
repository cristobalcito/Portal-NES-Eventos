const express = require('express');
const router = express.Router();
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const gestionarPlanes = [autenticarToken, autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES')];
const { 
  obtenerPlanesBase, 
  crearPlanBase, 
  modificarPlanBase, 
  eliminarPlanBase 
} = require('../controladores/catalogoControlador');

// GET /api/catalogo/planes-base
router.get('/planes-base', obtenerPlanesBase);

// POST /api/catalogo/plan-base
router.post('/plan-base', ...gestionarPlanes, crearPlanBase);

// PUT /api/catalogo/plan-base/:idPL
router.put('/plan-base/:idPL', ...gestionarPlanes, modificarPlanBase);

// DELETE /api/catalogo/plan-base/:idPL
router.delete('/plan-base/:idPL', ...gestionarPlanes, eliminarPlanBase);

module.exports = router;