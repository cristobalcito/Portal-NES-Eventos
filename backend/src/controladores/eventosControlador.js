const prisma = require('../lib/prisma');
const reglasEventos = require('../servicios/reglasEventosServicio');
const { CRUCE_AGENDA, actualizarAlertasTrasGuardar } = require('../servicios/alertasOperativasServicio');
const { normalizarRut } = require('../servicios/rutServicio');
const { obtenerAsignacionesParaFecha } = require('../servicios/disponibilidadInventarioEvento');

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
    equipamientos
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
      ...(estadoCotizacion !== undefined && { estadoCotizacion }),
      ...(clienteRut !== undefined && { clienteRut: rutClienteNormalizado })
    },
    equipamientos: equipamientosValidados,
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

const validarDisponibilidadEquipamientos = async (equipamientos, fecha, excluirEventoId) => {
  if (!equipamientos || equipamientos.length === 0) return null;

  const asignaciones = await obtenerAsignacionesParaFecha(prisma, fecha, excluirEventoId);
  for (const equipo of equipamientos) {
    const inventario = await prisma.inventario.findUnique({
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

const crearEvento = async (req, res) => {
  try {
    const { errores, datos, equipamientos, datosHorario } = validarDatosEvento(req.body);
    if (errores.length > 0) {
      return res.status(400).json({ mensaje: errores.join(' '), errores });
    }
    if (datos.clienteRut && !(await validarClienteEvento(datos.clienteRut))) {
      return res.status(400).json({ mensaje: 'El cliente indicado no existe.' });
    }
    const errorDisponibilidad = await validarDisponibilidadEquipamientos(equipamientos, datos.fecha);
    if (errorDisponibilidad) return res.status(409).json({ mensaje: errorDisponibilidad });

    const nuevoEvento = await prisma.planEspecifico.create({
      data: {
        ...datos,
        ...(equipamientos !== undefined && {
          asignacionesInventario: {
            create: equipamientos
          }
        }),
        ...(datosHorario && { horario: { create: datosHorario } })
      },
      include: incluirDatosDeGestion
    });

    await actualizarAlertasTrasGuardar(CRUCE_AGENDA);
    res.status(201).json(formatearEvento(nuevoEvento, true));
  } catch (error) {
    console.error("Error al crear el evento:", error);
    res.status(500).json({ mensaje: "No se pudo crear el evento" });
  }
};

const actualizarEvento = async (req, res) => {
  try {
    const id = obtenerId(req);
    if (!id) return res.status(400).json({ mensaje: 'El id del evento no es válido.' });

    const eventoActual = await prisma.planEspecifico.findUnique({
      where: { idPE: id },
      include: { horario: true }
    });
    if (!eventoActual) return res.status(404).json({ mensaje: 'El evento no existe.' });

    const { errores, datos, equipamientos, datosHorario } = validarDatosEvento(req.body);
    if (errores.length > 0) {
      return res.status(400).json({ mensaje: errores.join(' '), errores });
    }
    if (datos.clienteRut && !(await validarClienteEvento(datos.clienteRut))) {
      return res.status(400).json({ mensaje: 'El cliente indicado no existe.' });
    }
    const errorDisponibilidad = await validarDisponibilidadEquipamientos(equipamientos, datos.fecha, id);
    if (errorDisponibilidad) return res.status(409).json({ mensaje: errorDisponibilidad });

    const usuario = await prisma.usuario.findUnique({
      where: { rut: req.usuario.rut },
      select: { gerenteGeneral: true }
    });
    const rol = usuario?.gerenteGeneral ? 'GERENTE_GENERAL' : null;

    const diasRestantes = calcularDiasRestantes(eventoActual.fecha);
    const avisos = [];
    const advertencias = [];

    if (!mismoDia(eventoActual.fecha, datos.fecha)) {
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

    const eventoEditado = await prisma.planEspecifico.update({
      where: { idPE: id },
      data: {
        ...datos,
        ...(cambioHorario && { horario: cambioHorario }),
        ...(cambioEquipamientos && { asignacionesInventario: cambioEquipamientos })
      },
      include: incluirDatosDeGestion
    });

    await actualizarAlertasTrasGuardar(CRUCE_AGENDA);
    res.status(200).json({ evento: formatearEvento(eventoEditado, true), avisos });
  } catch (error) {
    console.error("Error al editar el evento:", error);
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
      const errorDisponibilidad = await validarDisponibilidadEquipamientos(equipamientos, datos.fecha);
      if (errorDisponibilidad) {
        conErrores.push({ fila: evento.fila, mensaje: errorDisponibilidad });
        continue;
      }

      const nuevoEvento = await prisma.planEspecifico.create({
        data: {
          ...datos,
          ...(equipamientos !== undefined && {
            asignacionesInventario: {
              create: equipamientos
            }
          }),
          ...(datosHorario && { horario: { create: datosHorario } })
        },
        include: incluirDatosDeGestion
      });
      creados.push(formatearEvento(nuevoEvento, true));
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
  crearEvento,
  actualizarEvento,
  actualizarAsistencia,
  eliminarEvento,
  importarEventos
};
