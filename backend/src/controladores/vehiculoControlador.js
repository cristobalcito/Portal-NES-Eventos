var prisma = require('../infraestructura/prisma');
var { normalizarPatente } = require('../servicios/patenteServicio');
var { obtenerFechasBloqueadas } = require('../servicios/agendaOperativaServicio');
var {
  MAX_VEHICULOS_SIN_COSTO,
  COSTO_VEHICULO_ADICIONAL
} = require('../servicios/vehiculoConstantes');

var LICENCIAS_VALIDAS = [
  'Clase B',
  'Clase A2',
  'Clase A3',
  'Clase A4',
  'Clase A5',
  'Clase D'
];

var obtenerDiaLocalChile = (fecha) => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(fecha)); // Devuelve "YYYY-MM-DD" en hora local de Chile
};

var esDisponibilidadValida = (disponibilidad) => {
  var estado = String(disponibilidad || '').trim().toLowerCase();
  return estado !== 'no disponible' && estado !== 'inactivo';
};

// Listar todos los vehículos con sus reservas activas
var obtenerVehiculos = async (req, res) => {
  try {
    var vehiculos = await prisma.vehiculo.findMany({
      orderBy: { creadoEn: 'desc' },
      include: {
        reservas: {
          where: {
            estado: 'RESERVADO',
            planEspecifico: {
              is: { estadoCotizacion: { notIn: ['CANCELADO', 'FINALIZADO'] } }
            }
          },
          include: {
            conductor: {
              select: { rut: true, nombre: true, email: true }
            },
            planEspecifico: {
              select: {
                idPE: true,
                descripcion: true,
                lugar: true,
                fecha: true,
                costoTotal: true,
                estadoCotizacion: true,
                horario: true
              }
            }
          },
          orderBy: { creadoEn: 'desc' }
        }
      }
    });

    var vehiculosConBloqueos = vehiculos.map((vehiculo) => ({
      ...vehiculo,
      reservas: vehiculo.reservas.map((reserva) => ({
        ...reserva,
        planEspecifico: reserva.planEspecifico
          ? {
              ...reserva.planEspecifico,
              fechasBloqueadas: obtenerFechasBloqueadas(reserva.planEspecifico)
            }
          : null
      }))
    }));

    return res.status(200).json({
      exito: true,
      datos: vehiculosConBloqueos
    });
  } catch (error) {
    console.error('Error al obtener vehículos:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al obtener los vehículos.'
    });
  }
};

