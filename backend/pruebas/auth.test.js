var express = require('express');
var request = require('supertest');
var bcrypt = require('bcryptjs');
var jwt = require('jsonwebtoken');

jest.mock('../src/infraestructura/prisma', function() {
  var colecciones = {};
  var metodos = ['findMany', 'findUnique', 'findFirst', 'create', 'update', 'updateMany', 'delete', 'deleteMany', 'upsert'];
  metodos.forEach(function(metodo) {
    colecciones[metodo] = jest.fn();
  });

  var mock = {
    usuario: colecciones.usuario || {
      findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(), deleteMany: jest.fn()
    },
    gerenteGeneral: { findUnique: jest.fn(), create: jest.fn(), deleteMany: jest.fn() },
    personalOperaciones: { findUnique: jest.fn(), create: jest.fn(), deleteMany: jest.fn() },
    personalEventual: {
      findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), deleteMany: jest.fn()
    },
    cliente: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]), create: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
    curriculumPersonal: { findUnique: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
    planBase: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
    planEspecifico: {
      findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), delete: jest.fn()
    },
    inventario: {
      findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), create: jest.fn(), update: jest.fn()
    },
    asignacionInventarioEvento: {
      findMany: jest.fn().mockResolvedValue([]), create: jest.fn(), deleteMany: jest.fn()
    },
    mantencion: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    equipoArrendado: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
    proveedor: { upsert: jest.fn() },
    vehiculo: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn() },
    reservaVehiculo: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn(), create: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
    asignacionPersonal: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
    pagoEvento: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    equipamiento: { findMany: jest.fn().mockResolvedValue([]) },
    alerta: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    encuestaSatisfaccion: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    $transaction: jest.fn()
  };
  return mock;
});

jest.mock('@prisma/client', function() {
  return {
    PrismaClient: function() {
      return require('../src/infraestructura/prisma');
    }
  };
});

jest.mock('../src/servicios/alertasOperativasServicio', function() {
  return {
    CRUCE_AGENDA: 'CRUCE_AGENDA', STOCK_BAJO: 'STOCK_BAJO', MANTENCION_PENDIENTE: 'MANTENCION_PENDIENTE',
    TIPOS_OPERATIVOS: ['CRUCE_AGENDA', 'STOCK_BAJO', 'MANTENCION_PENDIENTE'],
    actualizarAlertasTrasGuardar: jest.fn().mockResolvedValue(undefined),
    actualizarAlertasOperativas: jest.fn().mockResolvedValue(undefined)
  };
});

jest.mock('../src/servicios/alertasServicio', function() {
  return { generarAlertasLogisticas: jest.fn().mockResolvedValue([]) };
});

jest.mock('../src/servicios/permisosServicio', function() {
  return {
    obtenerRolUsuario: jest.fn().mockResolvedValue({ nombre: 'Gerente', gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null }),
    puedeFinalizarMantencion: jest.fn().mockReturnValue(true)
  };
});

jest.mock('../src/servicios/cronAlertas', function() {
  return { revisarAlertasLogisticas: jest.fn() };
});

jest.mock('../src/servicios/reglasEventosServicio', function() {
  return {
    calcularCambioFecha: jest.fn().mockReturnValue({ permitido: true, recargo: 0, requiereConfirmacion: false, mensaje: '' }),
    calcularCambioInvitados: jest.fn().mockReturnValue({ permitido: true, requiereConfirmacion: false, mensaje: '' })
  };
});

var prisma = require('../src/infraestructura/prisma');
var appProduccion = require('../src/index');
var jwtSecret = require('../src/infraestructura/jwt').getJwtSecret();
var authRouter = require('../src/rutas/auth');
var clientesRouter = require('../src/rutas/clientes');
var catalogoRouter = require('../src/rutas/catalogoRutas');
var eventosRouter = require('../src/rutas/eventos');
var inventarioRouter = require('../src/rutas/inventario');
var personalRouter = require('../src/rutas/personal');
var personalExternoRouter = require('../src/rutas/personalExternoRutas');
var alertasRouter = require('../src/rutas/alertasRutas');
var planesRouter = require('../src/rutas/planEspecificoRutas');
var mantencionesRouter = require('../src/rutas/mantenciones');
var arrendadosRouter = require('../src/rutas/equiposArrendados');
var estadoEquiposRouter = require('../src/rutas/estadoEquipos');
var vehiculosRouter = require('../src/rutas/vehiculoRutas');
var usuariosRouter = require('../src/rutas/usuarioRutas');
var reglasRouter = require('../src/rutas/reglasEventosRutas');
var pagosRouter = require('../src/rutas/pagosRutas');
var { normalizarRut } = require('../src/servicios/rutServicio');

