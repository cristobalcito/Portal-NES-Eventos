const { autenticarToken, autorizarRoles } = require('./auth');

const permitirGestionOperativa = [
  autenticarToken,
  autorizarRoles('GERENTE_GENERAL', 'PERSONAL_OPERACIONES')
];

const permitirGerenciaGeneral = [
  autenticarToken,
  autorizarRoles('GERENTE_GENERAL')
];

module.exports = {
  permitirGestionOperativa,
  permitirGerenciaGeneral
};
