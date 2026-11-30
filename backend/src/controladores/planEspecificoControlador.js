const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { CRUCE_AGENDA, actualizarAlertasTrasGuardar } = require('../servicios/alertasOperativasServicio');
const {
  evaluarAjusteAsistentes,
  evaluarReprogramacionFecha
} = require('../utilidades/reglasEvento');
const { obtenerAsignacionesParaFecha, obtenerRangoFecha } = require('../servicios/disponibilidadInventarioEvento');
const { obtenerFechasBloqueadas } = require('../servicios/agendaOperativaServicio');

// Función auxiliar para validar el orden lógico del horario (opcional, pero si se envía debe cumplir Salida < Llegada < Vuelta)
const validarHorarioEvento = (horario) => {
  if (!horario) return null;

  const { horaSalida, horaLlegada, horaVuelta } = horario;
  if (!horaSalida || !horaLlegada || !horaVuelta) {
    return 'Si se incluye horario, debe contener hora de salida, llegada y vuelta.';
  }

  const salida = new Date(horaSalida);
  const llegada = new Date(horaLlegada);
  const vuelta = new Date(horaVuelta);

  if (isNaN(salida.getTime()) || isNaN(llegada.getTime()) || isNaN(vuelta.getTime())) {
    return 'El formato de las horas enviadas no es válido.';
  }

  if (llegada <= salida) {
    return 'La hora de llegada debe ser posterior a la hora de salida.';
  }

  if (vuelta <= llegada) {
    return 'La hora de vuelta debe ser posterior a la hora de llegada.';
  }

  return null;
};

// 1. Obtener todos los planes especificos / eventos para el Horario Compartido
const obtenerPlanesEspecificos = async (req, res, next) => {
  try {
    if (!req.usuario?.rut) {
      return res.status(403).json({ mensaje: 'No tienes permisos para consultar el horario compartido.' });
    }

    const usuarioDb = await prisma.usuario.findUnique({
      where: { rut: req.usuario.rut },
      select: {
        nombre: true,
        gerenteGeneral: true,
        personalOperaciones: true,
        cliente: true,
        personalEventual: true
      }
    });

    if (!usuarioDb) {
      return res.status(403).json({ mensaje: 'No tienes permisos para consultar el horario compartido.' });
    }

    const esCliente = Boolean(usuarioDb.cliente);
    const esPersonalEventual = Boolean(usuarioDb.personalEventual);
    const esPersonalInterno = Boolean(usuarioDb.gerenteGeneral || usuarioDb.personalOperaciones);

    if (!esCliente && !esPersonalEventual && !esPersonalInterno) {
      return res.status(403).json({ mensaje: 'No tienes permisos para consultar el horario compartido.' });
    }

    const planes = await prisma.planEspecifico.findMany({
      where: {
        estadoCotizacion: { not: 'CANCELADO' },
        ...(esPersonalEventual && !esPersonalInterno && {
          asignaciones: { some: { personalRut: req.usuario.rut } }
        })
      },
      include: {
        horario: true,
        planBase: esPersonalEventual && !esPersonalInterno ? false : true,
        ...(esPersonalInterno && {
          asignacionesInventario: {
            select: {
              inventarioId: true,
              cantidad: true,
              inventario: {
                select: { producto: true, marca: true }
              }
            }
          }
        }),
        ...(esPersonalEventual && !esPersonalInterno && {
          asignaciones: {
            where: { personalRut: req.usuario.rut },
            select: {
              rolAsignado: true,
              descripcionTrabajo: true,
              confirmadaEn: true
            }
          }
        })
      },
      orderBy: { fecha: 'asc' }
    });

    if (esCliente) {
      const rutCliente = req.usuario.rut.toLowerCase();
      const disponibilidad = planes.flatMap((plan) => {
        const esPropio = plan.clienteRut?.toLowerCase() === rutCliente;
        return obtenerFechasBloqueadas(plan).map((fecha) => esPropio
          ? {
              idPE: plan.idPE,
              fecha,
              ocupado: true,
              descripcion: plan.descripcion,
              lugar: plan.lugar,
              numPersonas: plan.numPersonas,
              costoTotal: plan.costoTotal,
              estadoCotizacion: plan.estadoCotizacion,
              horario: plan.horario,
              esPropio: true
            }
          : { idPE: plan.idPE, fecha, ocupado: true });
      });
      return res.status(200).json(disponibilidad);
    }

    if (esPersonalEventual && !esPersonalInterno) {
      const asignados = planes.flatMap((plan) =>
        obtenerFechasBloqueadas(plan).map((fecha) => ({
          idPE: plan.idPE,
          fecha,
          descripcion: plan.descripcion,
          lugar: plan.lugar,
          estadoCotizacion: plan.estadoCotizacion,
          horario: plan.horario,
          asignacion: plan.asignaciones[0]
        }))
      );
      return res.status(200).json(asignados);
    }

    return res.status(200).json(planes.map((plan) => ({
      ...plan,
      fechasBloqueadas: obtenerFechasBloqueadas(plan)
    })));
  } catch (error) {
    next(error);
  }
};

