import { clienteApi } from './api.js';

export async function obtenerMisTrabajosServicio() {
  return clienteApi.get('/personal/mis-trabajos');
}

export async function confirmarAsistenciaServicio(id) {
  return clienteApi.patch(`/personal/mis-trabajos/${id}/confirmar-asistencia`);
}
