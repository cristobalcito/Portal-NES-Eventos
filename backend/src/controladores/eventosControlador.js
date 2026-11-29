const prisma = require('../infraestructura/prisma');
const reglasEventos = require('../servicios/reglasEventosServicio');
const { CRUCE_AGENDA, actualizarAlertasTrasGuardar } = require('../servicios/alertasOperativasServicio');
const { normalizarRut } = require('../servicios/rutServicio');
const { obtenerAsignacionesParaFecha } = require('../servicios/disponibilidadInventarioEvento');
const { calcularBloqueOperativo, detectarCrucesDelDia } = require('../servicios/agendaOperativaServicio');
const { normalizarPatente } = require('../servicios/patenteServicio');
const { MAX_VEHICULOS_SIN_COSTO, COSTO_VEHICULO_ADICIONAL } = require('../servicios/vehiculoConstantes');

const MS_POR_DIA = 1000 * 60 * 60 * 24;
const ESTADOS_COTIZACION = [
  'COTIZADO',
  'CONFIRMADO',
  'EN_PREPARACION',
  'EN_EJECUCION',
  'FINALIZADO'
];
const incluirDatosDeGestion = {
  horario: true,
  asignacionesInventario: {
    select: { inventarioId: true, cantidad: true }
  },
  pagos: {
    select: {
      id: true,
      monto: true,
      estado: true,
      fechaPago: true,
      metodoPago: true,
      codigoAutorizacion: true,
      simulado: true,
      reembolsadoEn: true,
      reembolsadoPor: true
    },
    orderBy: { fechaPago: 'desc' }
  },
  reservasVehiculos: {
    where: { estado: 'RESERVADO' },
    select: { vehiculoPatente: true, conductorRut: true }
  }
};

const formatearEvento = (evento, incluirClienteRut = false) => {
  const { clienteRut, ...datosEvento } = evento;
  return {
    ...datosEvento,
    ...(incluirClienteRut && { clienteRut }),
    id: evento.idPE,
    asistentesConfirmados: evento.personasConfirmadas ?? 0
  };
};

const esTextoValido = (valor) => typeof valor === 'string' && valor.trim().length > 0;
const esFechaValida = (valor) => valor && !Number.isNaN(new Date(valor).getTime());

const mismoDia = (fechaA, fechaB) =>
  new Date(fechaA).toISOString().slice(0, 10) === new Date(fechaB).toISOString().slice(0, 10);

const calcularDiasRestantes = (fecha) => Math.ceil((new Date(fecha) - new Date()) / MS_POR_DIA);

