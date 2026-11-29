
const express = require('express');
const router = express.Router();

const {
  obtenerAlertas,
  marcarAlertaLeida
} = require('../controladores/alertasControlador');

const {
  autenticarToken,
  autorizarRoles
} = require('../middlewares/auth');

const permitirGestionAlertas = autorizarRoles(
  'GERENTE_GENERAL',
  'JEFE_OPERACIONES',
  'PRODUCCION_OPERACIONES',
  'PERSONAL_EVENTUAL'
);

// Consultar recordatorios y avisos operativos
router.get(
  '/',
  autenticarToken,
  permitirGestionAlertas,
  obtenerAlertas
);

// Marcar una alerta como leída
router.patch(
  '/:id/leida',
  autenticarToken,
  permitirGestionAlertas,
  marcarAlertaLeida
);

module.exports = router;