var app = express();
app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api/clientes', clientesRouter);
app.use('/api/catalogo', catalogoRouter);
app.use('/api/eventos', eventosRouter);
app.use('/api/inventario', inventarioRouter);
app.use('/api/personal', personalRouter);
app.use('/api/personal-externo', personalExternoRouter);
app.use('/api/alertas', alertasRouter);
app.use('/api/planes-especificos', planesRouter);
app.use('/api/mantenciones', mantencionesRouter);
app.use('/api/equipos-arrendados', arrendadosRouter);
app.use('/api/estado-equipos', estadoEquiposRouter);
app.use('/api/vehiculos', vehiculosRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/reglas-eventos', reglasRouter);
app.use('/api/pagos', pagosRouter);
app.use(function(error, req, res, next) {
  res.status(error.status || 500).json({ error: error.message || 'Error interno del servidor' });
});

function crearToken(rut, rol) {
  return jwt.sign({ rut: rut, rol: rol }, jwtSecret, { expiresIn: '8h' });
}

function prepararUsuarioRol(rol) {
  const especialidadPorRol = {
    JEFE_OPERACIONES: 'jefe',
    PRODUCCION_OPERACIONES: 'produccion',
    COMERCIAL_OPERACIONES: 'comercial'
  };
  prisma.usuario.findUnique.mockResolvedValueOnce({
    gerenteGeneral: rol === 'GERENTE_GENERAL' ? { rut: '12345678-5' } : null,
    personalOperaciones: especialidadPorRol[rol]
      ? { rut: '11111111-1', especialidad: especialidadPorRol[rol] }
      : null,
    personalEventual: rol === 'PERSONAL_EVENTUAL' ? { rut: '11111111-1' } : null,
    cliente: rol === 'CLIENTE' ? { rut: '18765432-7' } : null
  });
}

function solicitudConRol(solicitud, rol) {
  prepararUsuarioRol(rol);
  const rut = rol === 'GERENTE_GENERAL'
    ? '12345678-5'
    : rol === 'CLIENTE'
      ? '18765432-7'
      : '11111111-1';
  return solicitud.set('Authorization', 'Bearer ' + crearToken(rut, rol));
}

function resetearMocksPrisma() {
  Object.values(prisma).forEach((modelo) => {
    if (!modelo || typeof modelo !== 'object') return;
    Object.values(modelo).forEach((metodo) => {
      if (typeof metodo === 'function' && metodo.mockReset) metodo.mockReset();
    });
  });
}

var reporteValidaciones = [];

const esEndpointPrincipal = (endpoint) =>
  /^\/api\/(eventos|planes-especificos|pagos)(\/|$)/.test(endpoint) ||
  /^\/api\/(alertas|inventario\/reservar)(\/|$)/.test(endpoint) ||
  /^\/api\/vehiculos\/(opciones-reserva|reservas\/|[^/]+\/reservar)/.test(endpoint) ||
  /^\/api\/personal\/(asignar|mis-trabajos|asignaciones)(\/|$)/.test(endpoint);

function registrarCaso(endpoint, campo, valor, limite, esperado, resultado, detalles) {
  reporteValidaciones.push({
    endpoint: endpoint,
    grupo: esEndpointPrincipal(endpoint)
      ? 'Principal · informe'
      : 'Complementaria',
    campo: campo,
    valor: String(valor),
    limite: limite,
    esperado: esperado,
    resultadoHTTP: resultado,
    clasificacion: (typeof resultado === 'number' && (resultado === 200 || resultado === 201 || resultado === 204)) || resultado === '12345678-5' || resultado === '11111112-K'
      ? 'VÁLIDO'
      : 'INVÁLIDO',
    detalle: detalles || ''
  });
}

afterAll(function() {
  const columnasReporte = (casos) => casos.map(function(caso) {
    return {
      Endpoint: caso.endpoint,
      Campo: caso.campo,
      Valor: caso.valor,
      'Límite/Regla': caso.limite,
      Esperado: caso.esperado,
      HTTP: caso.resultadoHTTP,
      Resultado: caso.clasificacion,
      Detalle: caso.detalle
    };
  });
  const principales = reporteValidaciones.filter((caso) => caso.grupo === 'Principal · informe');
  const complementarias = reporteValidaciones.filter((caso) => caso.grupo === 'Complementaria');

  console.log(`\n=== PRUEBAS PRINCIPALES · INFORME (${principales.length} casos registrados) ===`);
  console.table(columnasReporte(principales));
  console.log(`\n=== PRUEBAS COMPLEMENTARIAS (${complementarias.length} casos registrados) ===`);
  console.table(columnasReporte(complementarias));
});

describe('Caja blanca - utilidades y normalización', function() {
  test('normaliza RUT con puntos e guion', function() {
    var resultado = normalizarRut('12.345.678-5');
    expect(resultado).toBe('12345678-5');
    registrarCaso('normalizarRut()', 'RUT', '12.345.678-5', '7-8 dígitos + DV válido', '12345678-5', resultado || 'null', 'Formato válido con puntos y guion');
  });

  test('normaliza K a mayúscula', function() {
    var resultado = normalizarRut('11111112-k');
    expect(resultado).toBe('11111112-K');
    registrarCaso('normalizarRut()', 'RUT', '11111112-k', 'DV válido: número o K', '11111112-K', resultado || 'null', 'K se convierte a mayúscula');
  });

  test('rechaza RUT inválido', function() {
    var casos = ['12.345.678-9', '1234abc-9', ''];
    casos.forEach(function(valor) {
      var resultado = normalizarRut(valor);
      expect(resultado).toBeNull();
      registrarCaso('normalizarRut()', 'RUT', valor || '(vacío)', '7-8 dígitos + DV coincidente', 'null', resultado || 'null', 'Valor inválido rechazado');
    });
  });
});

describe('Caja negra - autenticación y registro', function() {
  beforeEach(function() {
    jest.clearAllMocks();
    prisma.usuario.findFirst.mockResolvedValue(null);
  });

  test('login válido retorna 200, token y rol cliente sin contraseña', async function() {
    var hashReal = await bcrypt.hash('claveSegura123', 10);
    prisma.usuario.findFirst.mockResolvedValue({
      rut: '12345678-5', nombre: 'Camila Soto', email: 'camila@nes-eventos.cl', password: hashReal,
      gerenteGeneral: null, personalOperaciones: null,
      cliente: { rut: '12345678-5', fono: '+56912345678' }, personalEventual: null
    });

    var res = await request(app).post('/api/auth/login').send({ email: 'camila@nes-eventos.cl', password: 'claveSegura123' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body.usuario.rol).toBe('CLIENTE');
    expect(res.body.usuario.password).toBeUndefined();
    registrarCaso('/api/auth/login', 'credenciales', 'email válido + contraseña válida', 'Usuario existente + contraseña coincidente', 200, res.statusCode, 'Login válido');
  });

  test('login con contraseña incorrecta retorna 401', async function() {
    prisma.usuario.findFirst.mockResolvedValue({
      rut: '12345678-5', password: await bcrypt.hash('claveCorrecta', 10), cliente: { rut: '12345678-5' }
    });
    var res = await request(app).post('/api/auth/login').send({ email: 'camila@nes-eventos.cl', password: 'incorrecta' });
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toBe('Credenciales inválidas');
    registrarCaso('/api/auth/login', 'password', 'incorrecta', 'Debe coincidir con el hash almacenado', 401, res.statusCode, 'Contraseña rechazada');
  });

  test('login con usuario inexistente retorna 401', async function() {
    var res = await request(app).post('/api/auth/login').send({ email: 'nadie@nes.cl', password: 'clave' });
    expect(res.statusCode).toBe(401);
    registrarCaso('/api/auth/login', 'usuario', 'nadie@nes.cl', 'Debe existir en la base de datos', 401, res.statusCode, 'Usuario inexistente');
  });

  test('registro crea cliente y retorna 201', async function() {
    prisma.$transaction.mockImplementation(async function(callback) {
      var tx = {
        usuario: { create: jest.fn().mockResolvedValue({ rut: '18765432-7', nombre: 'Diego Morales', email: 'diego@correo.cl' }) },
        cliente: { create: jest.fn().mockResolvedValue({ rut: '18765432-7', fono: '+56987654321' }) }
      };
      return callback(tx);
    });

    var res = await request(app).post('/api/auth/registro').send({
      nombre: 'Diego Morales', rut: '18.765.432-7', email: 'diego@correo.cl', fono: '+56987654321', password: 'password123'
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.usuario.rol).toBe('CLIENTE');
    expect(res.body.usuario.rut).toBe('18765432-7');
    registrarCaso('/api/auth/registro', 'datos', 'RUT 18765432-7 + todos los campos', 'Todos los obligatorios + RUT válido', 201, res.statusCode, 'Registro válido');
  });

  test('registro rechaza campos incompletos', async function() {
    var res = await request(app).post('/api/auth/registro').send({ nombre: 'Diego', rut: '18765432-7' });
    expect(res.statusCode).toBe(400);
    registrarCaso('/api/auth/registro', 'campos obligatorios', 'nombre + RUT, sin email/fono/password', 'nombre, RUT, email, fono y password obligatorios', 400, res.statusCode, 'Campos incompletos');
  });

  test('registro rechaza RUT ya registrado', async function() {
    prisma.usuario.findFirst.mockResolvedValue({ rut: '18765432-7', email: 'diego@correo.cl' });
    var res = await request(app).post('/api/auth/registro').send({
      nombre: 'Diego Morales', rut: '18765432-7', email: 'diego@correo.cl', fono: '+56987654321', password: 'password123'
    });
    expect(res.statusCode).toBe(400);
    registrarCaso('/api/auth/registro', 'duplicado', 'RUT 18765432-7 + correo existente', 'RUT y correo deben ser únicos', 400, res.statusCode, 'RUT/correo duplicado');
  });
});

describe('Caja negra - autenticación y autorización JWT', function() {
  beforeEach(function() { jest.clearAllMocks(); });

  test('ruta protegida rechaza petición sin token', async function() {
    var res = await request(app).get('/api/planes-especificos');
    expect(res.statusCode).toBe(401);
    registrarCaso('/api/planes-especificos', 'Authorization', '(sin header)', 'Debe enviar Bearer <token>', 401, res.statusCode, 'Token ausente');
  });

  test('ruta protegida rechaza token inválido', async function() {
    var res = await request(app).get('/api/planes-especificos').set('Authorization', 'Bearer token-invalido');
    expect(res.statusCode).toBe(403);
    registrarCaso('/api/planes-especificos', 'Authorization', 'Bearer token-invalido', 'JWT firmado y no expirado', 403, res.statusCode, 'Token inválido');
  });

  test('token válido permite consultar horario compartido', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null,
      cliente: null, personalEventual: null, nombre: 'Gerente'
    });
    prisma.planEspecifico.findMany.mockResolvedValue([]);
    var token = crearToken('12345678-5', 'GERENTE_GENERAL');
    var res = await request(app).get('/api/planes-especificos').set('Authorization', 'Bearer ' + token);
    expect(res.statusCode).toBe(200);
    registrarCaso('/api/planes-especificos', 'Authorization', 'Bearer JWT GERENTE_GENERAL', 'JWT válido firmado por el backend', 200, res.statusCode, 'Token válido');
  });

  test('el horario interno incluye el inventario asignado a cada evento', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null,
      cliente: null,
      personalEventual: null,
      nombre: 'Gerente'
    });
    prisma.planEspecifico.findMany.mockResolvedValueOnce([{
      idPE: 51,
      fecha: new Date('2026-12-20'),
      descripcion: 'Evento de prueba',
      lugar: 'Collao',
      estadoCotizacion: 'CONFIRMADO',
      horario: null,
      asignacionesInventario: [{
        inventarioId: 7,
        cantidad: 12,
        inventario: { producto: 'Sillas', marca: 'Ejemplo' }
      }]
    }]);

    var res = await request(app)
      .get('/api/planes-especificos')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));

    expect(res.statusCode).toBe(200);
    expect(res.body[0].asignacionesInventario).toEqual([{
      inventarioId: 7,
      cantidad: 12,
      inventario: { producto: 'Sillas', marca: 'Ejemplo' }
    }]);
    expect(prisma.planEspecifico.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          asignacionesInventario: {
            select: {
              inventarioId: true,
              cantidad: true,
              inventario: { select: { producto: true, marca: true } }
            }
          }
        })
      })
    );
    registrarCaso('/api/planes-especificos', 'inventario asignado', 'Sillas x 12', 'Evento interno expone solo sus recursos asignados', 200, res.statusCode, 'Asignaciones incluidas en horario');
  });

  test('cliente sólo recibe detalles de sus eventos en el horario', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      cliente: { rut: '18765432-7' }, gerenteGeneral: null,
      personalOperaciones: null, personalEventual: null, nombre: 'Cliente'
    });
    prisma.planEspecifico.findMany.mockResolvedValueOnce([
      {
        idPE: 1, fecha: new Date('2026-12-20'), clienteRut: '18765432-7',
        descripcion: 'Mi evento', lugar: 'Collao', numPersonas: 80, costoTotal: 500000,
        estadoCotizacion: 'COTIZADO', horario: null
      },
      {
        idPE: 2, fecha: new Date('2026-12-21'), clienteRut: '11111111-1',
        descripcion: 'Evento privado', estadoCotizacion: 'CONFIRMADO', horario: null
      }
    ]);

    var res = await request(app).get('/api/planes-especificos')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));

    expect(res.statusCode).toBe(200);
    expect(res.body[0]).toMatchObject({ descripcion: 'Mi evento', estadoCotizacion: 'COTIZADO', esPropio: true });
    expect(res.body[1]).toEqual({ idPE: 2, fecha: '2026-12-21', ocupado: true });
    registrarCaso('/api/planes-especificos', 'rol', 'CLIENTE', 'Detalles sólo para eventos propios', 200, res.statusCode, 'Calendario cliente oculta datos privados ajenos');
  });

  test('cliente puede consultar sus propios eventos y cotizaciones', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: null,
      cliente: { rut: '18765432-7' }
    });
    prisma.planEspecifico.findMany.mockResolvedValueOnce([]);

    var res = await request(app)
      .get('/api/eventos/mis-eventos')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual([]);
    expect(prisma.planEspecifico.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { clienteRut: '18765432-7' } })
    );
    registrarCaso('/api/eventos/mis-eventos', 'clienteRut', '18765432-7', 'Sólo eventos del cliente autenticado', 200, res.statusCode, 'Mis eventos filtra por propietario');
  });

  test('disponibilidad de recursos requiere personal interno', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null
    });
    prisma.inventario.findMany.mockResolvedValueOnce([
      { id: 1, producto: 'Sillas', stock: 100, disponible: 80, ocupado: 10, mantencion: 10, mantenciones: [] }
    ]);
    prisma.asignacionInventarioEvento.findMany.mockResolvedValueOnce([
      {
        inventarioId: 1,
        cantidad: 15,
        planEspecifico: { fecha: new Date('2026-12-20T12:00:00.000Z'), horario: null }
      }
    ]);
    var res = await request(app).get('/api/planes-especificos/recursos')
      .query({ fecha: '2026-12-20' })
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(res.statusCode).toBe(200);
    expect(res.body[0]).toMatchObject({
      producto: 'Sillas', disponible: 80, reservadoEnFecha: 15, disponibleParaFecha: 65
    });

    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null, personalOperaciones: null
    });
    var denegado = await request(app).get('/api/planes-especificos/recursos')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));
    expect(denegado.statusCode).toBe(403);
  });

  test('vehículos requiere autenticación y rol interno', async function() {
    var sinToken = await request(app).get('/api/vehiculos');
    expect(sinToken.statusCode).toBe(401);

    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: null
    });
    var cliente = await request(app)
      .get('/api/vehiculos')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));
    expect(cliente.statusCode).toBe(403);

    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: { rut: '11111111-1' },
      personalEventual: null
    });
    prisma.vehiculo.findMany.mockResolvedValueOnce([]);
    var operaciones = await request(app)
      .get('/api/vehiculos')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'PERSONAL_OPERACIONES'));
    expect(operaciones.statusCode).toBe(200);
  });

  test('opciones de reserva incluyen disponibilidad de vehículos por fecha', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null,
      personalEventual: null,
      cliente: null
    });
    prisma.usuario.findMany.mockResolvedValueOnce([]);
    prisma.planEspecifico.findMany.mockResolvedValueOnce([]);
    prisma.vehiculo.findMany.mockResolvedValueOnce([
      {
        patente: 'AB1234',
        tipoAuto: 'Furgón',
        tipoLicencia: 'Clase B',
        enMantencion: false,
        reservas: []
      },
      {
        patente: 'CD5678',
        tipoAuto: 'Camioneta',
        tipoLicencia: 'Clase B',
        enMantencion: true,
        reservas: []
      }
    ]);

    var res = await request(app)
      .get('/api/vehiculos/opciones-reserva')
      .query({ fecha: '2026-12-20' })
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));

    expect(res.statusCode).toBe(200);
    expect(res.body.datos.vehiculos).toEqual([
      expect.objectContaining({ patente: 'AB1234', disponibleParaFecha: true }),
      expect.objectContaining({ patente: 'CD5678', disponibleParaFecha: false })
    ]);
  });

  test('opciones de reserva excluyen el evento que se está editando', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null,
      personalEventual: null,
      cliente: null
    });
    prisma.usuario.findMany.mockResolvedValueOnce([{
      rut: '18765432-7',
      nombre: 'Conductor',
      personalEventual: {
        disponibilidad: 'asignado a evento #42',
        licencias: ['Clase B'],
        asignaciones: [{ planEspecifico: { idPE: 42, fecha: new Date('2026-12-20') } }]
      },
      reservasVehiculos: [{ planEspecifico: { idPE: 42, fecha: new Date('2026-12-20') } }]
    }]);
    prisma.planEspecifico.findMany.mockResolvedValueOnce([]);
    prisma.vehiculo.findMany.mockResolvedValueOnce([{
      patente: 'AB1234',
      tipoAuto: 'Furgón',
      tipoLicencia: 'Clase B',
      enMantencion: false,
      reservas: [{
        planEspecifico: { idPE: 42, fecha: new Date('2026-12-20') }
      }]
    }]);

    var res = await request(app)
      .get('/api/vehiculos/opciones-reserva')
      .query({ fecha: '2026-12-20', excluirEventoId: '42' })
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));

    expect(res.statusCode).toBe(200);
    expect(res.body.datos.vehiculos[0].disponibleParaFecha).toBe(true);
    expect(res.body.datos.conductores[0].diasOcupados).toEqual([]);
    registrarCaso('/api/vehiculos/opciones-reserva', 'excluirEventoId', 42, 'No debe contar sus propias reservas', 200, res.statusCode, 'Edición no se bloquea por su reserva existente');
  });

  test('alertas permiten gerente y rechazan cliente', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var gerente = await request(app).get('/api/alertas').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(gerente.statusCode).toBe(200);

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: null });
    var cliente = await request(app).get('/api/alertas').set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));
    expect(cliente.statusCode).toBe(403);
    registrarCaso('/api/alertas', 'rol', 'CLIENTE', 'Debe ser GERENTE_GENERAL o PERSONAL_OPERACIONES', 403, cliente.statusCode, 'Cliente rechazado');
  });

  test('personal externo permite personal y rechaza usuario sin rol', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var permitido = await request(app).get('/api/personal-externo').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(permitido.statusCode).toBe(200);
    registrarCaso('/api/personal-externo', 'rol', 'GERENTE_GENERAL', 'Roles permitidos: GERENTE_GENERAL o PERSONAL_OPERACIONES', 200, permitido.statusCode, 'Personal autorizado');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: null });
    var denegado = await request(app).get('/api/personal-externo').set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));
    expect(denegado.statusCode).toBe(403);
    registrarCaso('/api/personal-externo', 'rol', 'CLIENTE', 'Debe ser GERENTE_GENERAL o PERSONAL_OPERACIONES', 403, denegado.statusCode, 'Cliente rechazado');
  });
});

