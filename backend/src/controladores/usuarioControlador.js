var { PrismaClient } = require('@prisma/client');
var prisma = new PrismaClient();
var bcrypt = require('bcrypt');
var { normalizarRut } = require('../servicios/rutServicio');

const ROLES_PERMITIDOS = [
  'GERENTE_GENERAL',
  'PERSONAL_OPERACIONES',
  'CLIENTE',
  'PERSONAL_EVENTUAL'
];
const ESPECIALIDADES_OPERACIONES = ['jefe', 'produccion', 'comercial'];

var obtenerUsuarios = async (req, res) => {
  try {
    const esJefeOperaciones =
      req.roles?.includes('JEFE_OPERACIONES') &&
      !req.roles?.includes('GERENTE_GENERAL');

    if (esJefeOperaciones) {
      const personalEventual = await prisma.personalEventual.findMany({
        include: {
          usuario: {
            select: { rut: true, nombre: true, email: true }
          }
        }
      });

      const usuariosFormateados = personalEventual.map((persona) => ({
        rut: persona.usuario.rut,
        nombre: persona.usuario.nombre,
        email: persona.usuario.email,
        rol: 'PERSONAL_EVENTUAL',
        personalEventual: { rut: persona.rut }
      }));

      return res.status(200).json({
        exito: true,
        datos: usuariosFormateados
      });
    }

    var usuarios = await prisma.usuario.findMany({
      include: {
        gerenteGeneral: true,
        personalOperaciones: true,
        cliente: true,
        personalEventual: true
      }
    });

    var usuariosFormateados = usuarios.map(function(usuario) {
      var rol = 'SIN_ROL';

      if (usuario.gerenteGeneral && (!Array.isArray(usuario.gerenteGeneral) || usuario.gerenteGeneral.length > 0)) {
        rol = 'GERENTE_GENERAL';
      } else if (usuario.personalOperaciones && (!Array.isArray(usuario.personalOperaciones) || usuario.personalOperaciones.length > 0)) {
        rol = 'PERSONAL_OPERACIONES';
      } else if (usuario.cliente && (!Array.isArray(usuario.cliente) || usuario.cliente.length > 0)) {
        rol = 'CLIENTE';
      } else if (usuario.personalEventual && (!Array.isArray(usuario.personalEventual) || usuario.personalEventual.length > 0)) {
        rol = 'PERSONAL_EVENTUAL';
      }

      var { password, ...usuarioSinPassword } = usuario;

      return {
        ...usuarioSinPassword,
        rol,
        ...(usuario.personalOperaciones && {
          especialidad: usuario.personalOperaciones.especialidad
        })
      };
    });

    return res.status(200).json({
      exito: true,
      datos: usuariosFormateados
    });
  } catch (error) {
    console.error('Error al obtener usuarios:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al obtener la lista de usuarios.'
    });
  }
};

var crearUsuario = async (req, res) => {
  try {
    var { rut, nombre, email, password, rol, especialidad, fono } = req.body;

    // 1. Validar y normalizar el RUT
    var rutValido = normalizarRut(rut);
    if (!rutValido) {
      return res.status(400).json({
        exito: false,
        mensaje: 'El RUT ingresado no es válido. Debe tener entre 7 y 8 números sin letras antes del guión (ej: 12345678-9).'
      });
    }

    if (!nombre || !email || !password) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Todos los campos son obligatorios.'
      });
    }

    if (!ROLES_PERMITIDOS.includes(rol)) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Debe seleccionar un tipo de usuario válido.'
      });
    }

    if (rol === 'PERSONAL_OPERACIONES' && !ESPECIALIDADES_OPERACIONES.includes(especialidad)) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Debe seleccionar una especialidad válida para Personal de Operaciones.'
      });
    }

    if (rol === 'CLIENTE' && (typeof fono !== 'string' || !fono.trim())) {
      return res.status(400).json({
        exito: false,
        mensaje: 'El teléfono es obligatorio para crear un cliente.'
      });
    }

    // 2. Verificar duplicados
    var usuarioExistente = await prisma.usuario.findFirst({
      where: {
        OR: [
          { rut: rutValido },
          { email: email }
        ]
      }
    });

    if (usuarioExistente) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Ya existe una cuenta registrada con ese RUT o Email.'
      });
    }

    // 3. Encriptar contraseña
    var hashedPassword = await bcrypt.hash(password, 10);

    // Crear el perfil correspondiente al tipo de usuario seleccionado.
    var nuevoUsuario = await prisma.$transaction(async (tx) => {
      var usuario = await tx.usuario.create({
        data: {
          rut: rutValido,
          nombre: nombre.trim(),
          email: email.trim().toLowerCase(),
          password: hashedPassword
        }
      });

      if (rol === 'GERENTE_GENERAL') {
        await tx.gerenteGeneral.create({ data: { rut: rutValido } });
      } else if (rol === 'PERSONAL_OPERACIONES') {
        await tx.personalOperaciones.create({
          data: { rut: rutValido, especialidad, fono: '' }
        });
      } else if (rol === 'CLIENTE') {
        await tx.cliente.create({
          data: { rut: rutValido, fono: fono.trim() }
        });
      } else {
        await tx.personalEventual.create({ data: { rut: rutValido } });
      }

      return usuario;
    });

    return res.status(201).json({
      exito: true,
      mensaje: 'Usuario creado exitosamente.',
      datos: {
        rut: nuevoUsuario.rut,
        nombre: nuevoUsuario.nombre,
        email: nuevoUsuario.email,
        rol,
        ...(rol === 'PERSONAL_OPERACIONES' && { especialidad })
      }
    });

  } catch (error) {
    console.error('Error al crear usuario:', error);
    return res.status(500).json({ exito: false, mensaje: 'Error interno al crear el usuario.' });
  }
};

