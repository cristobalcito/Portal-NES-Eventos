const obtenerRangoFecha = (fecha) => {
  const fechaValida = new Date(fecha);
  if (Number.isNaN(fechaValida.getTime())) return null;

  const fechaClave = fechaValida.toISOString().slice(0, 10);
  const inicio = new Date(`${fechaClave}T00:00:00.000Z`);
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { inicio, fin };
};

const obtenerAsignacionesParaFecha = async (prisma, fecha, excluirEventoId) => {
  const rango = obtenerRangoFecha(fecha);
  if (!rango) throw new Error('La fecha para consultar recursos no es válida.');

  return prisma.asignacionInventarioEvento.findMany({
    where: {
      ...(excluirEventoId ? { planEspecificoId: { not: excluirEventoId } } : {}),
      planEspecifico: {
        is: {
          fecha: { gte: rango.inicio, lt: rango.fin },
          estadoCotizacion: { not: 'FINALIZADO' }
        }
      }
    },
    select: { inventarioId: true, cantidad: true }
  });
};

module.exports = { obtenerRangoFecha, obtenerAsignacionesParaFecha };