const obtenerRecursosHorario = async (req, res, next) => {
  try {
    if (!req.usuario?.rut) {
      return res.status(403).json({ mensaje: 'No tienes permisos para consultar los recursos.' });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { rut: req.usuario.rut },
      select: { gerenteGeneral: true, personalOperaciones: true }
    });

    if (!usuario || !(usuario.gerenteGeneral || usuario.personalOperaciones)) {
      return res.status(403).json({ mensaje: 'Solo el personal interno puede consultar la disponibilidad de recursos.' });
    }

    const fecha = req.query.fecha;
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return res.status(400).json({ mensaje: 'Debe indicar una fecha válida para consultar recursos.' });
    }

    const rangoFecha = obtenerRangoFecha(fecha);
    if (!rangoFecha || rangoFecha.inicio.toISOString().slice(0, 10) !== fecha) {
      return res.status(400).json({ mensaje: 'La fecha para consultar recursos no es válida.' });
    }

    const excluirEventoId = req.query.excluirEventoId === undefined
      ? undefined
      : Number(req.query.excluirEventoId);
    if (excluirEventoId !== undefined &&
        (!Number.isInteger(excluirEventoId) || excluirEventoId <= 0)) {
      return res.status(400).json({ mensaje: 'El id del evento a excluir no es válido.' });
    }

    const asignaciones = await obtenerAsignacionesParaFecha(prisma, fecha, excluirEventoId);
    const reservadoPorInventario = asignaciones.reduce((acumulado, asignacion) => {
      acumulado.set(
        asignacion.inventarioId,
        (acumulado.get(asignacion.inventarioId) || 0) + asignacion.cantidad
      );
      return acumulado;
    }, new Map());

    const recursos = await prisma.inventario.findMany({
      orderBy: { producto: 'asc' },
      include: {
        mantenciones: {
          where: { estado: 'en mantención' },
          orderBy: { fechaRetornoEstimada: 'asc' },
          select: {
            id: true,
            falla: true,
            taller: true,
            fechaEnvio: true,
            fechaRetornoEstimada: true,
            costoReparacion: true,
            estado: true
          }
        }
      }
    });

    return res.status(200).json(recursos.map((recurso) => {
      const reservadoEnFecha = reservadoPorInventario.get(recurso.id) || 0;
      return {
        ...recurso,
        reservadoEnFecha,
        disponibleParaFecha: Math.max(0, Number(recurso.disponible) - reservadoEnFecha)
      };
    }));
  } catch (error) {
    next(error);
  }
};

// 2. Crear plan especifico
const crearPlanEspecifico = async (req, res, next) => {
  try {
    const errorHorario = validarHorarioEvento(req.body.horario);
    if (errorHorario) {
      return res.status(400).json({ exito: false, mensaje: errorHorario });
    }

    // Aquí va tu lógica existente para crear el plan específico en Prisma
  } catch (error) {
    next(error);
  }
};

// 3. Modificar plan especifico
const modificarPlanEspecifico = async (req, res, next) => {
  try {
    const errorHorario = validarHorarioEvento(req.body.horario);
    if (errorHorario) {
      return res.status(400).json({ exito: false, mensaje: errorHorario });
    }

    // Aquí va tu lógica existente para modificar el plan específico en Prisma
  } catch (error) {
    next(error);
  }
};

// 4. Eliminar plan especifico
const eliminarPlanEspecifico = async (req, res, next) => {
  try {
    // Aquí va tu lógica existente para eliminar
  } catch (error) {
    next(error);
  }
};

// 5. RF4: Ajustar asistentes de un plan especifico
const ajustarAsistentes = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { nuevosAsistentes } = req.body;

    const cantidadNueva = parseInt(nuevosAsistentes, 10);
    if (isNaN(cantidadNueva) || cantidadNueva <= 0) {
      return res.status(400).json({ mensaje: 'La cantidad de asistentes debe ser un numero entero mayor a 0.' });
    }

    const evento = await prisma.planEspecifico.findUnique({
      where: { idPE: parseInt(id, 10) }
    });

    if (!evento) {
      return res.status(404).json({ mensaje: 'El evento especificado no existe.' });
    }

    const asistentesActuales = evento.numPersonas || 0;
    const evaluacion = evaluarAjusteAsistentes(evento.fecha, asistentesActuales, cantidadNueva);

    if (!evaluacion.permitido) {
      return res.status(422).json({
        error: evaluacion.codigo,
        mensaje: evaluacion.mensaje
      });
    }

    const eventoActualizado = await prisma.planEspecifico.update({
      where: { idPE: parseInt(id, 10) },
      data: { numPersonas: cantidadNueva }
    });

    return res.status(200).json({
      mensaje: 'Aforo actualizado con exito.',
      evaluacion,
      evento: eventoActualizado
    });
  } catch (error) {
    next(error);
  }
};

// 6. RF5: Reprogramar fecha de un plan especifico
const reprogramarFecha = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { nuevaFecha } = req.body;

    if (!nuevaFecha) {
      return res.status(400).json({ mensaje: 'Debe ingresar una nueva fecha valida.' });
    }

    const evento = await prisma.planEspecifico.findUnique({
      where: { idPE: parseInt(id, 10) }
    });

    if (!evento) {
      return res.status(404).json({ mensaje: 'El evento especificado no existe.' });
    }

    const evaluacion = evaluarReprogramacionFecha(evento.fecha);

    if (!evaluacion.permitido) {
      return res.status(422).json({
        error: evaluacion.codigo,
        mensaje: evaluacion.mensaje
      });
    }

    const fechaObj = new Date(nuevaFecha);
    const eventoActualizado = await prisma.planEspecifico.update({
      where: { idPE: parseInt(id, 10) },
      data: { fecha: fechaObj }
    });
    await actualizarAlertasTrasGuardar(CRUCE_AGENDA);

    return res.status(200).json({
      mensaje: evaluacion.mensaje,
      evaluacion,
      evento: eventoActualizado
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  obtenerPlanesEspecificos,
  obtenerRecursosHorario,
  crearPlanEspecifico,
  modificarPlanEspecifico,
  eliminarPlanEspecifico,
  ajustarAsistentes,
  reprogramarFecha
};