const validarDatosEvento = (body) => {
  const {
    descripcion,
    lugar,
    fecha,
    numPersonas,
    personal,
    costoTotal,
    horario,
    asistentesConfirmados,
    personasConfirmadas,
    estadoCotizacion,
    clienteRut,
    equipamientos,
    planBaseId,
    motivoDescuento,
    reservasVehiculos
  } = body;
  const errores = [];

  if (!esTextoValido(descripcion)) errores.push('La descripción es obligatoria.');
  if (!esTextoValido(lugar)) errores.push('El lugar es obligatorio.');
  if (!esFechaValida(fecha)) errores.push('La fecha no es válida.');

  const personas = Number(numPersonas);
  if (!Number.isInteger(personas) || personas <= 0) {
    errores.push('El número de personas debe ser un entero mayor a 0.');
  }

  const valorConfirmados = personasConfirmadas !== undefined ? personasConfirmadas : asistentesConfirmados;
  const confirmados = valorConfirmados !== undefined ? Number(valorConfirmados) : 0;
  if (valorConfirmados !== undefined && (!Number.isInteger(confirmados) || confirmados < 0)) {
    errores.push('El número de asistentes confirmados debe ser un entero mayor o igual a 0.');
  }
  if (confirmados > personas) {
    errores.push('El número de asistentes confirmados no puede superar el total de invitados.');
  }

  const costo = Number(costoTotal);
  if (costoTotal === '' || costoTotal === null || Number.isNaN(costo) || costo < 0) {
    errores.push('El costo total debe ser un número mayor o igual a 0.');
  }

  let rutClienteNormalizado = null;
  if (clienteRut !== undefined && clienteRut !== null && clienteRut !== '') {
    rutClienteNormalizado = normalizarRut(clienteRut);
    if (!rutClienteNormalizado) errores.push('El RUT del cliente no es válido.');
  }

  if (estadoCotizacion !== undefined && !ESTADOS_COTIZACION.includes(estadoCotizacion)) {
    errores.push('El estado de cotización no es válido.');
  }
  if (planBaseId !== undefined && planBaseId !== null && planBaseId !== '' &&
      (!Number.isInteger(Number(planBaseId)) || Number(planBaseId) <= 0)) {
    errores.push('El plan base seleccionado no es válido.');
  }
  if (motivoDescuento !== undefined && typeof motivoDescuento !== 'string') {
    errores.push('El motivo del descuento no es válido.');
  }
  let reservasVehiculosValidadas;
  if (reservasVehiculos !== undefined) {
    if (!Array.isArray(reservasVehiculos)) {
      errores.push('La asignación de vehículos no es válida.');
    } else {
      const patentesUsadas = new Set();
      const conductoresUsados = new Set();
      reservasVehiculosValidadas = reservasVehiculos.map((reserva) => {
        const reservaSegura = reserva && typeof reserva === 'object' ? reserva : {};
        const patente = normalizarPatente(reservaSegura.vehiculoPatente);
        const conductorRut = normalizarRut(reservaSegura.conductorRut);
        if (!patente || !conductorRut ||
            patentesUsadas.has(patente) || conductoresUsados.has(conductorRut)) {
          errores.push('Cada vehículo debe tener una patente válida y un conductor único.');
        }
        if (patente) patentesUsadas.add(patente);
        if (conductorRut) conductoresUsados.add(conductorRut);
        return { vehiculoPatente: patente, conductorRut };
      });
    }
  }
  if (clienteRut !== undefined && clienteRut !== null && typeof clienteRut !== 'string') {
    errores.push('El RUT del cliente no es válido.');
  }

  let equipamientosValidados;
  if (equipamientos !== undefined) {
    if (!Array.isArray(equipamientos)) {
      errores.push('La asignación de equipamiento no es válida.');
    } else {
      const idsUsados = new Set();
      equipamientosValidados = equipamientos.map((equipo) => {
        const productoId = Number(equipo.productoId);
        const cantidad = Number(equipo.cantidad);
        if (!Number.isInteger(productoId) || productoId <= 0 ||
            !Number.isInteger(cantidad) || cantidad <= 0 ||
            idsUsados.has(productoId)) {
          errores.push('Cada equipamiento debe tener un producto único y una cantidad entera mayor a 0.');
        }
        idsUsados.add(productoId);
        return { inventarioId: productoId, cantidad };
      });
    }
  }

  let datosHorario = null;
  if (horario && (horario.horaSalida || horario.horaLlegada || horario.horaVuelta)) {
    const { horaSalida, horaLlegada, horaVuelta } = horario;
    if (!esFechaValida(horaSalida) || !esFechaValida(horaLlegada) || !esFechaValida(horaVuelta)) {
      errores.push('Si ingresas horario, debes completar hora de salida, llegada y vuelta.');
    } else {
      datosHorario = {
        horaSalida: new Date(horaSalida),
        horaLlegada: new Date(horaLlegada),
        horaVuelta: new Date(horaVuelta)
      };
    }
  }

  if (errores.length > 0) return { errores };

  return {
    errores,
    datos: {
      descripcion: descripcion.trim(),
      lugar: lugar.trim(),
      fecha: new Date(fecha),
      numPersonas: personas,
      personasConfirmadas: confirmados,
      personal: esTextoValido(personal) ? personal.trim() : 'No asignado',
      costoTotal: costo,
      ...(planBaseId !== undefined && {
        planBaseId: planBaseId === null || planBaseId === '' ? null : Number(planBaseId)
      }),
      ...(motivoDescuento !== undefined && { motivoDescuento: motivoDescuento.trim() }),
      ...(estadoCotizacion !== undefined && { estadoCotizacion }),
      ...(clienteRut !== undefined && { clienteRut: rutClienteNormalizado })
    },
    equipamientos: equipamientosValidados,
    reservasVehiculos: reservasVehiculosValidadas,
    datosHorario
  };
};

const obtenerId = (req) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const validarClienteEvento = async (clienteRut) => {
  if (!clienteRut) return true;
  return Boolean(await prisma.cliente.findUnique({ where: { rut: clienteRut } }));
};

const validarDisponibilidadEquipamientos = async (tx, equipamientos, fecha, excluirEventoId) => {
  if (!equipamientos || equipamientos.length === 0) return null;

  const asignaciones = await obtenerAsignacionesParaFecha(tx, fecha, excluirEventoId);
  for (const equipo of equipamientos) {
    const inventario = await tx.inventario.findUnique({
      where: { id: equipo.inventarioId }
    });
    if (!inventario) return `El producto de inventario #${equipo.inventarioId} no existe.`;

    const reservado = asignaciones
      .filter((asignacion) => asignacion.inventarioId === equipo.inventarioId)
      .reduce((total, asignacion) => total + asignacion.cantidad, 0);
    const disponible = Math.max(0, Number(inventario.disponible) - reservado);
    if (equipo.cantidad > disponible) {
      return `Stock insuficiente para ${inventario.producto} el día ${new Date(fecha).toLocaleDateString('es-CL')}: se solicitan ${equipo.cantidad} y quedan ${disponible} disponibles.`;
    }
  }
  return null;
};

const obtenerCruceAgenda = async (tx, evento, excluirEventoId) => {
  if (evento.estadoCotizacion === 'CANCELADO') return null;

  const existentes = await tx.planEspecifico.findMany({
    where: {
      estadoCotizacion: { not: 'CANCELADO' },
      ...(excluirEventoId ? { idPE: { not: excluirEventoId } } : {})
    },
    select: { idPE: true, fecha: true, descripcion: true, horario: true, personal: true }
  });
  const candidato = { ...evento, bloque: calcularBloqueOperativo(evento) };
  const eventosConBloque = [
    candidato,
    ...existentes.map((item) => ({ ...item, bloque: calcularBloqueOperativo(item) }))
  ];
  const cruce = detectarCrucesDelDia(eventosConBloque)
    .find(({ a, b }) => a === candidato || b === candidato);

  if (!cruce) return null;
  const otroEvento = cruce.a === candidato ? cruce.b : cruce.a;
  return `El bloque operativo se cruza con «${otroEvento.descripcion}» (#${otroEvento.idPE}, ${otroEvento.bloque.textoBloqueo}).`;
};

