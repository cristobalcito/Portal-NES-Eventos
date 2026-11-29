import { API_BASE_URL } from './configuracionApi.js';

const API_URL = API_BASE_URL;

const solicitar = async (ruta, metodo = 'GET', datos) => {
  const token = localStorage.getItem('token');
  const respuesta = await fetch(`${API_URL}${ruta}`, {
    method: metodo,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(datos ? { 'Content-Type': 'application/json' } : {})
    },
    ...(datos ? { body: JSON.stringify(datos) } : {})
  });
  const resultado = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(resultado.mensaje || resultado.error || 'No se pudo completar la solicitud.');
  }
  return resultado;
};

export const obtenerMisEventosCliente = () => solicitar('/eventos/mis-eventos');
export const registrarPagoEvento = (id, datos) =>
  solicitar(`/pagos/eventos/${id}/pagar`, 'POST', datos);
export const aceptarActaConformidad = (id) =>
  solicitar(`/eventos/${id}/acta-conformidad`, 'POST', {});
export const responderEncuestaEvento = (id, datos) =>
  solicitar(`/eventos/${id}/encuesta`, 'POST', datos);
