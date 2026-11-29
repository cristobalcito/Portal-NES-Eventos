const express = require('express');
const router = express.Router();
const { permitirGestionOperativa } = require('../middlewares/permisosOperativos');
const { 
  obtenerInventario, 
  crearProducto, 
  verificarYReservarStock 
} = require('../controladores/inventario.controlador.js');

router.get('/', ...permitirGestionOperativa, obtenerInventario);
router.post('/', ...permitirGestionOperativa, crearProducto);
router.post('/reservar', ...permitirGestionOperativa, verificarYReservarStock);

module.exports = router;