const obtenerDiaLocalChile = (fecha) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santiago',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date(fecha));

const validarReservasVehiculo = async (tx, reservas, fecha, excluirEventoId = null) => {
  if (!reservas?.length) return null;
  const diaEvento = obtenerDiaLocalChile(fecha);
  const filtroExcluirEvento = excluirEventoId
    ? { planEspecificoId: { not: excluirEventoId } }
    : {};

  for (const reserva of reservas) {
    const vehiculo = await tx.vehiculo.findUnique({
      where: { patente: reserva.vehiculoPatente },
      include: {
        reservas: {
          where: {
            estado: 'RESERVADO',
            ...filtroExcluirEvento,
            planEspecifico: {
              is: { estadoCotizacion: { notIn: ['CANCELADO', 'FINALIZADO'] } }
            }
          },
          include: { planEspecifico: { select: { fecha: true } } }
        }
      }
    });
    if (!vehiculo) return `El vehículo ${reserva.vehiculoPatente} no existe.`;
    if (vehiculo.enMantencion) return `El vehículo ${reserva.vehiculoPatente} se encuentra en mantención.`;
    if (vehiculo.reservas.some((actual) =>
      obtenerDiaLocalChile(actual.planEspecifico.fecha) === diaEvento
    )) {
      return `El vehículo ${reserva.vehiculoPatente} ya está reservado para la fecha del evento.`;
    }

    const conductor = await tx.usuario.findUnique({
      where: { rut: reserva.conductorRut },
      include: {
        personalEventual: {
          include: {
            asignaciones: {
              where: filtroExcluirEvento,
              include: { planEspecifico: { select: { fecha: true } } }
            }
          }
        },
        reservasVehiculos: {
          where: {
            estado: 'RESERVADO',
            ...filtroExcluirEvento,
            planEspecifico: {
              is: { estadoCotizacion: { notIn: ['CANCELADO', 'FINALIZADO'] } }
            }
          },
          include: { planEspecifico: { select: { fecha: true } } }
        }
      }
    });
    if (!conductor?.personalEventual) {
      return `El conductor ${reserva.conductorRut} no pertenece al personal eventual.`;
    }

    const personal = conductor.personalEventual;
    const disponibilidad = String(personal.disponibilidad || '').trim().toLowerCase();
    if (disponibilidad === 'no disponible' || disponibilidad === 'inactivo') {
      return `El conductor ${conductor.nombre} no está disponible.`;
    }
    if (!(Array.isArray(personal.licencias) ? personal.licencias : []).includes(vehiculo.tipoLicencia)) {
      return `${conductor.nombre} no posee la licencia ${vehiculo.tipoLicencia} requerida para el vehículo ${vehiculo.patente}.`;
    }

    const estaOcupadoEseDia = (asignacion) =>
      obtenerDiaLocalChile(asignacion.planEspecifico.fecha) === diaEvento;
    if ((personal.asignaciones || []).some(estaOcupadoEseDia) ||
        (conductor.reservasVehiculos || []).some(estaOcupadoEseDia)) {
      return `El conductor ${conductor.nombre} ya está asignado a otro evento en esa fecha.`;
    }
  }
  return null;
};

