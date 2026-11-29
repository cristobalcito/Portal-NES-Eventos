const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const vehiculoControlador = require('../controladores/vehiculoControlador');
const { autenticarToken, autorizarRoles } = require('../middlewares/auth');

const carpetaUploads = path.join(__dirname, '../../uploads/vehiculos');
if (!fs.existsSync(carpetaUploads)) {
  fs.mkdirSync(carpetaUploads, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, carpetaUploads),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${file.fieldname}${ext}`);
  }
});

const upload = multer({ storage });
const subirDocumentos = upload.fields([
  { name: 'permisoCirculacion', maxCount: 1 },
  { name: 'revisionTecnica', maxCount: 1 },
  { name: 'antecedentes', maxCount: 1 }
]);

const rolesInternos = autorizarRoles('GERENTE_GENERAL', 'PERSONAL_OPERACIONES');

// Rutas de verificación y opciones
router.get('/verificar-gerente', autenticarToken, autorizarRoles('GERENTE_GENERAL'), (req, res) => {
  res.status(200).json({ exito: true, esGerente: true });
});
router.get('/opciones-reserva', autenticarToken, rolesInternos, vehiculoControlador.obtenerOpcionesReserva);

// CRUD y reservas de vehículos
router.get('/', autenticarToken, rolesInternos, vehiculoControlador.obtenerVehiculos);
router.post('/', autenticarToken, rolesInternos, subirDocumentos, vehiculoControlador.crearVehiculo);
router.post('/:patente/reservar', autenticarToken, rolesInternos, vehiculoControlador.reservarVehiculo);
router.patch('/:patente/mantencion', autenticarToken, rolesInternos, vehiculoControlador.cambiarEstadoMantencion);
router.delete('/reservas/:id', autenticarToken, rolesInternos, vehiculoControlador.cancelarReservaVehiculo);
router.put('/:patente', autenticarToken, rolesInternos, subirDocumentos, vehiculoControlador.modificarVehiculo);
router.delete('/:patente', autenticarToken, rolesInternos, vehiculoControlador.eliminarVehiculo);


module.exports = router;