// Obtener conductores filtrados por licencia del vehículo, disponibilidad y días ocupados
var obtenerOpcionesReserva = async (req, res) => {
  try {
    var patenteQuery = req.query.patente ? normalizarPatente(req.query.patente) : null;
    var fechaQuery = typeof req.query.fecha === 'string' ? req.query.fecha : null;
    const excluirEventoId = req.query.excluirEventoId === undefined
      ? null
      : Number(req.query.excluirEventoId);
    const fechaParseada = fechaQuery ? new Date(`${fechaQuery}T00:00:00.000Z`) : null;
    if (req.query.excluirEventoId !== undefined &&
        (!Number.isInteger(excluirEventoId) || excluirEventoId <= 0)) {
      return res.status(400).json({ exito: false, mensaje: 'El evento a excluir no es válido.' });
    }
    if (fechaQuery && (
      !/^\d{4}-\d{2}-\d{2}$/.test(fechaQuery) ||
      Number.isNaN(fechaParseada.getTime()) ||
      fechaParseada.toISOString().slice(0, 10) !== fechaQuery
    )) {
      return res.status(400).json({ exito: false, mensaje: 'La fecha indicada no es válida.' });
    }

    var licenciaRequerida = null;

    if (patenteQuery) {
      var vehiculo = await prisma.vehiculo.findUnique({
        where: { patente: patenteQuery },
        select: { tipoLicencia: true }
      });
      if (vehiculo) {
        licenciaRequerida = vehiculo.tipoLicencia;
      }
    }

    var usuarios = await prisma.usuario.findMany({
      where: {
        personalEventual: {
          isNot: null
        }
      },
      include: {
        personalEventual: {
          include: {
            asignaciones: {
              include: { planEspecifico: { select: { idPE: true, fecha: true } } }
            }
          }
        },
        reservasVehiculos: {
          where: { estado: 'RESERVADO' },
          include: { planEspecifico: { select: { idPE: true, fecha: true } } }
        }
      },
      orderBy: { nombre: 'asc' }
    });

    var conductores = usuarios
      .filter((u) => {
        var pe = u.personalEventual;
        if (!pe) return false;

        // 1. Validar disponibilidad (acepta disponible, no especificada o ya asignado en otras fechas)
        if (!esDisponibilidadValida(pe.disponibilidad)) return false;

        // 2. Validar que tenga la licencia requerida por el vehículo
        if (licenciaRequerida) {
          var licenciasUsuario = Array.isArray(pe.licencias) ? pe.licencias : [];
          if (!licenciasUsuario.includes(licenciaRequerida)) return false;
        }

        return true;
      })
      .map((u) => {
        var diasAsignaciones = (u.personalEventual.asignaciones || [])
          .filter((a) => a.planEspecifico.idPE !== excluirEventoId)
          .map((a) => obtenerDiaLocalChile(a.planEspecifico.fecha)
        );
        var diasReservas = (u.reservasVehiculos || [])
          .filter((r) => r.planEspecifico.idPE !== excluirEventoId)
          .map((r) => obtenerDiaLocalChile(r.planEspecifico.fecha)
        );

        return {
          rut: u.rut,
          nombre: u.nombre,
          rol: 'Personal Eventual',
          disponibilidad: u.personalEventual.disponibilidad || 'No especificada',
          licencias: u.personalEventual.licencias || [],
          diasOcupados: [...new Set([...diasAsignaciones, ...diasReservas])]
        };
      });

    var eventosRaw = await prisma.planEspecifico.findMany({
      orderBy: { fecha: 'asc' },
      include: {
        reservasVehiculos: {
          where: { estado: 'RESERVADO' },
          select: { id: true }
        }
      }
    });

    var eventos = eventosRaw.map((ev) => ({
      idPE: ev.idPE,
      descripcion: ev.descripcion,
      lugar: ev.lugar,
      fecha: ev.fecha,
      costoTotal: ev.costoTotal,
      vehiculosReservados: ev.reservasVehiculos.length
    }));

    var vehiculosRaw = await prisma.vehiculo.findMany({
      orderBy: { patente: 'asc' },
      include: {
        reservas: {
          where: {
            estado: 'RESERVADO',
            ...(excluirEventoId && { planEspecificoId: { not: excluirEventoId } }),
            planEspecifico: {
              is: { estadoCotizacion: { notIn: ['CANCELADO', 'FINALIZADO'] } }
            }
          },
          select: {
            planEspecifico: { select: { idPE: true, fecha: true } }
          }
        }
      }
    });
    var vehiculos = vehiculosRaw.map((vehiculo) => {
      var diasOcupados = [...new Set(vehiculo.reservas
        .filter((reserva) => reserva.planEspecifico.idPE !== excluirEventoId)
        .map((reserva) => obtenerDiaLocalChile(reserva.planEspecifico.fecha)
      ))];
      return {
        patente: vehiculo.patente,
        tipoAuto: vehiculo.tipoAuto,
        tipoLicencia: vehiculo.tipoLicencia,
        enMantencion: vehiculo.enMantencion,
        diasOcupados,
        disponibleParaFecha: !vehiculo.enMantencion &&
          (!fechaQuery || !diasOcupados.includes(fechaQuery))
      };
    });

    return res.status(200).json({
      exito: true,
      datos: {
        conductores,
        eventos,
        vehiculos,
        licenciaRequerida,
        maxVehiculosSinCosto: MAX_VEHICULOS_SIN_COSTO,
        costoVehiculoAdicional: COSTO_VEHICULO_ADICIONAL
      }
    });
  } catch (error) {
    console.error('Error al obtener opciones de reserva:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al cargar conductores y eventos.'
    });
  }
};

