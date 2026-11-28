var express = require('express');
var router = express.Router();
var bcrypt = require('bcryptjs');
var jwt = require('jsonwebtoken');
var { getJwtSecret } = require('../lib/jwt');
var prisma = require('../lib/prisma');

router.post('/login', async function(req, res) {
  const { email, password } = req.body;

  try {
    const usuario = await prisma.usuario.findUnique({
      where: { email },
      include: {
        gerenteGeneral: true,
        personalOperaciones: true,
        cliente: true,
        personalEventual: true
      }
    });

    if (!usuario) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const passwordValido = await bcrypt.compare(password, usuario.password);
    if (!passwordValido) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const token = jwt.sign(
      { rut: usuario.rut, email: usuario.email },
      getJwtSecret(),
      { expiresIn: '8h' }
    );

    const rol = usuario.gerenteGeneral
      ? 'GERENTE_GENERAL'
      : usuario.personalOperaciones
        ? 'PERSONAL_OPERACIONES'
        : usuario.cliente
          ? 'CLIENTE'
          : usuario.personalEventual
            ? 'PERSONAL_EVENTUAL'
            : 'USUARIO';

    const { password: _, ...usuarioSinPassword } = usuario;

    res.json({
      token,
      usuario: { ...usuarioSinPassword, rol },
    });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;