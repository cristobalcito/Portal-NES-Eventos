const express = require('express');
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const { registrarPagoSimulado, reembolsarPago } = require('../controladores/pagosControlador');

const router = express.Router();

router.post(
  '/eventos/:id/pagar',
  autenticarToken,
  autorizarRoles('CLIENTE'),
  registrarPagoSimulado
);
router.patch(
  '/:id/reembolso',
  autenticarToken,
  autorizarRoles('GERENTE_GENERAL'),
  reembolsarPago
);

module.exports = router;
