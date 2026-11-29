const express = require('express');
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const router = express.Router();
const {
  obtenerEventos,
  obtenerEventosGestion,
  obtenerEventosCliente,
  confirmarActaConformidad,
  responderEncuesta,
  crearEvento,
  actualizarEvento,
  actualizarAsistencia,
  eliminarEvento,
  importarEventos
} = require('../controladores/eventosControlador');

const autorizarGestionEventos = autorizarRoles('GERENTE_GENERAL', 'PERSONAL_OPERACIONES');
const autorizarCliente = autorizarRoles('CLIENTE');

router.get('/', autenticarToken, autorizarGestionEventos, obtenerEventos);
router.get('/gestion', autenticarToken, autorizarGestionEventos, obtenerEventosGestion);
router.get('/mis-eventos', autenticarToken, autorizarCliente, obtenerEventosCliente);
router.post('/:id/acta-conformidad', autenticarToken, autorizarCliente, confirmarActaConformidad);
router.post('/:id/encuesta', autenticarToken, autorizarCliente, responderEncuesta);
router.post('/', autenticarToken, autorizarGestionEventos, crearEvento);
router.post('/importar', autenticarToken, autorizarGestionEventos, importarEventos);
router.put('/:id', autenticarToken, autorizarRoles('GERENTE_GENERAL', 'JEFE_OPERACIONES', 'PRODUCCION_OPERACIONES', 'COMERCIAL_OPERACIONES'), actualizarEvento);
router.patch('/:id/asistencia', autenticarToken, autorizarGestionEventos, actualizarAsistencia);
router.delete('/:id', autenticarToken, autorizarGestionEventos, eliminarEvento);

module.exports = router;