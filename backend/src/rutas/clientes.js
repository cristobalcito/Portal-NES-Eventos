const { Router } = require('express');
const bcrypt = require('bcrypt');
const prisma = require('../infraestructura/prisma');
const { normalizarRut } = require('../servicios/rutServicio');
const { permitirGestionOperativa } = require('../middlewares/permisosOperativos');

const router = Router();
router.use(...permitirGestionOperativa);

const datosPublicosCliente = (cliente) => ({
  rut: cliente.rut,
  nombre: cliente.usuario.nombre,
  email: cliente.usuario.email,
  telefono: cliente.fono
});

router.post('/', async (req, res) => {
  const rut = normalizarRut(req.body.rut);
  const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const telefono = typeof req.body.telefono === 'string' ? req.body.telefono.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!rut || !nombre || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !telefono || password.length < 8) {
    return res.status(400).json({
      error: 'Ingresa un RUT válido, nombre, email válido, teléfono y contraseña de al menos 8 caracteres.'
    });
  }

  try {
    const existente = await prisma.usuario.findFirst({
      where: { OR: [{ rut }, { email }] },
      select: { rut: true }
    });
    if (existente) {
      return res.status(409).json({ error: 'Ya existe una cuenta registrada con ese RUT o email.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const nuevoCliente = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.create({
        data: { rut, nombre, email, password: hashedPassword },
        select: { nombre: true, email: true }
      });
      const cliente = await tx.cliente.create({
        data: { rut, fono: telefono },
        include: { usuario: { select: { rut: true, nombre: true, email: true } } }
      });
      return { ...cliente, usuario };
    });

    return res.status(201).json(datosPublicosCliente(nuevoCliente));
  } catch (error) {
    console.error('Error al crear cliente:', error);
    return res.status(500).json({ error: 'No se pudo registrar el cliente.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const clientes = await prisma.cliente.findMany({
      include: { usuario: { select: { nombre: true, email: true } } },
      orderBy: { usuario: { nombre: 'asc' } }
    });
    return res.json(clientes.map(datosPublicosCliente));
  } catch (error) {
    console.error('Error al obtener clientes:', error);
    return res.status(500).json({ error: 'No se pudo obtener la lista de clientes.' });
  }
});

router.get('/:rut', async (req, res) => {
  try {
    const rut = normalizarRut(req.params.rut);
    if (!rut) return res.status(400).json({ error: 'El RUT no es válido.' });

    const cliente = await prisma.cliente.findUnique({
      where: { rut },
      include: {
        usuario: { select: { nombre: true, email: true } },
        planesEspecificos: {
          select: { idPE: true, descripcion: true, fecha: true, estadoCotizacion: true }
        },
        alertas: true
      }
    });
    if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    return res.json({
      ...datosPublicosCliente(cliente),
      eventos: cliente.planesEspecificos,
      alertas: cliente.alertas
    });
  } catch (error) {
    console.error('Error al buscar cliente:', error);
    return res.status(500).json({ error: 'No se pudo buscar el cliente.' });
  }
});

router.put('/:rut', async (req, res) => {
  const rut = normalizarRut(req.params.rut);
  const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const telefono = typeof req.body.telefono === 'string' ? req.body.telefono.trim() : '';

  if (!rut || !nombre || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !telefono) {
    return res.status(400).json({ error: 'Ingresa nombre, email válido y teléfono.' });
  }

  try {
    const clienteExistente = await prisma.cliente.findUnique({ where: { rut } });
    if (!clienteExistente) return res.status(404).json({ error: 'Cliente no encontrado.' });

    const actualizado = await prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { rut },
        data: { nombre, email }
      });
      return tx.cliente.update({
        where: { rut },
        data: { fono: telefono },
        include: { usuario: { select: { nombre: true, email: true } } }
      });
    });
    return res.json(datosPublicosCliente(actualizado));
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Ese email ya está asociado a otra cuenta.' });
    }
    console.error('Error al actualizar cliente:', error);
    return res.status(500).json({ error: 'No se pudo actualizar el cliente.' });
  }
});

module.exports = router;