var modificarUsuario = async (req, res) => {
  try {
    var { rut } = req.params;
    var { nombre, email, password, nuevoRol, nuevoRut, especialidad, fono } = req.body;

    var usuarioExiste = await prisma.usuario.findUnique({
      where: { rut: rut },
      include: {
        gerenteGeneral: true,
        personalOperaciones: true,
        cliente: true,
        personalEventual: true
      }
    });

    if (!usuarioExiste) {
      return res.status(404).json({
        exito: false,
        mensaje: 'El usuario a modificar no existe.'
      });
    }

    const esJefeOperaciones =
      req.roles?.includes('JEFE_OPERACIONES') &&
      !req.roles?.includes('GERENTE_GENERAL');
    if (esJefeOperaciones && !usuarioExiste.personalEventual) {
      return res.status(403).json({
        exito: false,
        mensaje: 'El Jefe de Operaciones solo puede modificar cuentas de Personal Eventual.'
      });
    }
    if (esJefeOperaciones && nuevoRol) {
      return res.status(403).json({
        exito: false,
        mensaje: 'El Jefe de Operaciones no puede cambiar el rol de una cuenta.'
      });
    }
    if (esJefeOperaciones && nuevoRut && nuevoRut !== rut) {
      return res.status(403).json({
        exito: false,
        mensaje: 'Solo el Gerente General puede cambiar el RUT de una cuenta.'
      });
    }

    if (email && email !== usuarioExiste.email) {
      var emailOcupado = await prisma.usuario.findUnique({ where: { email: email } });
      if (emailOcupado) {
        return res.status(400).json({ exito: false, mensaje: 'El correo electrónico ya está registrado.' });
      }
    }

    if (nuevoRut && nuevoRut !== rut) {
      var rutOcupado = await prisma.usuario.findUnique({ where: { rut: nuevoRut } });
      if (rutOcupado) {
        return res.status(400).json({ exito: false, mensaje: 'El nuevo RUT ya está registrado.' });
      }
    }

    if (nuevoRol && !ROLES_PERMITIDOS.includes(nuevoRol)) {
      return res.status(400).json({
        exito: false,
        mensaje: 'El rol seleccionado no es válido.'
      });
    }
    if (nuevoRol === 'PERSONAL_OPERACIONES' &&
        !ESPECIALIDADES_OPERACIONES.includes(especialidad || usuarioExiste.personalOperaciones?.especialidad)) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Debe seleccionar una especialidad válida para Personal de Operaciones.'
      });
    }
    if (nuevoRol === 'CLIENTE' && !usuarioExiste.cliente && (typeof fono !== 'string' || !fono.trim())) {
      return res.status(400).json({
        exito: false,
        mensaje: 'El teléfono es obligatorio para asignar el tipo Cliente.'
      });
    }

    var rutFinal = nuevoRut || rut;
    var rolFinal = 'SIN_ROL';

    if (usuarioExiste.gerenteGeneral) rolFinal = 'GERENTE_GENERAL';
    else if (usuarioExiste.personalOperaciones) rolFinal = 'PERSONAL_OPERACIONES';
    else if (usuarioExiste.cliente) rolFinal = 'CLIENTE';
    else if (usuarioExiste.personalEventual) rolFinal = 'PERSONAL_EVENTUAL';

    if (nuevoRol) {
      rolFinal = nuevoRol;
    }

    await prisma.$transaction(async (tx) => {
      if (nuevoRol || (nuevoRut && nuevoRut !== rut)) {
        await tx.gerenteGeneral.deleteMany({ where: { rut: rut } });
        await tx.personalOperaciones.deleteMany({ where: { rut: rut } });
        await tx.cliente.deleteMany({ where: { rut: rut } });
        await tx.personalEventual.deleteMany({ where: { rut: rut } });
      }

      var datosActualizar = {};
      if (nombre) datosActualizar.nombre = nombre;
      if (email) datosActualizar.email = email;
      if (nuevoRut) datosActualizar.rut = nuevoRut;
      if (password) {
        datosActualizar.password = await bcrypt.hash(password, 10);
      }

      if (Object.keys(datosActualizar).length > 0) {
        await tx.usuario.update({
          where: { rut: rut },
          data: datosActualizar
        });
      }

      if (nuevoRol || (nuevoRut && nuevoRut !== rut)) {
        if (rolFinal === 'GERENTE_GENERAL') {
          await tx.gerenteGeneral.create({ data: { rut: rutFinal } });
        } else if (rolFinal === 'PERSONAL_OPERACIONES') {
          await tx.personalOperaciones.create({
            data: {
              rut: rutFinal,
              especialidad: especialidad || usuarioExiste.personalOperaciones?.especialidad || 'produccion',
              fono: ''
            }
          });
        } else if (rolFinal === 'CLIENTE') {
          await tx.cliente.create({
            data: {
              rut: rutFinal,
              fono: fono?.trim() || usuarioExiste.cliente?.fono || ''
            }
          });
        } else if (rolFinal === 'PERSONAL_EVENTUAL') {
          await tx.personalEventual.create({ data: { rut: rutFinal } });
        }
      }
    });

    return res.status(200).json({
      exito: true,
      mensaje: 'Usuario actualizado correctamente.',
      datos: {
        rut: rutFinal,
        nombre: nombre || usuarioExiste.nombre,
        email: email || usuarioExiste.email,
        rol: rolFinal,
        ...(rolFinal === 'PERSONAL_OPERACIONES' && {
          especialidad: especialidad || usuarioExiste.personalOperaciones?.especialidad || 'produccion'
        })
      }
    });
  } catch (error) {
    console.error('Error al modificar usuario:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al modificar el usuario.'
    });
  }
};

