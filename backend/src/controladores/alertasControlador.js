
const prisma = require('../lib/prisma');

const TIPO_ASIGNACION_PERSONAL = 'ASIGNACION_PERSONAL_';

// GET /api/alertas
const obtenerAlertas = async (req, res) => {
  try {
    const usuario = await prisma.usuario.findUnique({
      where: { rut: req.usuario.rut },
      select: { personalEventual: { select: { rut: true } } }
    });
    const esPersonalEventual = Boolean(usuario?.personalEventual);

    const alertas = await prisma.alerta.findMany({
      where: {
        ...(esPersonalEventual
          ? {
              personalEventualRut: req.usuario.rut,
              tipo: { startsWith: TIPO_ASIGNACION_PERSONAL }
            }
          : { tipo: 'RECORDATORIO_LOGISTICO' }),
        planEspecificoId: { not: null }
      },
      select: {
        idAL: true,
        razon: true,
        contenido: true,
        tipo: true,
        leida: true,
        creadaEn: true,
        planEspecificoId: true,
        planEspecifico: {
          select: {
            idPE: true,
            descripcion: true,
            fecha: true,
            lugar: true
          }
        }
      },
      orderBy: {
        creadaEn: 'desc'
      }
    });

    return res.status(200).json({
      success: true,
      total: alertas.length,
      datos: alertas
    });
  } catch (error) {
    console.error('Error al obtener alertas:', error);

    return res.status(500).json({
      success: false,
      mensaje: 'No se pudieron obtener las alertas.'
    });
  }
};

// PATCH /api/alertas/:id/leida
const marcarAlertaLeida = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        mensaje: 'El ID de la alerta no es válido.'
      });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { rut: req.usuario.rut },
      select: { personalEventual: { select: { rut: true } } }
    });
    const esPersonalEventual = Boolean(usuario?.personalEventual);

    const resultado = await prisma.alerta.updateMany({
      where: {
        idAL: id,
        ...(esPersonalEventual
          ? {
              personalEventualRut: req.usuario.rut,
              tipo: { startsWith: TIPO_ASIGNACION_PERSONAL }
            }
          : { tipo: 'RECORDATORIO_LOGISTICO' }),
        planEspecificoId: { not: null }
      },
      data: {
        leida: true
      }
    });

    if (resultado.count === 0) {
      return res.status(404).json({
        success: false,
        mensaje: 'No se encontró la alerta.'
      });
    }

    return res.status(200).json({
      success: true,
      mensaje: 'Alerta marcada como leída.'
    });
  } catch (error) {
    console.error('Error al actualizar alerta:', error);

    return res.status(500).json({
      success: false,
      mensaje: 'No se pudo actualizar la alerta.'
    });
  }
};

module.exports = {
  obtenerAlertas,
  marcarAlertaLeida
};