// Reservar vehículo: permite múltiples reservas en fechas distintas, pero bloquea el mismo día para vehículo y chofer
var reservarVehiculo = async (req, res) => {
  try {
    var patenteValida = normalizarPatente(req.params.patente);
    var { conductorRut, planEspecificoId } = req.body;

    if (!patenteValida) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Patente de vehículo no válida.'
      });
    }

    if (!conductorRut || !planEspecificoId) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Debe seleccionar el conductor y el evento.'
      });
    }

    var idEventoNum = Number(planEspecificoId);

    var vehiculo = await prisma.vehiculo.findUnique({
      where: { patente: patenteValida },
      include: {
        reservas: {
          where: { estado: 'RESERVADO' },
          include: { planEspecifico: true }
        }
      }
    });

    if (!vehiculo) {
      return res.status(404).json({
        exito: false,
        mensaje: 'Vehículo no encontrado.'
      });
    }

    if (vehiculo.enMantencion) {
      return res.status(400).json({
        exito: false,
        mensaje: `El vehículo ${patenteValida} se encuentra en mantención y no puede ser reservado.`
      });
    }

    var conductor = await prisma.usuario.findUnique({
      where: { rut: String(conductorRut).trim() },
      include: {
        personalOperaciones: true,
        personalEventual: true
      }
    });

    if (!conductor || !conductor.personalEventual) {
      return res.status(400).json({
        exito: false,
        mensaje: 'El conductor seleccionado debe pertenecer al Personal Eventual.'
      });
    }

    if (!esDisponibilidadValida(conductor.personalEventual.disponibilidad)) {
      return res.status(400).json({
        exito: false,
        mensaje: `El conductor ${conductor.nombre} no está disponible (estado actual: ${conductor.personalEventual.disponibilidad}).`
      });
    }

    var licenciasConductor = Array.isArray(conductor.personalEventual.licencias)
      ? conductor.personalEventual.licencias
      : [];

    if (!licenciasConductor.includes(vehiculo.tipoLicencia)) {
      return res.status(400).json({
        exito: false,
        mensaje: `${conductor.nombre} no posee la licencia ${vehiculo.tipoLicencia} requerida para este vehículo.`
      });
    }

    var evento = await prisma.planEspecifico.findUnique({
      where: { idPE: idEventoNum }
    });

    if (!evento) {
      return res.status(404).json({
        exito: false,
        mensaje: 'El evento seleccionado no existe en la base de datos.'
      });
    }

    var diaEventoNuevo = obtenerDiaLocalChile(evento.fecha);

    // 1. Verificar si el vehículo ya está reservado para el mismo evento
    var yaReservadoMismoEvento = vehiculo.reservas.some(
      (r) => r.planEspecificoId === idEventoNum
    );
    if (yaReservadoMismoEvento) {
      return res.status(400).json({
        exito: false,
        mensaje: `El vehículo ${patenteValida} ya se encuentra reservado para el evento #${idEventoNum} ("${evento.descripcion}").`
      });
    }

    // 2. Verificar que el vehículo NO tenga otra reserva el mismo día calendario
    var conflictoMismoDia = vehiculo.reservas.find(
      (r) => obtenerDiaLocalChile(r.planEspecifico.fecha) === diaEventoNuevo
    );

    if (conflictoMismoDia) {
      return res.status(400).json({
        exito: false,
        mensaje: `No se puede reservar: el vehículo ${patenteValida} ya tiene una reserva para el día ${diaEventoNuevo} (Evento #${conflictoMismoDia.planEspecifico.idPE}: "${conflictoMismoDia.planEspecifico.descripcion}").`
      });
    }

    // 3. Verificar que el chofer tampoco tenga otro evento ni otro vehículo asignado ese mismo día
    var [asignacionesConductor, otrasReservasConductor] = await Promise.all([
      prisma.asignacionPersonal.findMany({
        where: { personalRut: conductor.rut },
        include: { planEspecifico: true }
      }),
      prisma.reservaVehiculo.findMany({
        where: { conductorRut: conductor.rut, estado: 'RESERVADO' },
        include: { planEspecifico: true }
      })
    ]);

    var conductorOcupadoEseDia =
      asignacionesConductor.some((a) => obtenerDiaLocalChile(a.planEspecifico.fecha) === diaEventoNuevo) ||
      otrasReservasConductor.some((r) => obtenerDiaLocalChile(r.planEspecifico.fecha) === diaEventoNuevo);

    if (conductorOcupadoEseDia) {
      return res.status(400).json({
        exito: false,
        mensaje: `El conductor ${conductor.nombre} ya tiene otro evento o vehículo asignado el día ${diaEventoNuevo}.`
      });
    }

    var resultado = await prisma.$transaction(async (tx) => {
      // Re-verificar dentro de la transacción contra peticiones simultáneas
      var reservasActivasTx = await tx.reservaVehiculo.findMany({
        where: { vehiculoPatente: patenteValida, estado: 'RESERVADO' },
        include: { planEspecifico: true }
      });

      var choqueTx = reservasActivasTx.find(
        (r) => obtenerDiaLocalChile(r.planEspecifico.fecha) === diaEventoNuevo
      );

      if (choqueTx) {
        var err = new Error(
          `No se puede reservar: el vehículo ${patenteValida} ya está ocupado el ${diaEventoNuevo}.`
        );
        err.statusCode = 400;
        throw err;
      }

      var cantidadPreviaEnEvento = await tx.reservaVehiculo.count({
        where: {
          planEspecificoId: idEventoNum,
          estado: 'RESERVADO'
        }
      });

      await tx.asignacionPersonal.upsert({
        where: {
          personalRut_planEspecificoId: {
            personalRut: conductor.rut,
            planEspecificoId: idEventoNum
          }
        },
        update: { rolAsignado: 'chofer' },
        create: {
          personalRut: conductor.rut,
          planEspecificoId: idEventoNum,
          rolAsignado: 'chofer',
          fechaAsignacion: new Date(`${diaEventoNuevo}T00:00:00.000Z`)
        }
      });

      var totalAsignacionesConductor = await tx.asignacionPersonal.findMany({
        where: { personalRut: conductor.rut },
        orderBy: { fechaAsignacion: 'asc' }
      });

      var textoDisp =
        totalAsignacionesConductor.length === 1
          ? `asignado a evento #${idEventoNum}`
          : `asignado a ${totalAsignacionesConductor.length} eventos (${totalAsignacionesConductor
              .map((a) => `#${a.planEspecificoId}`)
              .join(', ')})`;

      await tx.personalEventual.update({
        where: { rut: conductor.rut },
        data: {
          disponibilidad: textoDisp,
          rol: 'chofer'
        }
      });

      if (conductor.personalOperaciones) {
        await tx.vehiculo.update({
          where: { patente: patenteValida },
          data: {
            personalOperaciones: {
              connect: { rut: conductor.rut }
            }
          }
        });
      }

      var recargoAplicado = 0;
      if (cantidadPreviaEnEvento >= MAX_VEHICULOS_SIN_COSTO) {
        var esGerenteGeneral = await tx.gerenteGeneral.findUnique({
          where: { rut: req.usuario.rut },
          select: { rut: true }
        });
        if (!esGerenteGeneral) {
          var errorPermiso = new Error('Solo el Gerente General puede autorizar el costo de vehículos adicionales.');
          errorPermiso.statusCode = 403;
          throw errorPermiso;
        }

        recargoAplicado = COSTO_VEHICULO_ADICIONAL;

        await tx.planEspecifico.update({
          where: { idPE: idEventoNum },
          data: {
            costoTotal: {
              increment: recargoAplicado
            }
          }
        });
      }

      var nuevaReserva = await tx.reservaVehiculo.create({
        data: {
          vehiculoPatente: patenteValida,
          conductorRut: conductor.rut,
          planEspecificoId: idEventoNum,
          fechaReserva: new Date(`${diaEventoNuevo}T00:00:00.000Z`),
          estado: 'RESERVADO'
        },
        include: {
          conductor: { select: { rut: true, nombre: true } },
          planEspecifico: { select: { idPE: true, descripcion: true, fecha: true, costoTotal: true } }
        }
      });

      return {
        reserva: nuevaReserva,
        totalVehiculosEvento: cantidadPreviaEnEvento + 1,
        recargoAplicado
      };
    });

    var mensajeExito =
      resultado.recargoAplicado > 0
        ? `Vehículo ${patenteValida} reservado para el ${diaEventoNuevo} (Evento #${idEventoNum}). Se sumó $${resultado.recargoAplicado.toLocaleString('es-CL')} al costo total del evento.`
        : `Vehículo ${patenteValida} reservado para el ${diaEventoNuevo} (Evento #${idEventoNum}).`;

    return res.status(201).json({
      exito: true,
      mensaje: mensajeExito,
      datos: resultado.reserva
    });
  } catch (error) {
    if (error.statusCode === 400 || error.statusCode === 403) {
      return res.status(error.statusCode).json({ exito: false, mensaje: error.message });
    }
    if (error.code === 'P2002') {
      return res.status(400).json({
        exito: false,
        mensaje: 'Este vehículo o conductor ya tiene una reserva registrada para ese mismo día.'
      });
    }
    console.error('Error al reservar vehículo:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al procesar la reserva del vehículo.'
    });
  }
};