describe('Caja negra - módulos operativos', function() {
  beforeEach(function() {
    resetearMocksPrisma();
    prisma.planBase.findMany.mockResolvedValue([]);
    prisma.planEspecifico.findMany.mockResolvedValue([]);
    prisma.inventario.findMany.mockResolvedValue([]);
    prisma.personalEventual.findMany.mockResolvedValue([]);
    prisma.mantencion.findMany.mockResolvedValue([]);
    prisma.equipoArrendado.findMany.mockResolvedValue([]);
    prisma.vehiculo.findMany.mockResolvedValue([]);
    prisma.cliente.findMany.mockResolvedValue([]);
    prisma.encuestaSatisfaccion.findMany.mockResolvedValue([]);
    prisma.alerta.findMany.mockResolvedValue([]);
    prisma.alerta.updateMany.mockResolvedValue({ count: 0 });
    prisma.$transaction.mockImplementation(async function(operacion) {
      return operacion({
        ...prisma,
        $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }])
      });
    });
  });

  test('catálogo responde lista de planes base', async function() {
    var res = await request(app).get('/api/catalogo/planes-base');
    expect(res.statusCode).toBe(200);
    registrarCaso('/api/catalogo/planes-base', 'GET sin filtros', 'lista', 'Resultado esperado: arreglo', 200, res.statusCode, 'Consulta válida');
  });

  test('gestión de clientes lista, consulta y crea perfiles validados', async function() {
    prisma.cliente.findMany.mockResolvedValueOnce([]);
    var lista = await solicitudConRol(request(app).get('/api/clientes'), 'GERENTE_GENERAL');
    expect(lista.statusCode).toBe(200);
    expect(lista.body).toEqual([]);

    prisma.cliente.findUnique.mockResolvedValueOnce(null);
    prisma.cliente.findUnique.mockResolvedValueOnce(null);
    var inexistente = await solicitudConRol(
      request(app).get('/api/clientes/11111111-1'),
      'GERENTE_GENERAL'
    );
    expect(inexistente.statusCode).toBe(404);

    var incompleto = await solicitudConRol(
      request(app).post('/api/clientes'),
      'GERENTE_GENERAL'
    ).send({});
    expect(incompleto.statusCode).toBe(400);

    prisma.usuario.findFirst.mockResolvedValueOnce(null);
    prisma.usuario.create.mockResolvedValueOnce({
      rut: '18765432-7',
      nombre: 'Cliente de prueba',
      email: 'cliente@example.cl'
    });
    prisma.cliente.create.mockResolvedValueOnce({
      rut: '18765432-7',
      fono: '+56912345678',
      usuario: {
        rut: '18765432-7',
        nombre: 'Cliente de prueba',
        email: 'cliente@example.cl'
      }
    });
    var creado = await solicitudConRol(
      request(app).post('/api/clientes'),
      'GERENTE_GENERAL'
    ).send({
      rut: '18.765.432-7',
      nombre: ' Cliente de prueba ',
      email: 'CLIENTE@example.cl',
      telefono: '+56912345678',
      password: 'clave-segura'
    });

    expect(creado.statusCode).toBe(201);
    expect(creado.body).toMatchObject({
      rut: '18765432-7',
      nombre: 'Cliente de prueba',
      email: 'cliente@example.cl',
      telefono: '+56912345678'
    });
    expect(creado.body.password).toBeUndefined();
  });

  test('cliente sólo puede aceptar el acta de su evento finalizado', async function() {
    prisma.usuario.findUnique
      .mockResolvedValueOnce({
        gerenteGeneral: null,
        personalOperaciones: null,
        personalEventual: null,
        cliente: { rut: '18765432-7' }
      })
      .mockResolvedValueOnce({ nombre: 'Cliente de prueba' });
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 31,
      clienteRut: '18765432-7',
      estadoCotizacion: 'FINALIZADO',
      actaAceptadaEn: null
    });
    prisma.planEspecifico.updateMany.mockResolvedValueOnce({ count: 1 });

    var res = await request(app)
      .post('/api/eventos/31/acta-conformidad')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));

    expect(res.statusCode).toBe(200);
    expect(prisma.planEspecifico.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { idPE: 31, clienteRut: '18765432-7', actaAceptadaEn: null },
      data: expect.objectContaining({
        actaNombre: 'Cliente de prueba',
        actaRut: '18765432-7'
      })
    }));
    registrarCaso('/api/eventos/:id/acta-conformidad', 'estado', 'FINALIZADO', 'Sólo cliente propietario, una vez', 200, res.statusCode, 'Conformidad registrada para el evento propio');
  });

  test('acta de conformidad no está disponible antes de finalizar el evento', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: null,
      cliente: { rut: '18765432-7' }
    });
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 32,
      clienteRut: '18765432-7',
      estadoCotizacion: 'CONFIRMADO',
      actaAceptadaEn: null
    });

    var res = await request(app)
      .post('/api/eventos/32/acta-conformidad')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));

    expect(res.statusCode).toBe(409);
    expect(prisma.planEspecifico.updateMany).not.toHaveBeenCalled();
    registrarCaso('/api/eventos/:id/acta-conformidad', 'estado', 'CONFIRMADO', 'Debe estar FINALIZADO', 409, res.statusCode, 'Acta no disponible antes de finalizar');
  });

  test('cliente puede enviar una encuesta una vez finalizado su evento', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: null,
      cliente: { rut: '18765432-7' }
    });
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 33,
      clienteRut: '18765432-7',
      estadoCotizacion: 'FINALIZADO'
    });
    prisma.encuestaSatisfaccion.create.mockResolvedValueOnce({
      idES: 8,
      nota: 4,
      descripcion: 'Buen servicio'
    });

    var res = await request(app)
      .post('/api/eventos/33/encuesta')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'))
      .send({ nota: 4, descripcion: 'Buen servicio' });

    expect(res.statusCode).toBe(201);
    expect(prisma.encuestaSatisfaccion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        planEspecificoId: 33,
        clienteRut: '18765432-7',
        nota: 4,
        descripcion: 'Buen servicio'
      }
    }));
    registrarCaso('/api/eventos/:id/encuesta', 'nota', 4, 'Entero entre 1 y 5; evento finalizado', 201, res.statusCode, 'Encuesta de evento finalizado registrada');
  });

  test('cliente no puede aceptar el acta de otro evento', async function() {
    prepararUsuarioRol('CLIENTE');
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 36,
      clienteRut: '11111111-1',
      estadoCotizacion: 'FINALIZADO',
      actaAceptadaEn: null
    });
    var res = await request(app)
      .post('/api/eventos/36/acta-conformidad')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));

    expect(res.statusCode).toBe(404);
    expect(prisma.planEspecifico.updateMany).not.toHaveBeenCalled();
    registrarCaso('/api/eventos/:id/acta-conformidad', 'propietario', 'RUT distinto', 'Sólo el cliente del evento', 404, res.statusCode, 'No expone ni modifica actas de terceros');
  });

  test('encuesta duplicada devuelve conflicto sin crear una segunda respuesta', async function() {
    prepararUsuarioRol('CLIENTE');
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 37,
      clienteRut: '18765432-7',
      estadoCotizacion: 'FINALIZADO'
    });
    var errorDuplicado = new Error('Unique constraint');
    errorDuplicado.code = 'P2002';
    prisma.encuestaSatisfaccion.create.mockRejectedValueOnce(errorDuplicado);

    var res = await request(app)
      .post('/api/eventos/37/encuesta')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'))
      .send({ nota: 5, descripcion: 'Excelente' });

    expect(res.statusCode).toBe(409);
    expect(res.body.mensaje).toMatch(/Ya respondiste la encuesta/);
    registrarCaso('/api/eventos/:id/encuesta', 'duplicado', 'P2002', 'Una encuesta por evento', 409, res.statusCode, 'Encuesta duplicada rechazada');
  });

  test('encuesta rechaza calificaciones fuera del rango permitido', async function() {
    var res = await solicitudConRol(
      request(app).post('/api/eventos/33/encuesta'),
      'CLIENTE'
    ).send({ nota: 6, descripcion: '' });

    expect(res.statusCode).toBe(400);
    expect(prisma.planEspecifico.findUnique).not.toHaveBeenCalled();
  });

  test('cliente puede registrar pago de prueba sólo dentro del saldo confirmado', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: null,
      cliente: { rut: '18765432-7' }
    });
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 34,
      clienteRut: '18765432-7',
      estadoCotizacion: 'CONFIRMADO',
      costoTotal: 100000,
      pagos: [{ monto: 25000 }]
    });
    prisma.pagoEvento.create.mockResolvedValueOnce({
      id: 12,
      monto: 75000,
      estado: 'PAGADO',
      codigoAutorizacion: 'WP-TEST-123456',
      metodoPago: 'CREDITO',
      banco: 'Banco de Chile',
      ultimos4Digitos: '1234',
      cuotas: 3,
      simulado: true,
      fechaPago: new Date('2026-11-29T12:00:00.000Z')
    });

    var res = await request(app)
      .post('/api/pagos/eventos/34/pagar')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'))
      .send({
      monto: 75000,
      codigoAutorizacion: 'WP-TEST-123456',
      metodoPago: 'CREDITO',
      banco: 'Banco de Chile',
      ultimos4Digitos: '1234',
      cuotas: 3
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.pago.simulado).toBe(true);
    expect(res.body.saldoPendiente).toBe(0);
    expect(res.body.mensaje).toMatch(/no se realizó ningún cobro real/);
    registrarCaso('/api/pagos/eventos/:id/pagar', 'monto', 75000, 'No superar saldo de 75000', 201, res.statusCode, 'Pago simulado aplicado al saldo');
  });

  test('pago simulado rechaza montos mayores al saldo pendiente', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: null,
      cliente: { rut: '18765432-7' }
    });
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 35,
      clienteRut: '18765432-7',
      estadoCotizacion: 'CONFIRMADO',
      costoTotal: 50000,
      pagos: [{ monto: 20000 }]
    });

    var res = await request(app)
      .post('/api/pagos/eventos/35/pagar')
      .set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'))
      .send({
      monto: 30001,
      codigoAutorizacion: 'WP-TEST-123457',
      metodoPago: 'DEBITO',
      ultimos4Digitos: '1234',
      cuotas: 1
    });

    expect(res.statusCode).toBe(400);
    expect(prisma.pagoEvento.create).not.toHaveBeenCalled();
    registrarCaso('/api/pagos/eventos/:id/pagar', 'monto', 30001, 'Saldo disponible: 30000', 400, res.statusCode, 'Monto excedido no registrado');
  });

  test('sólo Gerencia General registra reembolsos de pagos vigentes', async function() {
    var cliente = await solicitudConRol(
      request(app).patch('/api/pagos/12/reembolso'),
      'CLIENTE'
    );
    expect(cliente.statusCode).toBe(403);

    prisma.pagoEvento.updateMany.mockResolvedValueOnce({ count: 1 });
    var gerente = await solicitudConRol(
      request(app).patch('/api/pagos/12/reembolso'),
      'GERENTE_GENERAL'
    );
    expect(gerente.statusCode).toBe(200);
    expect(prisma.pagoEvento.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 12, estado: 'PAGADO' },
      data: expect.objectContaining({
        estado: 'REEMBOLSADO',
        reembolsadoPor: '12345678-5'
      })
    }));
    registrarCaso('/api/pagos/:id/reembolso', 'rol', 'GERENTE_GENERAL', 'Sólo Gerencia General', 200, gerente.statusCode, 'Reembolso de prueba registrado');
  });

  test('eventos responde lista', async function() {
    var res = await solicitudConRol(request(app).get('/api/eventos'), 'GERENTE_GENERAL');
    expect(res.statusCode).toBe(200);
  });

  test('inventario responde lista', async function() {
    var res = await solicitudConRol(request(app).get('/api/inventario'), 'GERENTE_GENERAL');
    expect(res.statusCode).toBe(200);
  });

  test('personal responde lista', async function() {
    var res = await solicitudConRol(request(app).get('/api/personal'), 'GERENTE_GENERAL');
    expect(res.statusCode).toBe(200);
  });

  test('personal eventual consulta trabajos y confirma su propia asistencia', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: { rut: '11111111-1' },
      cliente: null
    });
    prisma.personalEventual.findUnique.mockResolvedValueOnce({
      evaluacionDesempeno: 'Bueno',
      asignaciones: [{ id: 5, rolAsignado: 'Chofer' }]
    });
    var trabajos = await request(app)
      .get('/api/personal/mis-trabajos')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'PERSONAL_EVENTUAL'));
    expect(trabajos.statusCode).toBe(200);
    expect(trabajos.body.trabajos).toHaveLength(1);

    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: null,
      personalOperaciones: null,
      personalEventual: { rut: '11111111-1' },
      cliente: null
    });
    prisma.asignacionPersonal.updateMany.mockResolvedValueOnce({ count: 1 });
    var asistencia = await request(app)
      .patch('/api/personal/mis-trabajos/5/confirmar-asistencia')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'PERSONAL_EVENTUAL'));
    expect(asistencia.statusCode).toBe(200);
    expect(prisma.asignacionPersonal.updateMany).toHaveBeenCalledWith({
      where: { id: 5, personalRut: '11111111-1' },
      data: { confirmadaEn: expect.any(Date) }
    });
  });

  test('mantenciones responde lista', async function() {
    var res = await solicitudConRol(request(app).get('/api/mantenciones'), 'GERENTE_GENERAL');
    expect(res.statusCode).toBe(200);
  });

  test('equipos arrendados responde lista', async function() {
    var res = await solicitudConRol(request(app).get('/api/equipos-arrendados'), 'GERENTE_GENERAL');
    expect(res.statusCode).toBe(200);
  });

  test('estado de equipos requiere autenticación', async function() {
    var sinToken = await request(app).get('/api/estado-equipos');
    expect(sinToken.statusCode).toBe(401);

    prisma.usuario.findUnique
      .mockResolvedValueOnce({
        gerenteGeneral: { rut: '12345678-5' },
        personalOperaciones: null,
        personalEventual: null,
        cliente: null
      })
      .mockResolvedValueOnce({
        gerenteGeneral: { rut: '12345678-5' },
        personalOperaciones: null,
        personalEventual: null
      });
    prisma.inventario.findMany.mockResolvedValueOnce([]);
    var conToken = await request(app).get('/api/estado-equipos').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(conToken.statusCode).toBe(200);
  });

  test('crear evento valida campos obligatorios', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var res = await request(app).post('/api/eventos')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({});
    expect(res.statusCode).toBe(400);
    registrarCaso('/api/eventos', 'POST body', '{}', 'Todos los campos obligatorios', 400, res.statusCode, 'Evento vacío rechazado');
  });

  test('crear evento devuelve diagnóstico acotado en errores de desarrollo', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null
    });
    prisma.planBase.findUnique.mockRejectedValueOnce(new Error('Error de prueba'));

    var res = await request(app).post('/api/eventos')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({
        descripcion: 'Evento de prueba',
        lugar: 'Collao',
        fecha: '2026-12-20',
        numPersonas: 10,
        costoTotal: 100000,
        planBaseId: 1
      });

    expect(res.statusCode).toBe(500);
    expect(res.body.mensaje).toBe('No se pudo crear el evento');
    expect(res.body.diagnostico).toEqual({
      codigo: null,
      detalle: 'Error de prueba'
    });
  });

  test('crear evento válido acepta personas, costo y fecha válidos', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.cliente.findUnique.mockResolvedValueOnce({ rut: '18765432-7' });
    prisma.inventario.findUnique.mockResolvedValueOnce({ id: 1, producto: 'Sillas', disponible: 20 });
    prisma.asignacionInventarioEvento.findMany.mockResolvedValueOnce([]);
    prisma.planEspecifico.create.mockResolvedValueOnce({
      idPE: 1, descripcion: 'Boda', lugar: 'Collao', fecha: new Date('2026-12-20'), numPersonas: 100,
      personasConfirmadas: 0, personal: 'Equipo', costoTotal: 500000, estadoCotizacion: 'COTIZADO',
      clienteRut: '18765432-7', horario: null, asignacionesInventario: [{ inventarioId: 1, cantidad: 5 }]
    });
    var res = await request(app).post('/api/eventos')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({
      descripcion: 'Boda', lugar: 'Collao', fecha: '2026-12-20', numPersonas: 100,
      personasConfirmadas: 0, personal: 'Equipo', costoTotal: 500000,
      estadoCotizacion: 'COTIZADO', clienteRut: '18.765.432-7',
      equipamientos: [{ productoId: 1, cantidad: 5 }]
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.clienteRut).toBe('18765432-7');
    expect(res.body.estadoCotizacion).toBe('COTIZADO');
    expect(prisma.planEspecifico.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        asignacionesInventario: { create: [{ inventarioId: 1, cantidad: 5 }] }
      })
    }));
    expect(prisma.$transaction).toHaveBeenCalled();
    registrarCaso('/api/eventos', 'numPersonas/costoTotal', '100 / 500000', 'numPersonas > 0; costo >= 0', 201, res.statusCode, 'Evento válido creado');
  });

  test('crear evento reserva vehículo y conductor seleccionados', async function() {
    prisma.usuario.findUnique
      .mockResolvedValueOnce({
        gerenteGeneral: { rut: '12345678-5' },
        personalOperaciones: null,
        personalEventual: null,
        cliente: null
      })
      .mockResolvedValueOnce({
        rut: '18765432-7',
        nombre: 'Conductor',
        personalEventual: {
          licencias: ['Clase B'],
          disponibilidad: 'Disponible',
          asignaciones: []
        },
        reservasVehiculos: []
      });
    prisma.vehiculo.findUnique.mockResolvedValueOnce({
      patente: 'AB1234',
      tipoLicencia: 'Clase B',
      enMantencion: false,
      reservas: []
    });
    prisma.planEspecifico.create.mockResolvedValueOnce({
      idPE: 2,
      descripcion: 'Conferencia',
      lugar: 'Collao',
      fecha: new Date('2026-12-20T12:00:00.000Z'),
      numPersonas: 30,
      personasConfirmadas: 0,
      personal: 'Equipo',
      costoTotal: 250000,
      estadoCotizacion: 'COTIZADO',
      clienteRut: null,
      horario: null,
      asignacionesInventario: []
    });

    var res = await request(app).post('/api/eventos')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({
        descripcion: 'Conferencia',
        lugar: 'Collao',
        fecha: '2026-12-20T12:00:00.000Z',
        numPersonas: 30,
        costoTotal: 250000,
        reservasVehiculos: [{ vehiculoPatente: 'AB-1234', conductorRut: '18.765.432-7' }]
      });

    expect(res.statusCode).toBe(201);
    expect(prisma.planEspecifico.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        reservasVehiculos: {
          create: [{
            vehiculo: { connect: { patente: 'AB1234' } },
            conductor: { connect: { rut: '18765432-7' } },
            fechaReserva: new Date('2026-12-20T00:00:00.000Z'),
            estado: 'RESERVADO'
          }]
        },
        asignaciones: {
          create: [{
            personal: { connect: { rut: '18765432-7' } },
            rolAsignado: 'chofer',
            fechaAsignacion: new Date('2026-12-20T00:00:00.000Z')
          }]
        }
      })
    }));
    expect(prisma.personalEventual.update).toHaveBeenCalledWith({
      where: { rut: '18765432-7' },
      data: { disponibilidad: 'asignado a evento #2', rol: 'chofer' }
    });
  });

  test('editar evento reemplaza reservas de vehículo y asigna el conductor', async function() {
    const fechaEvento = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    const fechaEventoISO = fechaEvento.toISOString();
    prepararUsuarioRol('GERENTE_GENERAL');
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 42,
      descripcion: 'Conferencia',
      lugar: 'Collao',
      fecha: fechaEvento,
      numPersonas: 30,
      personal: 'Equipo',
      costoTotal: 250000,
      estadoCotizacion: 'COTIZADO',
      planBaseId: null,
      planBase: null,
      horario: null,
      reservasVehiculos: []
    });
    prisma.vehiculo.findUnique.mockResolvedValueOnce({
      patente: 'AB1234',
      tipoLicencia: 'Clase B',
      enMantencion: false,
      reservas: []
    });
    prisma.usuario.findUnique.mockResolvedValueOnce({
      rut: '18765432-7',
      nombre: 'Conductor',
      personalEventual: {
        licencias: ['Clase B'],
        disponibilidad: 'Disponible',
        asignaciones: []
      },
      reservasVehiculos: []
    });
    prisma.planEspecifico.update.mockResolvedValueOnce({
      idPE: 42,
      descripcion: 'Conferencia',
      lugar: 'Collao',
      fecha: fechaEvento,
      numPersonas: 30,
      personal: 'Equipo',
      costoTotal: 250000,
      estadoCotizacion: 'COTIZADO',
      clienteRut: null,
      horario: null,
      asignacionesInventario: [],
      reservasVehiculos: [{
        vehiculoPatente: 'AB1234',
        conductorRut: '18765432-7'
      }]
    });

    var res = await request(app)
      .put('/api/eventos/42')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({
        descripcion: 'Conferencia',
        lugar: 'Collao',
        fecha: fechaEventoISO,
        numPersonas: 30,
        costoTotal: 250000,
        estadoCotizacion: 'COTIZADO',
        equipamientos: [],
        reservasVehiculos: [{ vehiculoPatente: 'AB-1234', conductorRut: '18.765.432-7' }]
      });

    expect(res.statusCode).toBe(200);
    expect(prisma.reservaVehiculo.deleteMany).toHaveBeenCalledWith({
      where: { planEspecificoId: 42 }
    });
    expect(prisma.reservaVehiculo.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        vehiculoPatente: 'AB1234',
        conductorRut: '18765432-7',
        planEspecificoId: 42,
        estado: 'RESERVADO'
      })
    });
    expect(prisma.asignacionPersonal.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        personalRut_planEspecificoId: {
          personalRut: '18765432-7',
          planEspecificoId: 42
        }
      }
    }));
    expect(res.body.evento.reservasVehiculos).toEqual([{
      vehiculoPatente: 'AB1234',
      conductorRut: '18765432-7'
    }]);
    registrarCaso('/api/eventos/:id', 'reservasVehiculos', 'vehículo + conductor', 'Disponibilidad, licencia y transacción atómica', 200, res.statusCode, 'Edición crea la reserva y asignación del chofer');
  });

  test('editar evento sin vehículos libera las reservas y asignaciones de chofer', async function() {
    const fechaEvento = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    prepararUsuarioRol('GERENTE_GENERAL');
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 43,
      descripcion: 'Conferencia',
      lugar: 'Collao',
      fecha: fechaEvento,
      numPersonas: 30,
      personal: 'Equipo',
      costoTotal: 250000,
      estadoCotizacion: 'COTIZADO',
      planBaseId: null,
      planBase: null,
      horario: null,
      reservasVehiculos: [{ vehiculoPatente: 'AB1234', conductorRut: '18765432-7' }]
    });
    prisma.asignacionPersonal.findMany.mockResolvedValueOnce([]);
    prisma.planEspecifico.findMany.mockResolvedValueOnce([]);
    prisma.planEspecifico.update.mockResolvedValueOnce({
      idPE: 43,
      descripcion: 'Conferencia',
      lugar: 'Collao',
      fecha: fechaEvento,
      numPersonas: 30,
      personal: 'Equipo',
      costoTotal: 250000,
      estadoCotizacion: 'COTIZADO',
      clienteRut: null,
      horario: null,
      asignacionesInventario: [],
      reservasVehiculos: []
    });

    var res = await request(app)
      .put('/api/eventos/43')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({
        descripcion: 'Conferencia',
        lugar: 'Collao',
        fecha: fechaEvento.toISOString(),
        numPersonas: 30,
        costoTotal: 250000,
        estadoCotizacion: 'COTIZADO',
        equipamientos: [],
        reservasVehiculos: []
      });

    expect(res.statusCode).toBe(200);
    expect(prisma.reservaVehiculo.deleteMany).toHaveBeenCalledWith({
      where: { planEspecificoId: 43 }
    });
    expect(prisma.asignacionPersonal.deleteMany).toHaveBeenCalledWith({
      where: {
        personalRut: '18765432-7',
        planEspecificoId: 43,
        rolAsignado: 'chofer'
      }
    });
    expect(prisma.personalEventual.update).toHaveBeenCalledWith({
      where: { rut: '18765432-7' },
      data: { disponibilidad: 'Disponible' }
    });
    registrarCaso('/api/eventos/:id', 'reservasVehiculos', '[]', 'Liberar reserva y disponibilidad del chofer', 200, res.statusCode, 'Edición sin vehículos libera recursos');
  });

  test('crear evento rechaza equipamiento sobreasignado en la misma fecha', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.inventario.findUnique.mockResolvedValueOnce({ id: 1, producto: 'Sillas', disponible: 10 });
    prisma.asignacionInventarioEvento.findMany.mockResolvedValueOnce([
      {
        inventarioId: 1,
        cantidad: 8,
        planEspecifico: { fecha: new Date('2026-12-20T12:00:00.000Z'), horario: null }
      }
    ]);

    var res = await request(app).post('/api/eventos')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({
        descripcion: 'Matrimonio', lugar: 'Collao', fecha: '2026-12-20',
        numPersonas: 100, costoTotal: 500000,
        equipamientos: [{ productoId: 1, cantidad: 3 }]
      });

    expect(res.statusCode).toBe(409);
    expect(res.body.mensaje).toMatch(/Stock insuficiente/);
    expect(prisma.planEspecifico.create).not.toHaveBeenCalled();
  });

  test('solo Jefe de Operaciones y Gerente General pueden cambiar fechas de eventos', async function() {
    const fechaOriginal = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    const fechaNueva = new Date(fechaOriginal.getTime() + 24 * 60 * 60 * 1000);
    const datosEvento = {
      descripcion: 'Evento de prueba',
      lugar: 'Collao',
      fecha: fechaNueva.toISOString(),
      numPersonas: 50,
      personal: 'Equipo',
      costoTotal: 100000,
      estadoCotizacion: 'CONFIRMADO'
    };

    prepararUsuarioRol('PRODUCCION_OPERACIONES');
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 1,
      fecha: fechaOriginal,
      estadoCotizacion: 'CONFIRMADO',
      costoTotal: 100000,
      planBaseId: null,
      planBase: null,
      horario: null
    });
    prisma.planEspecifico.update.mockClear();
    const produccion = await request(app)
      .put('/api/eventos/1')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'PRODUCCION_OPERACIONES'))
      .send(datosEvento);
    expect(produccion.statusCode).toBe(403);
    expect(prisma.planEspecifico.update).not.toHaveBeenCalled();

    prepararUsuarioRol('JEFE_OPERACIONES');
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 1,
      fecha: fechaOriginal,
      estadoCotizacion: 'CONFIRMADO',
      costoTotal: 100000,
      planBaseId: null,
      planBase: null,
      horario: null
    });
    prisma.planEspecifico.update.mockResolvedValueOnce({
      idPE: 1,
      ...datosEvento,
      fecha: fechaNueva,
      horario: null,
      asignacionesInventario: []
    });
    const jefe = await request(app)
      .put('/api/eventos/1')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send(datosEvento);
    expect(jefe.statusCode).toBe(200);

    prepararUsuarioRol('PRODUCCION_OPERACIONES');
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({
      idPE: 1,
      fecha: fechaOriginal,
      estadoCotizacion: 'CONFIRMADO',
      costoTotal: 100000,
      planBaseId: null,
      planBase: null,
      horario: null
    });
    prisma.planEspecifico.update.mockResolvedValueOnce({
      idPE: 1,
      ...datosEvento,
      fecha: fechaOriginal,
      horario: null,
      asignacionesInventario: []
    });
    const edicionSinCambioFecha = await request(app)
      .put('/api/eventos/1')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'PRODUCCION_OPERACIONES'))
      .send({ ...datosEvento, fecha: fechaOriginal.toISOString() });
    expect(edicionSinCambioFecha.statusCode).toBe(200);
  });

  test('asistencia rechaza confirmados negativos y superiores al aforo', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({ idPE: 1, numPersonas: 100 });
    var negativo = await request(app).patch('/api/eventos/1/asistencia')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ personasConfirmadas: -1 });
    expect(negativo.statusCode).toBe(400);
    registrarCaso('/api/eventos/:id/asistencia', 'personasConfirmadas', -1, 'Entero >= 0 y <= numPersonas', 400, negativo.statusCode, 'Valor negativo inválido');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.planEspecifico.findUnique.mockResolvedValueOnce({ idPE: 1, numPersonas: 100 });
    var exceso = await request(app).patch('/api/eventos/1/asistencia')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ personasConfirmadas: 101 });
    expect(exceso.statusCode).toBe(400);
    registrarCaso('/api/eventos/:id/asistencia', 'personasConfirmadas', 101, 'Máximo: numPersonas = 100', 400, exceso.statusCode, 'Exceso sobre aforo');
  });

  test('importación rechaza lista vacía y supera el máximo de 200', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var vacia = await request(app).post('/api/eventos/importar')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ eventos: [] });
    expect(vacia.statusCode).toBe(400);
    registrarCaso('/api/eventos/importar', 'eventos.length', 0, 'Debe contener 1 a 200 eventos', 400, vacia.statusCode, 'Lista vacía');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var demasiados = await request(app).post('/api/eventos/importar')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ eventos: Array(201).fill({}) });
    expect(demasiados.statusCode).toBe(400);
    registrarCaso('/api/eventos/importar', 'eventos.length', 201, 'Máximo: 200', 400, demasiados.statusCode, 'Excede límite máximo');
  });

  test('eliminar evento rechaza id inválido', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var res = await request(app).delete('/api/eventos/abc')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(res.statusCode).toBe(400);
    registrarCaso('/api/eventos/:id', 'DELETE id', 'abc', 'Entero positivo', 400, res.statusCode, 'ID inválido');
  });

  test('crear plan base valida descripción y costo', async function() {
    prepararUsuarioRol('JEFE_OPERACIONES');
    var sinDescripcion = await request(app).post('/api/catalogo/plan-base')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send({ costoBase: 1000, descripcion: '' });
    expect(sinDescripcion.statusCode).toBe(400);
    registrarCaso('/api/catalogo/plan-base', 'descripcion', '(vacía)', 'Obligatoria y máximo 300 caracteres', 400, sinDescripcion.statusCode, 'Descripción inválida');

    prepararUsuarioRol('GERENTE_GENERAL');
    var costoNegativo = await request(app).post('/api/catalogo/plan-base')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ costoBase: -1, descripcion: 'Plan válido' });
    expect(costoNegativo.statusCode).toBe(400);
    registrarCaso('/api/catalogo/plan-base', 'costoBase', -1, 'Número >= 0', 400, costoNegativo.statusCode, 'Costo negativo');

    prisma.planBase.create.mockResolvedValueOnce({ idPL: 1, costoBase: 0, descripcion: 'Plan básico' });
    prepararUsuarioRol('JEFE_OPERACIONES');
    var frontera = await request(app).post('/api/catalogo/plan-base')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send({ costoBase: 0, descripcion: 'Plan básico' });
    expect(frontera.statusCode).toBe(201);
    registrarCaso('/api/catalogo/plan-base', 'costoBase', 0, 'Límite válido: >= 0', 201, frontera.statusCode, 'Costo mínimo válido');
  });

  test('modificar y eliminar plan base cubren inexistente', async function() {
    prisma.planBase.findUnique.mockResolvedValueOnce(null);
    prepararUsuarioRol('JEFE_OPERACIONES');
    var modificar = await request(app).put('/api/catalogo/plan-base/999')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send({ costoBase: 100, descripcion: 'Otro plan' });
    expect(modificar.statusCode).toBe(404);
    registrarCaso('/api/catalogo/plan-base/:id', 'PUT id', 999, 'Debe existir', 404, modificar.statusCode, 'Plan inexistente');

    prisma.planBase.findUnique.mockResolvedValueOnce(null);
    prepararUsuarioRol('GERENTE_GENERAL');
    var eliminar = await request(app).delete('/api/catalogo/plan-base/999')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(eliminar.statusCode).toBe(404);
    registrarCaso('/api/catalogo/plan-base/:id', 'DELETE id', 999, 'Debe existir', 404, eliminar.statusCode, 'Plan inexistente');
  });

  test('inventario reserva cantidades válidas e inválidas', async function() {
    var cero = await solicitudConRol(request(app).post('/api/inventario/reservar'), 'GERENTE_GENERAL')
      .send({ idInventario: 1, cantidadRequerida: 0 });
    expect(cero.statusCode).toBe(400);
    registrarCaso('/api/inventario/reservar', 'cantidadRequerida', 0, 'Debe ser > 0', 400, cero.statusCode, 'Valor frontera inferior inválido');

    prisma.inventario.findUnique.mockResolvedValueOnce(null);
    var inexistente = await solicitudConRol(request(app).post('/api/inventario/reservar'), 'GERENTE_GENERAL')
      .send({ idInventario: 999, cantidadRequerida: 1 });
    expect(inexistente.statusCode).toBe(404);
    registrarCaso('/api/inventario/reservar', 'idInventario', 999, 'Debe existir', 404, inexistente.statusCode, 'Artículo inexistente');

    prisma.inventario.findUnique.mockResolvedValueOnce({ id: 1, producto: 'Parlante', disponible: 2, ocupado: 0 });
    prisma.inventario.update.mockResolvedValueOnce({ id: 1, producto: 'Parlante', disponible: 1, ocupado: 1 });
    var reserva = await solicitudConRol(request(app).post('/api/inventario/reservar'), 'GERENTE_GENERAL')
      .send({ idInventario: 1, cantidadRequerida: 1, idPE: 1 });
    expect(reserva.statusCode).toBe(200);
    registrarCaso('/api/inventario/reservar', 'cantidadRequerida', 1, '1 <= disponible 2', 200, reserva.statusCode, 'Reserva válida');

    prisma.inventario.findUnique.mockResolvedValueOnce({ id: 1, producto: 'Parlante', disponible: 1, ocupado: 0 });
    var deficit = await solicitudConRol(request(app).post('/api/inventario/reservar'), 'GERENTE_GENERAL')
      .send({ idInventario: 1, cantidadRequerida: 2 });
    expect(deficit.statusCode).toBe(409);
    registrarCaso('/api/inventario/reservar', 'cantidadRequerida', 2, 'No superar disponible 1', 409, deficit.statusCode, 'Déficit de stock');
  });

  test('inventario rechaza valores numéricos negativos', async function() {
    prisma.inventario.create.mockClear();
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null,
      personalEventual: null,
      cliente: null
    });
    var res = await request(app).post('/api/inventario')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ producto: 'Cable', stock: -5, disponible: -2, ocupado: -1, mantencion: -1 });
    expect(res.statusCode).toBe(400);
    expect(prisma.inventario.create).not.toHaveBeenCalled();
    registrarCaso('/api/inventario', 'stock/disponible/ocupado/mantencion', '-5/-2/-1', 'Todos deben ser enteros >= 0', 400, res.statusCode, 'Valores negativos rechazados');
  });

  test('gerente general puede crear productos de inventario con token', async function() {
    var sinToken = await request(app).post('/api/inventario').send({
      producto: 'Cable',
      stock: 5,
      disponible: 5,
      ocupado: 0,
      mantencion: 0
    });
    expect(sinToken.statusCode).toBe(401);

    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null,
      personalEventual: null,
      cliente: null
    });
    prisma.inventario.create.mockResolvedValueOnce({
      id: 1,
      producto: 'Cable',
      marca: null,
      stock: 5,
      disponible: 5,
      ocupado: 0,
      mantencion: 0
    });
    var autorizado = await request(app).post('/api/inventario')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({
        producto: 'Cable',
        stock: 5,
        disponible: 5,
        ocupado: 0,
        mantencion: 0
      });

    expect(autorizado.statusCode).toBe(201);
    expect(autorizado.body.producto).toBe('Cable');
  });

  test('mantención valida costo, cantidad y fechas', async function() {
    var vacio = await solicitudConRol(request(app).post('/api/mantenciones'), 'GERENTE_GENERAL').send({});
    expect(vacio.statusCode).toBe(400);
    registrarCaso('/api/mantenciones', 'POST body', '{}', 'inventarioId, cantidad, falla, aprobación y fechas obligatorios', 400, vacio.statusCode, 'Registro incompleto');

    prisma.mantencion.findUnique.mockResolvedValueOnce(null);
    var detalle = await solicitudConRol(request(app).get('/api/mantenciones/999'), 'GERENTE_GENERAL');
    expect(detalle.statusCode).toBe(404);
    registrarCaso('/api/mantenciones/:id', 'GET id', 999, 'Debe existir', 404, detalle.statusCode, 'Mantención inexistente');

    prisma.mantencion.findUnique.mockResolvedValueOnce({ id: 1, estado: 'finalizada', inventarioId: 1, cantidad: 1 });
    prepararUsuarioRol('GERENTE_GENERAL');
    var finalizar = await request(app).patch('/api/mantenciones/1/finalizar').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(finalizar.statusCode).toBe(400);
    registrarCaso('/api/mantenciones/:id/finalizar', 'estado', 'finalizada', 'Debe estar en mantención', 400, finalizar.statusCode, 'Mantención ya finalizada');

    var costoNegativo = await solicitudConRol(request(app).post('/api/mantenciones'), 'GERENTE_GENERAL').send({
      inventarioId: 1, cantidad: 1, falla: 'Sin señal', aprobadoPor: 'Gerente',
      fechaEnvio: '2026-12-01', fechaRetornoEstimada: '2026-12-02', costoReparacion: -1
    });
    prisma.inventario.findUnique.mockResolvedValueOnce({ id: 1, disponible: 1, mantencion: 0, producto: 'Consola' });
    expect(costoNegativo.statusCode).toBe(400);
    registrarCaso('/api/mantenciones', 'costoReparacion', -1, 'Número >= 0', 400, costoNegativo.statusCode, 'Costo negativo');
  });

  test('personal crea y asigna con límites válidos e inválidos', async function() {
    var incompleto = await solicitudConRol(request(app).post('/api/personal'), 'GERENTE_GENERAL')
      .send({ nombre: 'Ana' });
    expect(incompleto.statusCode).toBe(400);
    registrarCaso('/api/personal', 'rut + nombre', 'solo nombre', 'RUT y nombre obligatorios', 400, incompleto.statusCode, 'Datos incompletos');

    prisma.$transaction.mockImplementationOnce(async function(callback) {
      var tx = {
        usuario: { create: jest.fn().mockResolvedValue({ rut: '11111111-1', nombre: 'Ana' }) },
        personalEventual: { create: jest.fn().mockResolvedValue({ rut: '11111111-1', rol: 'Técnico', disponibilidad: 'Disponible', fono: '' }) }
      };
      return callback(tx);
    });
    var creado = await solicitudConRol(request(app).post('/api/personal'), 'GERENTE_GENERAL')
      .send({ rut: '11111111-1', nombre: 'Ana', rol: 'Técnico', estado: 'Disponible' });
    expect(creado.statusCode).toBe(201);
    registrarCaso('/api/personal', 'POST datos', 'RUT válido + nombre', 'RUT y nombre obligatorios', 201, creado.statusCode, 'Personal creado');

    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null,
      personalEventual: null
    });
    var asignarIncompleto = await request(app)
      .post('/api/personal/asignar')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({});
    expect(asignarIncompleto.statusCode).toBe(400);
    registrarCaso('/api/personal/asignar', 'rut + idPE', '(vacíos)', 'Ambos obligatorios', 400, asignarIncompleto.statusCode, 'Asignación incompleta');

    prisma.planEspecifico.findUnique.mockResolvedValueOnce(null);
    prisma.usuario.findUnique.mockResolvedValueOnce({
      gerenteGeneral: { rut: '12345678-5' },
      personalOperaciones: null,
      personalEventual: null
    });
    var eventoInexistente = await request(app)
      .post('/api/personal/asignar')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ rut: '11111111-1', idPE: 999 });
    expect(eventoInexistente.statusCode).toBe(404);
    registrarCaso('/api/personal/asignar', 'idPE', 999, 'Debe existir', 404, eventoInexistente.statusCode, 'Evento inexistente');
  });

  test('personal externo exige autorización y valida currículum', async function() {
    var sinToken = await request(app).get('/api/personal-externo');
    expect(sinToken.statusCode).toBe(401);
    registrarCaso('/api/personal-externo', 'Authorization', '(sin token)', 'Bearer obligatorio', 401, sinToken.statusCode, 'Acceso sin autenticación');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.personalEventual.findMany.mockResolvedValueOnce([]);
    var permitido = await request(app).get('/api/personal-externo').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(permitido.statusCode).toBe(200);
    registrarCaso('/api/personal-externo', 'rol', 'GERENTE_GENERAL', 'Gerente o personal de operaciones', 200, permitido.statusCode, 'Lista autorizada');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: null });
    var denegado = await request(app).get('/api/personal-externo').set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));
    expect(denegado.statusCode).toBe(403);
    registrarCaso('/api/personal-externo', 'rol', 'CLIENTE', 'No permitido', 403, denegado.statusCode, 'Cliente rechazado');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.curriculumPersonal.findUnique.mockResolvedValueOnce(null);
    var curriculum = await request(app).get('/api/personal-externo/11111111-1/curriculum').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(curriculum.statusCode).toBe(404);
    registrarCaso('/api/personal-externo/:rut/curriculum', 'curriculum', 'sin adjunto', 'Debe existir', 404, curriculum.statusCode, 'Currículum inexistente');
  });

  test('alertas exige rol interno y valida IDs', async function() {
    var sinToken = await request(app).get('/api/alertas');
    expect(sinToken.statusCode).toBe(401);
    registrarCaso('/api/alertas', 'Authorization', '(sin token)', 'Bearer obligatorio', 401, sinToken.statusCode, 'Alerta sin autenticación');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var gerente = await request(app).get('/api/alertas').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(gerente.statusCode).toBe(200);
    registrarCaso('/api/alertas', 'rol', 'GERENTE_GENERAL', 'Gerente o personal de operaciones', 200, gerente.statusCode, 'Lista autorizada');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: null });
    var cliente = await request(app).get('/api/alertas').set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));
    expect(cliente.statusCode).toBe(403);
    registrarCaso('/api/alertas', 'rol', 'CLIENTE', 'No permitido', 403, cliente.statusCode, 'Cliente rechazado');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    var idInvalido = await request(app).patch('/api/alertas/abc/leida').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(idInvalido.statusCode).toBe(400);
    registrarCaso('/api/alertas/:id/leida', 'id', 'abc', 'Entero positivo', 400, idInvalido.statusCode, 'ID inválido');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.alerta.updateMany.mockResolvedValueOnce({ count: 1 });
    var marcada = await request(app).patch('/api/alertas/1/leida').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(marcada.statusCode).toBe(200);
    registrarCaso('/api/alertas/:id/leida', 'id', 1, 'Alerta existente', 200, marcada.statusCode, 'Alerta marcada');
  });

  test('planes específicos valida asistentes, fechas y horario', async function() {
    prepararUsuarioRol('GERENTE_GENERAL');
    var asistentes = await request(app).put('/api/planes-especificos/1/ajustar-asistentes')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({ nuevosAsistentes: 0 });
    expect(asistentes.statusCode).toBe(400);
    registrarCaso('/api/planes-especificos/:id/ajustar-asistentes', 'nuevosAsistentes', 0, 'Entero > 0', 400, asistentes.statusCode, 'Aforo mínimo inválido');

    prepararUsuarioRol('GERENTE_GENERAL');
    var sinFecha = await request(app).put('/api/planes-especificos/1/reprogramar-fecha')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({});
    expect(sinFecha.statusCode).toBe(400);
    registrarCaso('/api/planes-especificos/:id/reprogramar-fecha', 'nuevaFecha', '(vacía)', 'Fecha obligatoria', 400, sinFecha.statusCode, 'Fecha ausente');

    prisma.planEspecifico.findUnique.mockResolvedValueOnce(null);
    prepararUsuarioRol('JEFE_OPERACIONES');
    var inexistente = await request(app).put('/api/planes-especificos/999/reprogramar-fecha')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send({ nuevaFecha: '2026-12-20' });
    expect(inexistente.statusCode).toBe(404);
    registrarCaso('/api/planes-especificos/:id/reprogramar-fecha', 'id', 999, 'Evento debe existir', 404, inexistente.statusCode, 'Evento inexistente');
  });

  test('solo Jefe de Operaciones y Gerente General pueden modificar el catálogo', async function() {
    prepararUsuarioRol('PRODUCCION_OPERACIONES');
    var produccion = await request(app).post('/api/catalogo/plan-base')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'PRODUCCION_OPERACIONES'))
      .send({ costoBase: 100, descripcion: 'Plan' });
    expect(produccion.statusCode).toBe(403);

    prepararUsuarioRol('JEFE_OPERACIONES');
    var jefe = await request(app).post('/api/catalogo/plan-base')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send({});
    expect(jefe.statusCode).toBe(400);

    prepararUsuarioRol('GERENTE_GENERAL');
    var gerente = await request(app).post('/api/catalogo/plan-base')
      .set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'))
      .send({});
    expect(gerente.statusCode).toBe(400);
  });

  test('equipos arrendados valida registro, devolución y eliminación', async function() {
    var sinDocumento = await solicitudConRol(request(app).post('/api/equipos-arrendados'), 'GERENTE_GENERAL').send({});
    expect(sinDocumento.statusCode).toBe(400);
    registrarCaso('/api/equipos-arrendados', 'POST body', '{}', 'Proveedor, equipo, fechas, receptor, garantía y evento válidos', 400, sinDocumento.statusCode, 'Registro incompleto');

    prisma.equipoArrendado.findUnique.mockResolvedValueOnce(null);
    var devolver = await solicitudConRol(request(app).patch('/api/equipos-arrendados/999/devolver'), 'GERENTE_GENERAL');
    expect(devolver.statusCode).toBe(404);
    registrarCaso('/api/equipos-arrendados/:id/devolver', 'id', 999, 'Debe existir', 404, devolver.statusCode, 'Equipo inexistente');

    prisma.equipoArrendado.findUnique.mockResolvedValueOnce(null);
    var eliminar = await solicitudConRol(request(app).delete('/api/equipos-arrendados/999'), 'GERENTE_GENERAL');
    expect(eliminar.statusCode).toBe(404);
    registrarCaso('/api/equipos-arrendados/:id', 'DELETE id', 999, 'Debe existir', 404, eliminar.statusCode, 'Equipo inexistente');
  });

  test('usuarios cubre rol permitido, denegado y cliente', async function() {
    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: { rut: '11111111-1' } });
    var operaciones = await request(app).get('/api/usuarios').set('Authorization', 'Bearer ' + crearToken('11111111-1', 'PERSONAL_OPERACIONES'));
    expect(operaciones.statusCode).toBe(403);
    registrarCaso('/api/usuarios', 'rol', 'PERSONAL_OPERACIONES', 'Solo GERENTE_GENERAL permitido', 403, operaciones.statusCode, 'Rol insuficiente');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null });
    prisma.usuario.findMany.mockResolvedValueOnce([]);
    var gerente = await request(app).get('/api/usuarios').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(gerente.statusCode).toBe(200);
    registrarCaso('/api/usuarios', 'rol', 'GERENTE_GENERAL', 'Rol exclusivo permitido', 200, gerente.statusCode, 'Gerente autorizado');

    prisma.usuario.findUnique.mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: null });
    var cliente = await request(app).get('/api/usuarios').set('Authorization', 'Bearer ' + crearToken('18765432-7', 'CLIENTE'));
    expect(cliente.statusCode).toBe(403);
    registrarCaso('/api/usuarios', 'rol', 'CLIENTE', 'Solo GERENTE_GENERAL permitido', 403, cliente.statusCode, 'Cliente rechazado');

    prisma.usuario.findUnique
      .mockResolvedValueOnce({ gerenteGeneral: { rut: '12345678-5' }, personalOperaciones: null })
      .mockResolvedValueOnce(null);
    var usuarioInexistente = await request(app).delete('/api/usuarios/99999999-9').set('Authorization', 'Bearer ' + crearToken('12345678-5', 'GERENTE_GENERAL'));
    expect(usuarioInexistente.statusCode).toBe(404);
    registrarCaso('/api/usuarios/:rut', 'DELETE rut', '99999999-9', 'Usuario debe existir', 404, usuarioInexistente.statusCode, 'Usuario inexistente');
  });

  test('jefe de operaciones solo puede gestionar cuentas de personal eventual', async function() {
    prisma.personalEventual.findMany.mockResolvedValueOnce([{
      rut: '11111111-1',
      usuario: { rut: '11111111-1', nombre: 'Ana Ejemplo', email: 'ana@example.cl' }
    }]);
    var jefePuedeVerUsuarios = await solicitudConRol(
      request(app).get('/api/usuarios'),
      'JEFE_OPERACIONES'
    );
    expect(jefePuedeVerUsuarios.statusCode).toBe(200);
    expect(jefePuedeVerUsuarios.body.datos).toEqual([{
      rut: '11111111-1',
      nombre: 'Ana Ejemplo',
      email: 'ana@example.cl',
      rol: 'PERSONAL_EVENTUAL',
      personalEventual: { rut: '11111111-1' }
    }]);
    expect(prisma.usuario.findMany).not.toHaveBeenCalled();

    var jefeNoPuedeCrearCliente = await solicitudConRol(
      request(app).post('/api/usuarios'),
      'JEFE_OPERACIONES'
    ).send({
      rut: '11111111-1',
      nombre: 'Ana Ejemplo',
      email: 'ana@example.cl',
      password: 'claveSegura123',
      rol: 'CLIENTE',
      fono: '+56912345678'
    });
    expect(jefeNoPuedeCrearCliente.statusCode).toBe(403);

    prisma.usuario.findFirst.mockResolvedValueOnce(null);
    prisma.$transaction.mockImplementationOnce(async function(callback) {
      var tx = {
        usuario: {
          create: jest.fn().mockResolvedValue({
            rut: '11111111-1',
            nombre: 'Ana Ejemplo',
            email: 'ana@example.cl'
          })
        },
        personalEventual: { create: jest.fn().mockResolvedValue({ rut: '11111111-1' }) }
      };
      return callback(tx);
    });
    var jefePuedeContratar = await solicitudConRol(
      request(app).post('/api/usuarios'),
      'JEFE_OPERACIONES'
    ).send({
      rut: '11111111-1',
      nombre: 'Ana Ejemplo',
      email: 'ana@example.cl',
      password: 'claveSegura123',
      rol: 'PERSONAL_EVENTUAL'
    });
    expect(jefePuedeContratar.statusCode).toBe(201);
    expect(jefePuedeContratar.body.datos.rol).toBe('PERSONAL_EVENTUAL');

    prisma.usuario.findUnique
      .mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: { especialidad: 'jefe' } })
      .mockResolvedValueOnce({
        rut: '12345678-5',
        gerenteGeneral: { rut: '12345678-5' },
        personalOperaciones: null,
        cliente: null,
        personalEventual: null
      });
    var jefeNoPuedeEditarUsuarios = await solicitudConRol(
      request(app).put('/api/usuarios/12345678-5'),
      'JEFE_OPERACIONES'
    ).send({ nombre: 'Otro nombre' });
    expect(jefeNoPuedeEditarUsuarios.statusCode).toBe(403);

    prisma.usuario.findUnique
      .mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: { especialidad: 'jefe' } })
      .mockResolvedValueOnce({
        rut: '12345678-5',
        gerenteGeneral: { rut: '12345678-5' },
        personalEventual: null
      });
    var jefeNoPuedeEliminarUsuarios = await solicitudConRol(
      request(app).delete('/api/usuarios/12345678-5'),
      'JEFE_OPERACIONES'
    );
    expect(jefeNoPuedeEliminarUsuarios.statusCode).toBe(403);

    prisma.usuario.findUnique
      .mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: { especialidad: 'jefe' } })
      .mockResolvedValueOnce({
        rut: '11111111-1',
        nombre: 'Ana Ejemplo',
        email: 'ana@example.cl',
        gerenteGeneral: null,
        personalOperaciones: null,
        cliente: null,
        personalEventual: { rut: '11111111-1' }
      });
    prisma.$transaction.mockImplementationOnce(async function(callback) {
      return callback({ usuario: { update: jest.fn().mockResolvedValue({}) } });
    });
    var jefePuedeEditarPersonal = await request(app)
      .put('/api/usuarios/11111111-1')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send({ nombre: 'Ana Editada' });
    expect(jefePuedeEditarPersonal.statusCode).toBe(200);

    prisma.usuario.findUnique
      .mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: { especialidad: 'jefe' } })
      .mockResolvedValueOnce({
        rut: '11111111-1',
        personalEventual: { rut: '11111111-1' }
      });
    var jefeNoPuedeCambiarRol = await request(app)
      .put('/api/usuarios/11111111-1')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'))
      .send({ nuevoRol: 'CLIENTE' });
    expect(jefeNoPuedeCambiarRol.statusCode).toBe(403);

    prisma.usuario.findUnique
      .mockResolvedValueOnce({ gerenteGeneral: null, personalOperaciones: { especialidad: 'jefe' } })
      .mockResolvedValueOnce({
        rut: '11111111-1',
        personalEventual: { rut: '11111111-1' }
      });
    prisma.$transaction.mockResolvedValueOnce([]);
    var jefePuedeEliminarPersonal = await request(app)
      .delete('/api/usuarios/11111111-1')
      .set('Authorization', 'Bearer ' + crearToken('11111111-1', 'JEFE_OPERACIONES'));
    expect(jefePuedeEliminarPersonal.statusCode).toBe(200);

    prisma.usuario.findUnique.mockReset();
    var produccionNoPuedeContratar = await solicitudConRol(
      request(app).post('/api/usuarios'),
      'PRODUCCION_OPERACIONES'
    ).send({
      rut: '11111111-1',
      nombre: 'Ana Ejemplo',
      email: 'ana@example.cl',
      password: 'claveSegura123',
      rol: 'PERSONAL_EVENTUAL'
    });
    expect(produccionNoPuedeContratar.statusCode).toBe(403);
  });

  test('reglas de eventos valida parámetros faltantes y válidos', async function() {
    var rutaMontada = await request(appProduccion)
      .post('/api/reglas-eventos/validar-fecha')
      .send({ diasRestantes: 30 });
    expect(rutaMontada.statusCode).toBe(200);

    var faltaFecha = await request(app).post('/api/reglas-eventos/validar-fecha').send({});
    expect(faltaFecha.statusCode).toBe(400);
    registrarCaso('/api/reglas-eventos/validar-fecha', 'diasRestantes', '(vacío)', 'Obligatorio', 400, faltaFecha.statusCode, 'Parámetro ausente');

    var fecha = await request(app).post('/api/reglas-eventos/validar-fecha').send({ diasRestantes: 30 });
    expect(fecha.statusCode).toBe(200);
    registrarCaso('/api/reglas-eventos/validar-fecha', 'diasRestantes', 30, 'Número entero', 200, fecha.statusCode, 'Fecha válida');

    var faltaInvitados = await request(app).post('/api/reglas-eventos/validar-invitados').send({});
    expect(faltaInvitados.statusCode).toBe(400);
    registrarCaso('/api/reglas-eventos/validar-invitados', 'cantidadActual/nueva', '(vacías)', 'Tres parámetros obligatorios', 400, faltaInvitados.statusCode, 'Parámetros ausentes');

    var invitados = await request(app).post('/api/reglas-eventos/validar-invitados').send({ diasRestantes: 30, cantidadActual: 100, cantidadNueva: 120 });
    expect(invitados.statusCode).toBe(200);
    registrarCaso('/api/reglas-eventos/validar-invitados', 'cantidadNueva', 120, 'Cantidad nueva válida', 200, invitados.statusCode, 'Cambio válido');
  });
});