var eliminarUsuario = async (req, res) => {
  try {
    var { rut } = req.params;

    var usuarioExiste = await prisma.usuario.findUnique({
      where: { rut: rut },
      include: { personalEventual: true }
    });
    if (!usuarioExiste) {
      return res.status(404).json({ exito: false, mensaje: 'El usuario a eliminar no existe.' });
    }

    const esJefeOperaciones =
      req.roles?.includes('JEFE_OPERACIONES') &&
      !req.roles?.includes('GERENTE_GENERAL');
    if (esJefeOperaciones && !usuarioExiste.personalEventual) {
      return res.status(403).json({
        exito: false,
        mensaje: 'El Jefe de Operaciones solo puede eliminar cuentas de Personal Eventual.'
      });
    }

    await prisma.$transaction([
      prisma.gerenteGeneral.deleteMany({ where: { rut: rut } }),
      prisma.personalOperaciones.deleteMany({ where: { rut: rut } }),
      prisma.cliente.deleteMany({ where: { rut: rut } }),
      prisma.personalEventual.deleteMany({ where: { rut: rut } }),
      prisma.usuario.delete({ where: { rut: rut } })
    ]);

    return res.status(200).json({
      exito: true,
      mensaje: 'Usuario eliminado exitosamente.'
    });
  } catch (error) {
    console.error('Error al eliminar usuario:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al eliminar el usuario.'
    });
  }
};

module.exports = { obtenerUsuarios, crearUsuario, modificarUsuario, eliminarUsuario };