const apiConfigurada = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const tieneSufijoApi = /\/api$/i.test(apiConfigurada);

export const API_ROOT_URL = tieneSufijoApi
  ? apiConfigurada.slice(0, -4)
  : apiConfigurada;

export const API_BASE_URL = apiConfigurada
  ? (tieneSufijoApi ? apiConfigurada : `${apiConfigurada}/api`)
  : '/api';

export const apiUrl = (ruta) =>
  `${API_BASE_URL}/${String(ruta).replace(/^\/+/, '')}`;
