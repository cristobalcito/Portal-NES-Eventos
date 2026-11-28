const express = require('express');
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');
const router = express.Router();
const {
  obtenerEventos,
  obtenerEventosGestion,
  crearEvento,
  actualizarEvento,
  actualizarAsistencia,
  eliminarEvento,
  importarEventos
} = require('../controladores/eventosControlador');

const autorizarGestionEventos = autorizarRoles('GERENTE_GENERAL', 'PERSONAL_OPERACIONES');

router.get('/', obtenerEventos);
router.get('/gestion', autenticarToken, autorizarGestionEventos, obtenerEventosGestion);
router.post('/', autenticarToken, autorizarGestionEventos, crearEvento);
router.post('/importar', autenticarToken, autorizarGestionEventos, importarEventos);
router.put('/:id', autenticarToken, autorizarGestionEventos, actualizarEvento);
router.patch('/:id/asistencia', autenticarToken, autorizarGestionEventos, actualizarAsistencia);
router.delete('/:id', autenticarToken, autorizarGestionEventos, eliminarEvento);

module.exports = router;