const prisma = require('../infraestructura/prisma');

const obtenerIdPositivo = (valor) => {
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const registrarPagoSimulado = async (req, res) => {
  const planEspecificoId = obtenerIdPositivo(req.params.id);
  const monto = Number(req.body.monto);
  const codigoAutorizacion = typeof req.body.codigoAutorizacion === 'string'
    ? req.body.codigoAutorizacion.trim()
    : '';
  const metodoPago = req.body.metodoPago;
  const cuotas = Number(req.body.cuotas || 1);
  const banco = typeof req.body.banco === 'string' ? req.body.banco.trim() : null;
  const ultimos4Digitos = typeof req.body.ultimos4Digitos === 'string'
    ? req.body.ultimos4Digitos
    : '';

  if (!planEspecificoId || !Number.isSafeInteger(monto) || monto <= 0) {
    return res.status(400).json({ mensaje: 'El evento y el monto entero a pagar son obligatorios.' });
  }
  if (!/^WP-[A-Za-z0-9-]{6,60}$/.test(codigoAutorizacion)) {
    return res.status(400).json({ mensaje: 'El código de autorización de prueba no es válido.' });
  }
  if (!['DEBITO', 'CREDITO'].includes(metodoPago) ||
      !Number.isInteger(cuotas) || cuotas < 1 || cuotas > 36 ||
      !/^\d{4}$/.test(ultimos4Digitos)) {
    return res.status(400).json({ mensaje: 'Los datos del pago simulado no son válidos.' });
  }

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(26112107, ${planEspecificoId})`;
      const evento = await tx.planEspecifico.findUnique({
        where: { idPE: planEspecificoId },
        include: { pagos: { where: { estado: 'PAGADO' }, select: { monto: true } } }
      });

      if (!evento) return { status: 404, mensaje: 'El evento no existe.' };
      if (evento.clienteRut !== req.usuario.rut) {
        return { status: 404, mensaje: 'El evento no existe.' };
      }
      if (!['CONFIRMADO', 'EN_PREPARACION', 'EN_EJECUCION'].includes(evento.estadoCotizacion)) {
        return { status: 409, mensaje: 'El evento debe estar confirmado para registrar un pago.' };
      }

      const pagado = evento.pagos.reduce((total, pago) => total + Number(pago.monto), 0);
      const saldo = Math.max(0, Math.round(Number(evento.costoTotal) - pagado));
      if (monto > saldo) {
        return { status: 400, mensaje: `El pago supera el saldo pendiente de $${saldo}.` };
      }

      const pago = await tx.pagoEvento.create({
        data: {
          planEspecificoId,
          clienteRut: req.usuario.rut,
          monto,
          codigoAutorizacion,
          metodoPago,
          banco: banco || null,
          ultimos4Digitos,
          cuotas,
          simulado: true
        },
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
        }
      });

      return { pago, saldoPendiente: saldo - monto };
    });

    if (resultado.status) {
      return res.status(resultado.status).json({ mensaje: resultado.mensaje });
    }

    return res.status(201).json({
      mensaje: 'Pago de prueba registrado; no se realizó ningún cobro real.',
      ...resultado
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ mensaje: 'El código de autorización ya fue utilizado.' });
    }
    console.error('Error al registrar el pago simulado:', error);
    return res.status(500).json({ mensaje: 'No se pudo registrar el pago.' });
  }
};

const reembolsarPago = async (req, res) => {
  const id = obtenerIdPositivo(req.params.id);
  if (!id) return res.status(400).json({ mensaje: 'El ID del pago no es válido.' });

  try {
    const resultado = await prisma.pagoEvento.updateMany({
      where: { id, estado: 'PAGADO' },
      data: {
        estado: 'REEMBOLSADO',
        reembolsadoEn: new Date(),
        reembolsadoPor: req.usuario.rut
      }
    });

    if (resultado.count === 0) {
      return res.status(404).json({ mensaje: 'No se encontró un pago vigente para reembolsar.' });
    }

    return res.status(200).json({ mensaje: 'El reembolso de prueba quedó registrado.' });
  } catch (error) {
    console.error('Error al registrar el reembolso:', error);
    return res.status(500).json({ mensaje: 'No se pudo registrar el reembolso.' });
  }
};

module.exports = { registrarPagoSimulado, reembolsarPago };
