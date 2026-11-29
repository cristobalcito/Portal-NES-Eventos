const obtenerRangoFecha = (fecha) => {
  const fechaValida = new Date(fecha);
  if (Number.isNaN(fechaValida.getTime())) return null;

  const fechaClave = fechaValida.toISOString().slice(0, 10);
  const inicio = new Date(`${fechaClave}T00:00:00.000Z`);
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { inicio, fin };
};

const obtenerAsignacionesParaFecha = async (prisma, fecha, excluirEventoId) => {
  const { obtenerFechasBloqueadas } = require('./agendaOperativaServicio');
  const rango = obtenerRangoFecha(fecha);
  if (!rango) throw new Error('La fecha para consultar recursos no es válida.');

  const asignaciones = await prisma.asignacionInventarioEvento.findMany({
    where: {
      ...(excluirEventoId ? { planEspecificoId: { not: excluirEventoId } } : {}),
      planEspecifico: {
        is: {
          estadoCotizacion: { notIn: ['FINALIZADO', 'CANCELADO'] }
        }
      }
    },
    select: {
      inventarioId: true,
      cantidad: true,
      planEspecifico: {
        select: { fecha: true, horario: true }
      }
    }
  });

  const fechaClave = rango.inicio.toISOString().slice(0, 10);
  return asignaciones
    .filter(({ planEspecifico }) => obtenerFechasBloqueadas(planEspecifico).includes(fechaClave))
    .map(({ inventarioId, cantidad }) => ({ inventarioId, cantidad }));
};

module.exports = { obtenerRangoFecha, obtenerAsignacionesParaFecha };