// Liberar / cancelar reserva (actualiza asignaciones/disponibilidad del PersonalEventual y ajusta costoTotal si excedía 4)
var cancelarReservaVehiculo = async (req, res) => {
  try {
    var idReserva = Number(req.params.id);
    if (!idReserva) {
      return res.status(400).json({ exito: false, mensaje: 'ID de reserva inválido.' });
    }

    var reserva = await prisma.reservaVehiculo.findUnique({
      where: { id: idReserva },
      include: {
        conductor: {
          include: { personalEventual: true }
        },
        planEspecifico: true
      }
    });

    if (!reserva) {
      return res.status(404).json({ exito: false, mensaje: 'La reserva no existe.' });
    }

    await prisma.$transaction(async (tx) => {
      var totalAntesEnEvento = await tx.reservaVehiculo.count({
        where: {
          planEspecificoId: reserva.planEspecificoId,
          estado: 'RESERVADO'
        }
      });

      if (totalAntesEnEvento > MAX_VEHICULOS_SIN_COSTO) {
        var esGerenteGeneral = await tx.gerenteGeneral.findUnique({
          where: { rut: req.usuario.rut },
          select: { rut: true }
        });
        if (!esGerenteGeneral) {
          var errorPermiso = new Error('Solo el Gerente General puede autorizar cambios en el costo del evento.');
          errorPermiso.statusCode = 403;
          throw errorPermiso;
        }
      }

      await tx.reservaVehiculo.delete({
        where: { id: idReserva }
      });

      if (totalAntesEnEvento > MAX_VEHICULOS_SIN_COSTO && reserva.planEspecifico) {
        var nuevoCosto = Math.max(0, reserva.planEspecifico.costoTotal - COSTO_VEHICULO_ADICIONAL);
        await tx.planEspecifico.update({
          where: { idPE: reserva.planEspecificoId },
          data: { costoTotal: nuevoCosto }
        });
      }

      if (reserva.conductor?.personalEventual) {
        await tx.asignacionPersonal.deleteMany({
          where: {
            personalRut: reserva.conductorRut,
            planEspecificoId: reserva.planEspecificoId
          }
        });

        var asignacionesRestantes = await tx.asignacionPersonal.findMany({
          where: { personalRut: reserva.conductorRut },
          orderBy: { fechaAsignacion: 'asc' }
        });

        var nuevaDisponibilidad =
          asignacionesRestantes.length === 0
            ? 'Disponible'
            : asignacionesRestantes.length === 1
            ? `Asignado a Evento #${asignacionesRestantes[0].planEspecificoId} (${asignacionesRestantes[0].rolAsignado})`
            : `Asignado a ${asignacionesRestantes.length} eventos (${asignacionesRestantes
                .map((a) => `#${a.planEspecificoId}`)
                .join(', ')})`;

        await tx.personalEventual.update({
          where: { rut: reserva.conductorRut },
          data: {
            disponibilidad: nuevaDisponibilidad
          }
        });
      }
    });

    return res.status(200).json({
      exito: true,
      mensaje: 'Reserva liberada y estado actualizado correctamente.'
    });
  } catch (error) {
    if (error.statusCode === 403) {
      return res.status(403).json({ exito: false, mensaje: error.message });
    }
    console.error('Error al cancelar reserva:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al liberar la reserva.'
    });
  }
};

// Crear vehículo (Solo Gerente General)
var crearVehiculo = async (req, res) => {
  try {
    var { patente, tipoAuto, tipoLicencia } = req.body;

    var patenteValida = normalizarPatente(patente);
    if (!patenteValida) {
      return res.status(400).json({
        exito: false,
        mensaje: 'La patente ingresada no cumple con el formato chileno válido (ej: BCDF12 o AB1234).'
      });
    }

    if (!tipoAuto || !tipoAuto.trim()) {
      return res.status(400).json({
        exito: false,
        mensaje: 'El nombre del tipo de auto es obligatorio.'
      });
    }

    if (!tipoLicencia || !LICENCIAS_VALIDAS.includes(tipoLicencia)) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Debe seleccionar un tipo de licencia chilena válido.'
      });
    }

    var existente = await prisma.vehiculo.findUnique({
      where: { patente: patenteValida }
    });

    if (existente) {
      return res.status(400).json({
        exito: false,
        mensaje: `Ya existe un vehículo registrado con la patente ${patenteValida}.`
      });
    }

    var rutaPermisoCirculacion = req.files?.permisoCirculacion?.[0]
      ? `/uploads/vehiculos/${req.files.permisoCirculacion[0].filename}`
      : null;

    var rutaRevision = req.files?.revisionTecnica?.[0]
      ? `/uploads/vehiculos/${req.files.revisionTecnica[0].filename}`
      : null;

    var rutaAntecedentes = req.files?.antecedentes?.[0]
      ? `/uploads/vehiculos/${req.files.antecedentes[0].filename}`
      : null;

    var nuevoVehiculo = await prisma.vehiculo.create({
      data: {
        patente: patenteValida,
        tipoAuto: tipoAuto.trim(),
        permisoCirculacion: rutaPermisoCirculacion,
        revisionTecnica: rutaRevision,
        antecedentes: rutaAntecedentes,
        tipoLicencia: tipoLicencia
      }
    });

    return res.status(201).json({
      exito: true,
      mensaje: 'Vehículo registrado correctamente.',
      datos: nuevoVehiculo
    });
  } catch (error) {
    console.error('Error al crear vehículo:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al registrar el vehículo.'
    });
  }
};

// Modificar vehículo (Solo Gerente General)
var modificarVehiculo = async (req, res) => {
  try {
    var patenteActual = normalizarPatente(req.params.patente);
    var { nuevaPatente, tipoAuto, tipoLicencia } = req.body;

    if (!patenteActual) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Patente de origen inválida.'
      });
    }

    var vehiculoActual = await prisma.vehiculo.findUnique({
      where: { patente: patenteActual }
    });

    if (!vehiculoActual) {
      return res.status(404).json({
        exito: false,
        mensaje: 'Vehículo no encontrado.'
      });
    }

    var patenteFinal = patenteActual;
    if (nuevaPatente && nuevaPatente.trim() !== '') {
      patenteFinal = normalizarPatente(nuevaPatente);
      if (!patenteFinal) {
        return res.status(400).json({
          exito: false,
          mensaje: 'La nueva patente no cumple con las normas chilenas (ej: BCDF12 o AB1234).'
        });
      }

      if (patenteFinal !== patenteActual) {
        var colision = await prisma.vehiculo.findUnique({
          where: { patente: patenteFinal }
        });
        if (colision) {
          return res.status(400).json({
            exito: false,
            mensaje: `La patente ${patenteFinal} ya pertenece a otro vehículo.`
          });
        }
      }
    }

    if (tipoLicencia && !LICENCIAS_VALIDAS.includes(tipoLicencia)) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Tipo de licencia no válido.'
      });
    }

    var rutaPermisoCirculacion = req.files?.permisoCirculacion?.[0]
      ? `/uploads/vehiculos/${req.files.permisoCirculacion[0].filename}`
      : vehiculoActual.permisoCirculacion;

    var rutaRevision = req.files?.revisionTecnica?.[0]
      ? `/uploads/vehiculos/${req.files.revisionTecnica[0].filename}`
      : vehiculoActual.revisionTecnica;

    var rutaAntecedentes = req.files?.antecedentes?.[0]
      ? `/uploads/vehiculos/${req.files.antecedentes[0].filename}`
      : vehiculoActual.antecedentes;

    var vehiculoActualizado = await prisma.vehiculo.update({
      where: { patente: patenteActual },
      data: {
        patente: patenteFinal,
        tipoAuto: tipoAuto ? tipoAuto.trim() : vehiculoActual.tipoAuto,
        permisoCirculacion: rutaPermisoCirculacion,
        revisionTecnica: rutaRevision,
        antecedentes: rutaAntecedentes,
        tipoLicencia: tipoLicencia || vehiculoActual.tipoLicencia
      }
    });

    return res.status(200).json({
      exito: true,
      mensaje: 'Vehículo actualizado correctamente.',
      datos: vehiculoActualizado
    });
  } catch (error) {
    console.error('Error al modificar vehículo:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al actualizar el vehículo.'
    });
  }
};

// Eliminar vehículo (Solo Gerente General)
var eliminarVehiculo = async (req, res) => {
  try {
    var patenteValida = normalizarPatente(req.params.patente);

    if (!patenteValida) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Formato de patente inválido.'
      });
    }

    var existente = await prisma.vehiculo.findUnique({
      where: { patente: patenteValida }
    });

    if (!existente) {
      return res.status(404).json({
        exito: false,
        mensaje: 'El vehículo no existe en la base de datos.'
      });
    }

    await prisma.vehiculo.delete({
      where: { patente: patenteValida }
    });

    return res.status(200).json({
      exito: true,
      mensaje: 'Vehículo eliminado correctamente.'
    });
  } catch (error) {
    console.error('Error al eliminar vehículo:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al eliminar el vehículo.'
    });
  }
};

// Activar o finalizar el estado de mantención de un vehículo
var cambiarEstadoMantencion = async (req, res) => {
  try {
    var patenteValida = normalizarPatente(req.params.patente);
    if (!patenteValida) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Formato de patente inválido.'
      });
    }

    var vehiculo = await prisma.vehiculo.findUnique({
      where: { patente: patenteValida },
      include: {
        reservas: {
          where: { estado: 'RESERVADO' },
          select: { id: true }
        }
      }
    });

    if (!vehiculo) {
      return res.status(404).json({
        exito: false,
        mensaje: 'Vehículo no encontrado.'
      });
    }

    var nuevoEstado =
      typeof req.body.enMantencion === 'boolean'
        ? req.body.enMantencion
        : !vehiculo.enMantencion;

    if (nuevoEstado && vehiculo.reservas.length > 0) {
      return res.status(400).json({
        exito: false,
        mensaje: `El vehículo ${patenteValida} tiene reservas activas. Libere sus reservas antes de enviarlo a mantención.`
      });
    }

    var actualizado = await prisma.vehiculo.update({
      where: { patente: patenteValida },
      data: { enMantencion: nuevoEstado }
    });

    return res.status(200).json({
      exito: true,
      mensaje: nuevoEstado
        ? `Vehículo ${patenteValida} marcado en mantención. No podrá ser reservado hasta finalizar.`
        : `Vehículo ${patenteValida} habilitado y disponible para reservas.`,
      datos: actualizado
    });
  } catch (error) {
    console.error('Error al cambiar estado de mantención:', error);
    return res.status(500).json({
      exito: false,
      mensaje: 'Error interno al actualizar el estado de mantención.'
    });
  }
};

module.exports = {
  obtenerVehiculos,
  obtenerOpcionesReserva,
  reservarVehiculo,
  cancelarReservaVehiculo,
  cambiarEstadoMantencion,
  crearVehiculo,
  modificarVehiculo,
  eliminarVehiculo
};