const conBloqueoAgenda = (operacion) => prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(26112106)`;
  return operacion(tx);
}, { isolationLevel: 'ReadCommitted' });

const obtenerEventos = async (req, res) => {
  try {
    const eventos = await prisma.planEspecifico.findMany({
      include: { horario: true },
      orderBy: { fecha: 'asc' }
    });

    res.status(200).json(eventos.map((evento) => formatearEvento(evento)));
  } catch (error) {
    console.error("Error al obtener los eventos:", error);
    res.status(500).json({ mensaje: "Error al conectarse a la base de datos" });
  }
};

const obtenerEventosGestion = async (req, res) => {
  try {
    const eventos = await prisma.planEspecifico.findMany({
      include: incluirDatosDeGestion,
      orderBy: { fecha: 'asc' }
    });

    res.status(200).json(eventos.map((evento) => formatearEvento(evento, true)));
  } catch (error) {
    console.error('Error al obtener los eventos para gestión:', error);
    res.status(500).json({ mensaje: 'Error al conectarse a la base de datos' });
  }
};

const obtenerEventosCliente = async (req, res) => {
  try {
    const eventos = await prisma.planEspecifico.findMany({
      where: { clienteRut: req.usuario.rut },
      select: {
        idPE: true,
        descripcion: true,
        lugar: true,
        fecha: true,
        costoTotal: true,
        estadoCotizacion: true,
        horario: true,
        aprobacionFinalEn: true,
        actaAceptadaEn: true,
        actaNombre: true,
        pagos: {
          select: {
            id: true,
            monto: true,
            estado: true,
            codigoAutorizacion: true,
            metodoPago: true,
            banco: true,
            ultimos4Digitos: true,
            cuotas: true,
            simulado: true,
            fechaPago: true
          },
          orderBy: { fechaPago: 'asc' }
        },
        encuesta: { select: { idES: true, nota: true, descripcion: true } }
      },
      orderBy: { fecha: 'asc' }
    });

    return res.status(200).json(eventos.map((evento) => {
      const pagado = evento.pagos
        .filter((pago) => pago.estado === 'PAGADO')
        .reduce((total, pago) => total + Number(pago.monto), 0);
      return {
        ...evento,
        montoPagado: pagado,
        saldoPendiente: Math.max(0, Math.round(Number(evento.costoTotal) - pagado))
      };
    }));
  } catch (error) {
    console.error('Error al obtener los eventos del cliente:', error);
    return res.status(500).json({ mensaje: 'No se pudieron obtener tus eventos.' });
  }
};

const confirmarActaConformidad = async (req, res) => {
  const id = obtenerId(req);
  if (!id) return res.status(400).json({ mensaje: 'El ID del evento no es válido.' });

  try {
    const evento = await prisma.planEspecifico.findUnique({ where: { idPE: id } });
    if (!evento || evento.clienteRut !== req.usuario.rut) {
      return res.status(404).json({ mensaje: 'No se encontró el evento.' });
    }
    if (evento.estadoCotizacion !== 'FINALIZADO') {
      return res.status(409).json({ mensaje: 'El acta estará disponible cuando el evento esté finalizado.' });
    }
    if (evento.actaAceptadaEn) {
      return res.status(409).json({ mensaje: 'El acta de conformidad ya fue aceptada.' });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { rut: req.usuario.rut },
      select: { nombre: true }
    });
    if (!usuario) return res.status(404).json({ mensaje: 'No se encontró la cuenta del cliente.' });

    const resultado = await prisma.planEspecifico.updateMany({
      where: { idPE: id, clienteRut: req.usuario.rut, actaAceptadaEn: null },
      data: {
        actaAceptadaEn: new Date(),
        actaNombre: usuario.nombre,
        actaRut: req.usuario.rut
      }
    });
    if (resultado.count === 0) {
      return res.status(409).json({ mensaje: 'El acta ya fue aceptada.' });
    }

    return res.status(200).json({ mensaje: 'Conformidad registrada como constancia interna.' });
  } catch (error) {
    console.error('Error al registrar el acta de conformidad:', error);
    return res.status(500).json({ mensaje: 'No se pudo registrar la conformidad.' });
  }
};

const responderEncuesta = async (req, res) => {
  const id = obtenerId(req);
  const nota = Number(req.body.nota);
  const descripcion = typeof req.body.descripcion === 'string'
    ? req.body.descripcion.trim()
    : '';
  if (!id) return res.status(400).json({ mensaje: 'El ID del evento no es válido.' });
  if (!Number.isInteger(nota) || nota < 1 || nota > 5 || descripcion.length > 2000) {
    return res.status(400).json({ mensaje: 'La nota debe ser de 1 a 5 y el comentario no puede superar 2000 caracteres.' });
  }

  try {
    const evento = await prisma.planEspecifico.findUnique({ where: { idPE: id } });
    if (!evento || evento.clienteRut !== req.usuario.rut) {
      return res.status(404).json({ mensaje: 'No se encontró el evento.' });
    }
    if (evento.estadoCotizacion !== 'FINALIZADO') {
      return res.status(409).json({ mensaje: 'La encuesta estará disponible cuando el evento esté finalizado.' });
    }

    const encuesta = await prisma.encuestaSatisfaccion.create({
      data: {
        planEspecificoId: id,
        clienteRut: req.usuario.rut,
        nota,
        descripcion: descripcion || 'Sin comentarios'
      },
      select: { idES: true, nota: true, descripcion: true }
    });
    return res.status(201).json({ mensaje: 'Gracias por responder la encuesta.', encuesta });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ mensaje: 'Ya respondiste la encuesta de este evento.' });
    }
    console.error('Error al registrar la encuesta:', error);
    return res.status(500).json({ mensaje: 'No se pudo guardar la encuesta.' });
  }
};

const crearEvento = async (req, res) => {
  try {
    const { errores, datos, equipamientos, reservasVehiculos, datosHorario } = validarDatosEvento(req.body);
    if (errores.length > 0) {
      return res.status(400).json({ mensaje: errores.join(' '), errores });
    }
    if (datos.clienteRut && !(await validarClienteEvento(datos.clienteRut))) {
      return res.status(400).json({ mensaje: 'El cliente indicado no existe.' });
    }
    const esGerenteGeneral = req.roles?.includes('GERENTE_GENERAL');
    if (datos.estadoCotizacion === 'CONFIRMADO' && !esGerenteGeneral) {
      return res.status(403).json({ mensaje: 'Solo el Gerente General puede aprobar y confirmar una cotización.' });
    }
    const planBase = datos.planBaseId
      ? await prisma.planBase.findUnique({ where: { idPL: datos.planBaseId } })
      : null;
    if (datos.planBaseId && !planBase) {
      return res.status(400).json({ mensaje: 'El plan base seleccionado no existe.' });
    }
    const esDescuento = Boolean(planBase && datos.costoTotal < planBase.costoBase);
    if (esDescuento && !esGerenteGeneral) {
      return res.status(403).json({ mensaje: 'Solo el Gerente General puede aprobar descuentos sobre el precio base.' });
    }
    if (esDescuento && !datos.motivoDescuento) {
      return res.status(400).json({ mensaje: 'Debes registrar el motivo del descuento para su aprobación.' });
    }

    const resultado = await conBloqueoAgenda(async (tx) => {
      const errorDisponibilidad = await validarDisponibilidadEquipamientos(tx, equipamientos, datos.fecha);
      if (errorDisponibilidad) return { errorDisponibilidad };
      const errorVehiculos = await validarReservasVehiculo(tx, reservasVehiculos, datos.fecha);
      if (errorVehiculos) return { errorVehiculos };
      if (reservasVehiculos?.length > MAX_VEHICULOS_SIN_COSTO && !esGerenteGeneral) {
        return { errorVehiculos: `Solo el Gerente General puede autorizar más de ${MAX_VEHICULOS_SIN_COSTO} vehículos.` };
      }

      const conflictoAgenda = await obtenerCruceAgenda(tx, {
        ...datos,
        horario: datosHorario
      });
      if (conflictoAgenda) return { conflictoAgenda };

      const recargoVehiculos = Math.max(
        0,
        (reservasVehiculos?.length || 0) - MAX_VEHICULOS_SIN_COSTO
      ) * COSTO_VEHICULO_ADICIONAL;
      const fechaReserva = new Date(`${obtenerDiaLocalChile(datos.fecha)}T00:00:00.000Z`);
      const nuevoEvento = await tx.planEspecifico.create({
        data: {
          ...datos,
          costoTotal: datos.costoTotal + recargoVehiculos,
          ...(esDescuento && {
            descuentoAnterior: planBase.costoBase,
            descuentoAprobadoPor: req.usuario.rut,
            descuentoAprobadoEn: new Date()
          }),
          ...(!esDescuento && { motivoDescuento: null }),
          ...(datos.estadoCotizacion === 'CONFIRMADO' && {
            aprobacionFinalPor: req.usuario.rut,
            aprobacionFinalEn: new Date()
          }),
          ...(equipamientos !== undefined && {
            asignacionesInventario: {
              create: equipamientos
            }
          }),
          ...(datosHorario && { horario: { create: datosHorario } }),
          ...(reservasVehiculos?.length > 0 && {
            reservasVehiculos: {
              create: reservasVehiculos.map((reserva) => ({
                vehiculo: { connect: { patente: reserva.vehiculoPatente } },
                conductor: { connect: { rut: reserva.conductorRut } },
                fechaReserva,
                estado: 'RESERVADO'
              }))
            },
            asignaciones: {
              create: reservasVehiculos.map(({ conductorRut }) => ({
                personal: { connect: { rut: conductorRut } },
                rolAsignado: 'chofer',
                fechaAsignacion: fechaReserva
              }))
            }
          })
        },
        include: incluirDatosDeGestion
      });
      for (const { conductorRut } of reservasVehiculos || []) {
        await tx.personalEventual.update({
          where: { rut: conductorRut },
          data: { disponibilidad: `asignado a evento #${nuevoEvento.idPE}`, rol: 'chofer' }
        });
      }
      return { nuevoEvento };
    });

    if (resultado.errorDisponibilidad) return res.status(409).json({ mensaje: resultado.errorDisponibilidad });
    if (resultado.errorVehiculos) return res.status(409).json({ mensaje: resultado.errorVehiculos });
    if (resultado.conflictoAgenda) {
      return res.status(409).json({ codigo: 'CRUCE_AGENDA', mensaje: resultado.conflictoAgenda });
    }

    await actualizarAlertasTrasGuardar(CRUCE_AGENDA);
    res.status(201).json(formatearEvento(resultado.nuevoEvento, true));
  } catch (error) {
    console.error("Error al crear el evento:", error);
    if (error.code === 'P2002') {
      return res.status(409).json({
        mensaje: 'El vehículo o conductor ya tiene una asignación para esa fecha.'
      });
    }
    const respuesta = { mensaje: 'No se pudo crear el evento' };
    if (process.env.NODE_ENV !== 'production') {
      respuesta.diagnostico = {
        codigo: error.code || null,
        detalle: error.message || 'Error sin mensaje.'
      };
    }
    res.status(500).json(respuesta);
  }
};

