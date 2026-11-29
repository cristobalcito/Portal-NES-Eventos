const express = require('express');
const router = express.Router();
const { permitirGestionOperativa } = require('../middlewares/permisosOperativos');
const { obtenerEstadoEquipos } = require('../controladores/estadoEquiposControlador');

router.get('/', ...permitirGestionOperativa, obtenerEstadoEquipos);

module.exports = router;
