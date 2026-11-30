var createError = require('http-errors');
var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');
var cors = require('cors');
require('dotenv').config();
const { revisarAlertasLogisticas } = require('./servicios/cronAlertas');

var indexRouter = require('./rutas/index');
var usersRouter = require('./rutas/users');
var authRouter = require('./rutas/auth');
var clientesRouter = require('./rutas/clientes');
var eventosRouter = require('./rutas/eventos');
var inventarioRouter = require('./rutas/inventario');
var personalRouter = require('./rutas/personal');
var personalExternoRouter = require('./rutas/personalExternoRutas');
var alertasRouter = require('./rutas/alertasRutas');
var catalogoRouter = require('./rutas/catalogoRutas');
var usuariosRouter = require('./rutas/usuarioRutas');
var planEspecificoRouter = require('./rutas/planEspecificoRutas');
var mantencionesRouter = require('./rutas/mantenciones');
var equiposArrendadosRouter = require('./rutas/equiposArrendados');
var estadoEquiposRouter = require('./rutas/estadoEquipos');
var vehiculoRutas = require('./rutas/vehiculoRutas');
var pagosRouter = require('./rutas/pagosRutas');
var reglasEventosRouter = require('./rutas/reglasEventosRutas');

var app = express();

// 1. Middlewares globales SIEMPRE primero
app.use(cors());
app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 2. Rutas de la API
app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use('/api/auth', authRouter);
app.use('/api/clientes', clientesRouter);
app.use('/api/eventos', eventosRouter);
app.use('/api/inventario', inventarioRouter);
app.use('/api/personal', personalRouter);
app.use('/api/personal-externo', personalExternoRouter);
app.use('/api/alertas', alertasRouter);
app.use('/api/catalogo', catalogoRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/planes-especificos', planEspecificoRouter);
app.use('/api/mantenciones', mantencionesRouter);
app.use('/api/equipos-arrendados', equiposArrendadosRouter);
app.use('/api/estado-equipos', estadoEquiposRouter);
app.use('/api/vehiculos', vehiculoRutas);
app.use('/api/pagos', pagosRouter);
app.use('/api/reglas-eventos', reglasEventosRouter);

// 3. Manejador 404 SIEMPRE al final de todas las rutas
app.use(function(req, res, next) {
  next(createError(404));
});

app.use(function(err, req, res, next) {
  console.error('Error de servidor: ', err);
  res.status(err.status || 500).json({
    error: err.message || 'Error interno del servidor'
  });
});

const PORT = process.env.PORT || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Servidor iniciado en puerto ${PORT}`);
    revisarAlertasLogisticas();
  });
}

module.exports = app;
