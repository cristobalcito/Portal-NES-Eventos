import { clienteApi } from './api.js';

export async function obtenerMisTrabajosServicio() {
  return clienteApi.get('/personal/mis-trabajos');
}
