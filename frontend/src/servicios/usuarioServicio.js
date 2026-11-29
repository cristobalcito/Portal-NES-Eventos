// src/servicios/usuarioServicio.js

import { apiUrl } from './configuracionApi.js';

const API_URL = apiUrl('usuarios');

// El backend valida la identidad y el rol a partir del JWT.
const obtenerHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

export const obtenerUsuarios = async () => {
  const res = await fetch(API_URL, {
    method: 'GET',
    headers: obtenerHeaders()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { response: { status: res.status, data } };
  return data;
};

export const crearUsuario = async (datosUsuario) => {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: obtenerHeaders(),
    body: JSON.stringify(datosUsuario)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { response: { status: res.status, data } };
  return data;
};

export const modificarUsuario = async (rut, datosActualizar) => {
  const res = await fetch(`${API_URL}/${rut}`, {
    method: 'PUT',
    headers: obtenerHeaders(),
    body: JSON.stringify(datosActualizar)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { response: { status: res.status, data } };
  return data;
};

export const eliminarUsuario = async (rut) => {
  const res = await fetch(`${API_URL}/${rut}`, {
    method: 'DELETE',
    headers: obtenerHeaders()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { response: { status: res.status, data } };
  return data;
};