const actualizarEvento = async (req, res) => {
  try {
    const id = obtenerId(req);
    if (!id) return res.status(400).json({ mensaje: 'El id del evento no es válido.' });

    const eventoActual = await prisma.planEspecifico.findUnique({
      where: { idPE: id },
      include: {
        horario: true,
        planBase: true,
        reservasVehiculos: {
          where: { estado: 'RESERVADO' },
          select: { vehiculoPatente: true, conductorRut: true }
        }
      }
    });
    if (!eventoActual) return res.status(404).json({ mensaje: 'El evento no existe.' });

    const { errores, datos, equipamientos, reservasVehiculos, datosHorario } = validarDatosEvento(req.body);
    if (errores.length > 0) {
      return res.status(400).json({ mensaje: errores.join(' '), errores });
    }
    if (datos.clienteRut && !(await validarClienteEvento(datos.clienteRut))) {
      return res.status(400).json({ mensaje: 'El cliente indicado no existe.' });
    }
    const esGerenteGeneral = req.roles?.includes('GERENTE_GENERAL');
    const esJefeOperaciones = req.roles?.includes('JEFE_OPERACIONES');
    const rol = esGerenteGeneral ? 'GERENTE_GENERAL' : null;

    if (datos.estadoCotizacion === 'CONFIRMADO' &&
        eventoActual.estadoCotizacion !== 'CONFIRMADO' &&
        !esGerenteGeneral) {
      return res.status(403).json({ mensaje: 'Solo el Gerente General puede aprobar y confirmar una cotización.' });
    }
    if (datos.costoTotal < eventoActual.costoTotal && !esGerenteGeneral) {
      return res.status(403).json({ mensaje: 'Solo el Gerente General puede aprobar descuentos.' });
    }
    const planBaseId = datos.planBaseId !== undefined ? datos.planBaseId : eventoActual.planBaseId;
    const planBase = planBaseId
      ? await prisma.planBase.findUnique({ where: { idPL: planBaseId } })
      : null;
    if (planBaseId && !planBase) {
      return res.status(400).json({ mensaje: 'El plan base seleccionado no existe.' });
    }
    const esDescuento = datos.costoTotal < eventoActual.costoTotal ||
      Boolean(planBase && datos.costoTotal < planBase.costoBase);
    if (esDescuento && !esGerenteGeneral) {
      return res.status(403).json({ mensaje: 'Solo el Gerente General puede aprobar descuentos.' });
    }
    if (esDescuento && !datos.motivoDescuento) {
      return res.status(400).json({ mensaje: 'Debes registrar el motivo del descuento para su aprobación.' });
    }
    datos.planBaseId = planBaseId;

    const diasRestantes = calcularDiasRestantes(eventoActual.fecha);
    const avisos = [];
    const advertencias = [];

    if (!mismoDia(eventoActual.fecha, datos.fecha)) {
      if (!esGerenteGeneral && !esJefeOperaciones) {
        return res.status(403).json({
          mensaje: 'Solo el Jefe de Operaciones o el Gerente General pueden cambiar la fecha del evento.'
        });
      }

      const regla = reglasEventos.calcularCambioFecha(diasRestantes, rol);

      if (!regla.permitido) {
        return res.status(400).json({ mensaje: regla.mensaje });
      }

      if (regla.recargo > 0) {
        datos.costoTotal = Math.round(datos.costoTotal * (1 + regla.recargo));
      }

      if (regla.requiereConfirmacion) {
        advertencias.push(regla.mensaje);
      } else {
        avisos.push(regla.mensaje);
      }
    }

    if (eventoActual.numPersonas !== datos.numPersonas) {
      const regla = reglasEventos.calcularCambioInvitados(
        diasRestantes,
        eventoActual.numPersonas,
        datos.numPersonas,
        rol
      );

      if (!regla.permitido) {
        return res.status(400).json({ mensaje: regla.mensaje });
      }

      if (regla.requiereConfirmacion) {
        advertencias.push(regla.mensaje);
      } else {
        avisos.push(regla.mensaje);
      }
    }

    if (advertencias.length > 0 && req.body.confirmarFueraDePlazo !== true) {
      return res.status(409).json({
        requiereConfirmacion: true,
        mensaje: advertencias.join('\n'),
        advertencias
      });
    }

    let cambioHorario;
    if (datosHorario) {
      cambioHorario = { upsert: { create: datosHorario, update: datosHorario } };
    } else if (eventoActual.horario) {
      cambioHorario = { delete: true };
    }

    const cambioEquipamientos = equipamientos === undefined
      ? undefined
      : {
          deleteMany: {},
          create: equipamientos
        };

    const resultado = await conBloqueoAgenda(async (tx) => {
      const errorDisponibilidad = await validarDisponibilidadEquipamientos(tx, equipamientos, datos.fecha, id);
      if (errorDisponibilidad) return { errorDisponibilidad };

      const errorVehiculos = reservasVehiculos === undefined
        ? null
        : await validarReservasVehiculo(tx, reservasVehiculos, datos.fecha, id);
      if (errorVehiculos) return { errorVehiculos };

      const reservasActuales = eventoActual.reservasVehiculos || [];
      if (reservasVehiculos !== undefined) {
        const adicionalesActuales = Math.max(0, reservasActuales.length - MAX_VEHICULOS_SIN_COSTO);
        const adicionalesNuevos = Math.max(0, reservasVehiculos.length - MAX_VEHICULOS_SIN_COSTO);
        if (adicionalesNuevos > adicionalesActuales && !esGerenteGeneral) {
          return {
            errorVehiculos: `Solo el Gerente General puede autorizar más de ${MAX_VEHICULOS_SIN_COSTO} vehículos.`
          };
        }
        datos.costoTotal += (adicionalesNuevos - adicionalesActuales) * COSTO_VEHICULO_ADICIONAL;
      }

      const conflictoAgenda = await obtenerCruceAgenda(tx, {
        ...datos,
        horario: datosHorario || (cambioHorario?.delete ? null : eventoActual.horario)
      }, id);
      if (conflictoAgenda) return { conflictoAgenda };

      if (reservasVehiculos !== undefined) {
        const conductoresNuevos = new Set(reservasVehiculos.map(({ conductorRut }) => conductorRut));
        const conductoresAnteriores = new Set(reservasActuales.map(({ conductorRut }) => conductorRut));
        const conductoresLiberados = [...conductoresAnteriores].filter((rut) => !conductoresNuevos.has(rut));
        const fechaReserva = new Date(`${obtenerDiaLocalChile(datos.fecha)}T00:00:00.000Z`);

        await tx.reservaVehiculo.deleteMany({ where: { planEspecificoId: id } });
        for (const conductorRut of conductoresLiberados) {
          await tx.asignacionPersonal.deleteMany({
            where: { personalRut: conductorRut, planEspecificoId: id, rolAsignado: 'chofer' }
          });
        }

        for (const reserva of reservasVehiculos) {
          await tx.reservaVehiculo.create({
            data: {
              vehiculoPatente: reserva.vehiculoPatente,
              conductorRut: reserva.conductorRut,
              planEspecificoId: id,
              fechaReserva,
              estado: 'RESERVADO'
            }
          });
          await tx.asignacionPersonal.upsert({
            where: {
              personalRut_planEspecificoId: {
                personalRut: reserva.conductorRut,
                planEspecificoId: id
              }
            },
            create: {
              personalRut: reserva.conductorRut,
              planEspecificoId: id,
              rolAsignado: 'chofer',
              fechaAsignacion: fechaReserva
            },
            update: { rolAsignado: 'chofer', fechaAsignacion: fechaReserva }
          });
          await tx.personalEventual.update({
            where: { rut: reserva.conductorRut },
            data: { disponibilidad: `asignado a evento #${id}`, rol: 'chofer' }
          });
        }

        for (const conductorRut of conductoresLiberados) {
          const asignacionesRestantes = await tx.asignacionPersonal.findMany({
            where: { personalRut: conductorRut },
            orderBy: { fechaAsignacion: 'asc' }
          });
          const disponibilidad = asignacionesRestantes.length === 0
            ? 'Disponible'
            : asignacionesRestantes.length === 1
              ? `Asignado a Evento #${asignacionesRestantes[0].planEspecificoId} (${asignacionesRestantes[0].rolAsignado})`
              : `Asignado a ${asignacionesRestantes.length} eventos (${asignacionesRestantes
                  .map((asignacion) => `#${asignacion.planEspecificoId}`)
                  .join(', ')})`;
          await tx.personalEventual.update({
            where: { rut: conductorRut },
            data: { disponibilidad }
          });
        }
      }

      const eventoEditado = await tx.planEspecifico.update({
        where: { idPE: id },
        data: {
          ...datos,
          ...(esDescuento && {
            descuentoAnterior: planBase?.costoBase ?? eventoActual.costoTotal,
            descuentoAprobadoPor: req.usuario.rut,
            descuentoAprobadoEn: new Date()
          }),
          ...(!esDescuento && {
            descuentoAnterior: null,
            descuentoAprobadoPor: null,
            descuentoAprobadoEn: null,
            motivoDescuento: null
          }),
          ...(datos.estadoCotizacion === 'CONFIRMADO' &&
              eventoActual.estadoCotizacion !== 'CONFIRMADO' && {
            aprobacionFinalPor: req.usuario.rut,
            aprobacionFinalEn: new Date()
          }),
          ...(cambioHorario && { horario: cambioHorario }),
          ...(cambioEquipamientos && { asignacionesInventario: cambioEquipamientos })
        },
        include: incluirDatosDeGestion
      });
      return { eventoEditado };
    });

    if (resultado.errorDisponibilidad) return res.status(409).json({ mensaje: resultado.errorDisponibilidad });
    if (resultado.errorVehiculos) return res.status(409).json({ mensaje: resultado.errorVehiculos });
    if (resultado.conflictoAgenda) {
      return res.status(409).json({ codigo: 'CRUCE_AGENDA', mensaje: resultado.conflictoAgenda });
    }

    await actualizarAlertasTrasGuardar(CRUCE_AGENDA);
    res.status(200).json({ evento: formatearEvento(resultado.eventoEditado, true), avisos });
  } catch (error) {
    console.error("Error al editar el evento:", error);
    if (error.code === 'P2002') {
      return res.status(409).json({
        mensaje: 'El vehículo o conductor ya tiene una asignación para esa fecha.'
      });
    }
    res.status(500).json({ mensaje: "No se pudo editar el evento" });
  }
};

// PATCH /api/eventos/:id/asistencia -> actualiza la asistencia confirmada del evento
const actualizarAsistencia = async (req, res) => {
  try {
    const id = obtenerId(req);
    if (!id) return res.status(400).json({ mensaje: 'El id del evento no es válido.' });

    const eventoActual = await prisma.planEspecifico.findUnique({ where: { idPE: id } });
    if (!eventoActual) return res.status(404).json({ mensaje: 'El evento no existe.' });

    const valorRecibido = req.body.personasConfirmadas !== undefined ? req.body.personasConfirmadas : req.body.asistentesConfirmados;
    const confirmados = Number(valorRecibido);
    if (!Number.isInteger(confirmados) || confirmados < 0) {
      return res.status(400).json({ mensaje: 'El número de confirmados debe ser un entero mayor o igual a 0.' });
    }
    if (confirmados > eventoActual.numPersonas) {
      return res.status(400).json({ mensaje: 'Los asistentes confirmados no pueden superar el total de invitados.' });
    }

    const eventoEditado = await prisma.planEspecifico.update({
      where: { idPE: id },
      data: { personasConfirmadas: confirmados }, // Nombre exacto en Prisma
      include: incluirDatosDeGestion
    });

    res.status(200).json({ evento: formatearEvento(eventoEditado, true), mensaje: 'Asistencia confirmada actualizada correctamente.' });
  } catch (error) {
    console.error("Error al actualizar asistencia:", error);
    res.status(500).json({ mensaje: "No se pudo actualizar la asistencia del evento" });
  }
};

const eliminarEvento = async (req, res) => {
  try {
    const id = obtenerId(req);
    if (!id) return res.status(400).json({ mensaje: 'El id del evento no es válido.' });

    await prisma.planEspecifico.delete({ where: { idPE: id } });
    await actualizarAlertasTrasGuardar(CRUCE_AGENDA);
    res.status(200).json({ mensaje: 'Evento eliminado correctamente.' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ mensaje: 'El evento no existe.' });
    }
    if (error.code === 'P2003') {
      return res.status(400).json({
        mensaje: 'No se puede eliminar: el evento tiene equipos arrendados asociados. Elimínalos primero.'
      });
    }
    console.error("Error al eliminar el evento:", error);
    res.status(500).json({ mensaje: "No se pudo eliminar el evento" });
  }
};

const importarEventos = async (req, res) => {
  try {
    const eventos = req.body.eventos;

    if (!Array.isArray(eventos) || eventos.length === 0) {
      return res.status(400).json({ mensaje: 'No se recibieron eventos para importar.' });
    }
    if (eventos.length > 200) {
      return res.status(400).json({ mensaje: 'Puedes importar como máximo 200 eventos por archivo.' });
    }

    const creados = [];
    const conErrores = [];

    for (const evento of eventos) {
      const { errores, datos, equipamientos, datosHorario } = validarDatosEvento(evento);

      if (errores.length > 0) {
        conErrores.push({ fila: evento.fila, mensaje: errores.join(' ') });
        continue;
      }
      if (datos.clienteRut && !(await validarClienteEvento(datos.clienteRut))) {
        conErrores.push({ fila: evento.fila, mensaje: 'El cliente indicado no existe.' });
        continue;
      }
      if (datos.estadoCotizacion === 'CONFIRMADO' && !req.roles?.includes('GERENTE_GENERAL')) {
        conErrores.push({ fila: evento.fila, mensaje: 'Solo el Gerente General puede aprobar y confirmar una cotización.' });
        continue;
      }
      const esGerenteGeneral = req.roles?.includes('GERENTE_GENERAL');
      const planBase = datos.planBaseId
        ? await prisma.planBase.findUnique({ where: { idPL: datos.planBaseId } })
        : null;
      if (datos.planBaseId && !planBase) {
        conErrores.push({ fila: evento.fila, mensaje: 'El plan base seleccionado no existe.' });
        continue;
      }
      const esDescuento = Boolean(planBase && datos.costoTotal < planBase.costoBase);
      if (esDescuento && !esGerenteGeneral) {
        conErrores.push({ fila: evento.fila, mensaje: 'Solo el Gerente General puede aprobar descuentos sobre el precio base.' });
        continue;
      }
      if (esDescuento && !datos.motivoDescuento) {
        conErrores.push({ fila: evento.fila, mensaje: 'Debes registrar el motivo del descuento para su aprobación.' });
        continue;
      }

      const resultado = await conBloqueoAgenda(async (tx) => {
        const errorDisponibilidad = await validarDisponibilidadEquipamientos(tx, equipamientos, datos.fecha);
        if (errorDisponibilidad) return { errorDisponibilidad };

        const conflictoAgenda = await obtenerCruceAgenda(tx, {
          ...datos,
          horario: datosHorario
        });
        if (conflictoAgenda) return { conflictoAgenda };

        const nuevoEvento = await tx.planEspecifico.create({
          data: {
            ...datos,
            ...(esDescuento && {
              descuentoAnterior: planBase.costoBase,
              descuentoAprobadoPor: req.usuario.rut,
              descuentoAprobadoEn: new Date()
            }),
            ...(!esDescuento && { motivoDescuento: null }),
            ...(datos.estadoCotizacion === 'CONFIRMADO' && {
              aprobacionFinalPor: req.usuario.rut,
              aprobacionFinalEn: new Date()
            }),
            ...(equipamientos !== undefined && {
              asignacionesInventario: {
                create: equipamientos
              }
            }),
            ...(datosHorario && { horario: { create: datosHorario } })
          },
          include: incluirDatosDeGestion
        });
        return { nuevoEvento };
      });

      if (resultado.errorDisponibilidad) {
        conErrores.push({ fila: evento.fila, mensaje: resultado.errorDisponibilidad });
        continue;
      }
      if (resultado.conflictoAgenda) {
        conErrores.push({ fila: evento.fila, mensaje: resultado.conflictoAgenda });
        continue;
      }
      creados.push(formatearEvento(resultado.nuevoEvento, true));
    }

    if (creados.length) await actualizarAlertasTrasGuardar(CRUCE_AGENDA);
    res.status(201).json({ creados, errores: conErrores });
  } catch (error) {
    console.error("Error al importar eventos:", error);
    res.status(500).json({ mensaje: "No se pudieron importar los eventos" });
  }
};

module.exports = {
  obtenerEventos,
  obtenerEventosGestion,
  obtenerEventosCliente,
  confirmarActaConformidad,
  responderEncuesta,
  crearEvento,
  actualizarEvento,
  actualizarAsistencia,
  eliminarEvento,
  importarEventos
};
