const prisma = require('../infraestructura/prisma');
const {
  MAX_VEHICULOS_SIN_COSTO,
  COSTO_VEHICULO_ADICIONAL
} = require('../servicios/vehiculoConstantes');

const obtenerDiaLocalChile = (fecha) => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(fecha));
};

const esEstadoBloqueado = (disponibilidad) => {
  const estado = String(disponibilidad || '').trim().toLowerCase();
  return estado === 'no disponible' || estado === 'inactivo';
};

const obtenerResumenDisponibilidad = (asignaciones) => {
  if (asignaciones.length === 0) return 'Disponible';
  if (asignaciones.length === 1) {
    const asignacion = asignaciones[0];
    return `Asignado a Evento #${asignacion.planEspecificoId} (${asignacion.rolAsignado})`;
  }
  return `Asignado a ${asignaciones.length} eventos (${asignaciones
    .map((asignacion) => `#${asignacion.planEspecificoId}`)
    .join(', ')})`;
};

const actualizarDisponibilidadDesdeAsignaciones = async (tx, personalRut) => {
  const asignaciones = await tx.asignacionPersonal.findMany({
    where: { personalRut },
    orderBy: { fechaAsignacion: 'asc' }
  });
  const disponibilidad = obtenerResumenDisponibilidad(asignaciones);

  await tx.personalEventual.update({
    where: { rut: personalRut },
    data: { disponibilidad }
  });

  return { asignaciones, disponibilidad };
};

// GET /api/personal
const obtenerPersonal = async (req, res) => {
  try {
    const personal = await prisma.personalEventual.findMany({
      include: {
        usuario: {
          select: { nombre: true, email: true }
        },
        asignaciones: {
          include: {
            planEspecifico: {
              select: { idPE: true, descripcion: true, fecha: true }
            }
          },
          orderBy: { fechaAsignacion: 'asc' }
        }
      }
    });

    const respuestaFormateada = personal.map((p) => ({
      rut: p.rut,
      nombre: p.usuario?.nombre || 'Sin Nombre',
      rol: p.rol,
      estado: p.disponibilidad,
      Estado: p.disponibilidad,
      licencias: p.licencias || [],
      asignaciones: p.asignaciones || [],
      telefono: p.fono,
      tallaDeRopa: p.tallaDeRopa,
      evaluacionDesempeno: p.evaluacionDesempeno,
      experiencia: p.experiencia,
      fechaNacimiento: 'No registrada'
    }));

    res.status(200).json(respuestaFormateada);
  } catch (error) {
    console.error('Error al obtener el personal:', error);
    res.status(500).json({ error: 'Error interno al consultar la base de datos' });
  }
};

// GET /api/personal/mis-trabajos
const obtenerMisTrabajos = async (req, res) => {
  try {
    const personal = await prisma.personalEventual.findUnique({
      where: { rut: req.usuario.rut },
      select: {
        evaluacionDesempeno: true,
        asignaciones: {
          select: {
            id: true,
            rolAsignado: true,
            descripcionTrabajo: true,
            sueldoAsignado: true,
            fechaAsignacion: true,
            confirmadaEn: true,
            planEspecifico: {
              select: {
                idPE: true,
                descripcion: true,
                fecha: true,
                lugar: true
              }
            }
          },
          orderBy: { fechaAsignacion: 'asc' }
        }
      }
    });

    if (!personal) {
      return res.status(404).json({ mensaje: 'No se encontró el perfil de personal eventual.' });
    }

    return res.status(200).json({
      evaluacionDesempeno: personal.evaluacionDesempeno,
      trabajos: personal.asignaciones
    });
  } catch (error) {
    console.error('Error al obtener los trabajos del personal eventual:', error);
    return res.status(500).json({ mensaje: 'No se pudieron obtener tus trabajos asignados.' });
  }
};

const confirmarAsistencia = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ mensaje: 'El ID de la asignación no es válido.' });
    }

    const resultado = await prisma.asignacionPersonal.updateMany({
      where: { id, personalRut: req.usuario.rut },
      data: { confirmadaEn: new Date() }
    });

    if (resultado.count === 0) {
      return res.status(404).json({ mensaje: 'No se encontró una asignación tuya con ese ID.' });
    }

    return res.status(200).json({ mensaje: 'Asistencia confirmada correctamente.' });
  } catch (error) {
    console.error('Error al confirmar asistencia:', error);
    return res.status(500).json({ mensaje: 'No se pudo confirmar la asistencia.' });
  }
};

// POST /api/personal
const crearPersonal = async (req, res) => {
  try {
    const { nombre, rut, rol, telefono, estado } = req.body;

    if (!rut || !nombre) {
      return res.status(400).json({ error: 'El RUT y Nombre son obligatorios' });
    }

    const nuevoRegistro = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.create({
        data: {
          rut,
          nombre,
          email: `${rut.replace(/[^0-9kK]/g, '')}@nes.cl`,
          password: 'password123'
        }
      });

      const personal = await tx.personalEventual.create({
        data: {
          rut: usuario.rut,
          rol: rol || 'No definido',
          disponibilidad: estado || 'Disponible',
          fono: telefono || '',
          experiencia: 'Sin registrar',
          evaluacionDesempeno: 'No calificada',
          datosDePago: 'Pendiente',
          tallaDeRopa: 'M',
          notaFinal: 5.0
        }
      });

      return { usuario, personal };
    });

    res.status(201).json({
      rut: nuevoRegistro.usuario.rut,
      nombre: nuevoRegistro.usuario.nombre,
      rol: nuevoRegistro.personal.rol,
      estado: nuevoRegistro.personal.disponibilidad,
      telefono: nuevoRegistro.personal.fono
    });
  } catch (error) {
    console.error('Error al crear personal:', error);
    res.status(500).json({ error: 'Error al guardar el personal en la base de datos' });
  }
};

// POST /api/personal/asignar (RF7) — Permite múltiples eventos en días distintos, bloquea el mismo día
const asignarPersonalAEvento = async (req, res) => {
  try {
    const { rut, idPE, rolAsignado } = req.body;

    if (!rut || !idPE) {
      return res.status(400).json({ error: 'El RUT del trabajador y el ID del evento son obligatorios' });
    }

    const descripcionRecibida = req.body.descripcionTrabajo;
    if (descripcionRecibida != null && typeof descripcionRecibida !== 'string') {
      return res.status(400).json({ error: 'La descripción del trabajo debe ser texto.' });
    }

    const descripcionTrabajo =
      typeof descripcionRecibida === 'string' ? descripcionRecibida.trim() : '';
    if (descripcionTrabajo.length > 1000) {
      return res.status(400).json({
        error: 'La descripción del trabajo no puede superar los 1000 caracteres.'
      });
    }

    const valorSueldo = req.body.sueldoAsignado;
    const sueldoAsignado =
      valorSueldo === undefined || valorSueldo === null || valorSueldo === ''
        ? null
        : Number(valorSueldo);

    if (sueldoAsignado !== null && (!Number.isSafeInteger(sueldoAsignado) || sueldoAsignado <= 0)) {
      return res.status(400).json({
        error: 'El sueldo asignado debe ser un monto entero mayor a 0 o dejarse vacío.'
      });
    }

    const idEventoNum = Number(idPE);
    const rutLimpio = String(rut).trim();

    const [trabajador, evento] = await Promise.all([
      prisma.personalEventual.findUnique({
        where: { rut: rutLimpio },
        include: {
          asignaciones: { include: { planEspecifico: true } }
        }
      }),
      prisma.planEspecifico.findUnique({
        where: { idPE: idEventoNum }
      })
    ]);

    if (!trabajador) {
      return res.status(404).json({ error: 'El trabajador especificado no existe' });
    }

    if (!evento) {
      return res.status(404).json({ error: 'El evento especificado no existe' });
    }

    if (esEstadoBloqueado(trabajador.disponibilidad)) {
      return res.status(400).json({
        error: `El trabajador figura como "${trabajador.disponibilidad}" y no puede ser asignado.`
      });
    }

    const diaEvento = obtenerDiaLocalChile(evento.fecha);

    // 1. Verificar que no esté ya asignado a este mismo evento
    const yaEnMismoEvento = trabajador.asignaciones.some(
      (a) => a.planEspecificoId === idEventoNum
    );
    if (yaEnMismoEvento) {
      return res.status(400).json({
        error: `El trabajador ya se encuentra asignado al evento #${idEventoNum} ("${evento.descripcion}").`
      });
    }

    // 2. Verificar que no tenga otro evento asignado el mismo día calendario
    const choqueMismoDia = trabajador.asignaciones.find(
      (a) => obtenerDiaLocalChile(a.planEspecifico.fecha) === diaEvento
    );
    if (choqueMismoDia) {
      return res.status(400).json({
        error: `No se puede asignar: el trabajador ya está ocupado el ${diaEvento} en el evento #${choqueMismoDia.planEspecifico.idPE} ("${choqueMismoDia.planEspecifico.descripcion}").`
      });
    }

    // 3. Verificar también que no tenga una reserva como chofer de vehículo ese mismo día
    const reservasVehiculo = await prisma.reservaVehiculo.findMany({
      where: { conductorRut: rutLimpio, estado: 'RESERVADO' },
      include: { planEspecifico: true }
    });
    const choqueChofer = reservasVehiculo.find(
      (r) => obtenerDiaLocalChile(r.planEspecifico.fecha) === diaEvento
    );
    if (choqueChofer) {
      return res.status(400).json({
        error: `No se puede asignar: el trabajador ya está asignado como chofer el ${diaEvento} en el evento #${choqueChofer.planEspecifico.idPE}.`
      });
    }

    const rolFinal = (rolAsignado || 'Operativo').trim();

    const resultado = await prisma.$transaction(async (tx) => {
      await tx.asignacionPersonal.create({
        data: {
          personalRut: rutLimpio,
          planEspecificoId: idEventoNum,
          rolAsignado: rolFinal,
          descripcionTrabajo: descripcionTrabajo || null,
          sueldoAsignado,
          fechaAsignacion: new Date(`${diaEvento}T00:00:00.000Z`)
        }
      });

      const todasLasAsignaciones = await tx.asignacionPersonal.findMany({
        where: { personalRut: rutLimpio },
        include: { planEspecifico: true },
        orderBy: { fechaAsignacion: 'asc' }
      });

      const resumenDisponibilidad =
        todasLasAsignaciones.length === 1
          ? `Asignado a Evento #${idEventoNum} (${rolFinal})`
          : `Asignado a ${todasLasAsignaciones.length} eventos (${todasLasAsignaciones
              .map((a) => `#${a.planEspecificoId}`)
              .join(', ')})`;

      const personalActualizado = await tx.personalEventual.update({
        where: { rut: rutLimpio },
        data: {
          disponibilidad: resumenDisponibilidad
        }
      });

      const fechaEvento = new Intl.DateTimeFormat('es-CL', {
        dateStyle: 'long',
        timeZone: 'America/Santiago'
      }).format(evento.fecha);

      await tx.alerta.create({
        data: {
          razon: 'Nuevo evento asignado',
          contenido: `Se te asignó el evento "${evento.descripcion}". Fecha: ${fechaEvento}. Lugar: ${evento.lugar}.`,
          tipo: `ASIGNACION_PERSONAL_${rutLimpio}`,
          personalEventualRut: rutLimpio,
          planEspecificoId: idEventoNum
        }
      });

      return { personalActualizado, totalEventos: todasLasAsignaciones.length };
    });

    res.status(200).json({
      mensaje: `Personal asignado exitosamente al evento ${evento.descripcion || `#${idEventoNum}`} (${diaEvento}). Total eventos asignados: ${resultado.totalEventos}.`,
      personal: resultado.personalActualizado
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({
        error: 'El trabajador ya tiene una asignación registrada para ese mismo día.'
      });
    }
    console.error('Error al asignar personal:', error);
    res.status(500).json({ error: 'No se pudo completar la asignacion del personal' });
  }
};

const actualizarAsignacionPersonal = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ mensaje: 'El ID de la asignación no es válido.' });
    }

    const { rolAsignado } = req.body;
    if (typeof rolAsignado !== 'string' || !rolAsignado.trim() || rolAsignado.trim().length > 100) {
      return res.status(400).json({
        mensaje: 'El rol debe tener entre 1 y 100 caracteres.'
      });
    }

    const descripcionRecibida = req.body.descripcionTrabajo;
    if (descripcionRecibida != null && typeof descripcionRecibida !== 'string') {
      return res.status(400).json({ mensaje: 'La descripción del trabajo debe ser texto.' });
    }
    const descripcionTrabajo =
      typeof descripcionRecibida === 'string' ? descripcionRecibida.trim() : '';
    if (descripcionTrabajo.length > 1000) {
      return res.status(400).json({
        mensaje: 'La descripción del trabajo no puede superar los 1000 caracteres.'
      });
    }

    const valorSueldo = req.body.sueldoAsignado;
    const sueldoAsignado =
      valorSueldo === undefined || valorSueldo === null || valorSueldo === ''
        ? null
        : Number(valorSueldo);
    if (sueldoAsignado !== null && (!Number.isSafeInteger(sueldoAsignado) || sueldoAsignado <= 0)) {
      return res.status(400).json({
        mensaje: 'El sueldo asignado debe ser un monto entero mayor a 0 o dejarse vacío.'
      });
    }

    const actualizada = await prisma.$transaction(async (tx) => {
      const asignacionActual = await tx.asignacionPersonal.findUnique({
        where: { id },
        select: { personalRut: true }
      });
      if (!asignacionActual) return null;

      const asignacion = await tx.asignacionPersonal.update({
        where: { id },
        data: {
          rolAsignado: rolAsignado.trim(),
          descripcionTrabajo: descripcionTrabajo || null,
          sueldoAsignado
        },
        include: {
          planEspecifico: {
            select: { idPE: true, descripcion: true, fecha: true, lugar: true }
          }
        }
      });

      const resultadoDisponibilidad = await actualizarDisponibilidadDesdeAsignaciones(
        tx,
        asignacionActual.personalRut
      );
      return {
        asignacion,
        disponibilidad: resultadoDisponibilidad.disponibilidad
      };
    });

    if (!actualizada) {
      return res.status(404).json({ mensaje: 'La asignación no existe.' });
    }

    return res.status(200).json({
      success: true,
      mensaje: 'La asignación se actualizó correctamente.',
      datos: actualizada
    });
  } catch (error) {
    console.error('Error al actualizar la asignación personal:', error);
    return res.status(500).json({ mensaje: 'No se pudo actualizar la asignación.' });
  }
};

const eliminarAsignacionPersonal = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ mensaje: 'El ID de la asignación no es válido.' });
    }

    const eliminada = await prisma.$transaction(async (tx) => {
      const asignacion = await tx.asignacionPersonal.findUnique({
        where: { id },
        select: {
          id: true,
          personalRut: true,
          planEspecificoId: true
        }
      });
      if (!asignacion) return null;

      const reservaVehiculo = await tx.reservaVehiculo.findFirst({
        where: {
          conductorRut: asignacion.personalRut,
          planEspecificoId: asignacion.planEspecificoId,
          estado: 'RESERVADO'
        },
        include: { planEspecifico: true }
      });

      if (reservaVehiculo) {
        const totalAntesEnEvento = await tx.reservaVehiculo.count({
          where: {
            planEspecificoId: asignacion.planEspecificoId,
            estado: 'RESERVADO'
          }
        });

        await tx.reservaVehiculo.delete({ where: { id: reservaVehiculo.id } });

        if (totalAntesEnEvento > MAX_VEHICULOS_SIN_COSTO) {
          await tx.planEspecifico.update({
            where: { idPE: asignacion.planEspecificoId },
            data: {
              costoTotal: Math.max(
                0,
                reservaVehiculo.planEspecifico.costoTotal - COSTO_VEHICULO_ADICIONAL
              )
            }
          });
        }
      }

      await tx.asignacionPersonal.delete({ where: { id } });
      await tx.alerta.deleteMany({
        where: {
          personalEventualRut: asignacion.personalRut,
          planEspecificoId: asignacion.planEspecificoId,
          tipo: `ASIGNACION_PERSONAL_${asignacion.personalRut}`,
          leida: false
        }
      });

      const resultado = await actualizarDisponibilidadDesdeAsignaciones(tx, asignacion.personalRut);
      return {
        personalRut: asignacion.personalRut,
        asignaciones: resultado.asignaciones,
        disponibilidad: resultado.disponibilidad
      };
    });

    if (!eliminada) {
      return res.status(404).json({ mensaje: 'La asignación no existe.' });
    }

    return res.status(200).json({
      success: true,
      mensaje: 'La asignación se eliminó correctamente.',
      datos: eliminada
    });
  } catch (error) {
    console.error('Error al eliminar la asignación personal:', error);
    return res.status(500).json({ mensaje: 'No se pudo eliminar la asignación.' });
  }
};

module.exports = {
  obtenerPersonal,
  obtenerMisTrabajos,
  confirmarAsistencia,
  crearPersonal,
  asignarPersonalAEvento,
  actualizarAsignacionPersonal,
  eliminarAsignacionPersonal
};