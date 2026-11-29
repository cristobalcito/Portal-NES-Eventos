import React from 'react';
import { obtenerEstiloBoton } from '../servicios/sidebarServicio.js';
import { rutasRestringidasPersonalEventual } from '../utilidades/permisosNavegacion.js';
import { FaHome, FaKey } from "react-icons/fa";
import { GrCatalog } from "react-icons/gr";
import { MdCake } from "react-icons/md";
import { FaPerson } from "react-icons/fa6";
import { MdInventory, MdWork } from "react-icons/md";
import { FaCar } from "react-icons/fa6";
import { GrUserWorker } from "react-icons/gr";
import { GiFogLight } from "react-icons/gi";
import { RiCake3Line } from "react-icons/ri";



const ETIQUETAS_ROL = {
  GERENTE_GENERAL: 'Gerente General',
  PERSONAL_OPERACIONES: 'Personal de Operaciones',
  PERSONAL_EVENTUAL: 'Personal Eventual',
  CLIENTE: 'Cliente',
};

export default function Sidebar({ rutaActiva = '/home', alSeleccionar, usuario }) {
  const esCliente = usuario?.rol === 'CLIENTE';
  const itemInicio = { nombre: 'Home', ruta: '/home', icono: <FaHome aria-hidden="true" /> };
  const itemCatalogo = { nombre: 'Catálogo', ruta: '/catalogo', icono: <GrCatalog aria-hidden="true" /> };
  const itemMisEventosCliente = { nombre: 'Mis eventos', ruta: '/mis-eventos-cliente', icono: <RiCake3Line aria-hidden="true" /> };
  const itemEventos = { nombre: 'Gestionar eventos', ruta: '/eventos', icono: <MdCake aria-hidden="true" /> };
  const itemPersonal = { nombre: 'Personal', ruta: '/personal', icono: <FaPerson aria-hidden="true" /> };
  const itemInventario = { nombre: 'Inventario', ruta: '/inventario', icono: <MdInventory aria-hidden="true" /> };
  const itemVehiculos = { nombre: 'Vehículos', ruta: '/vehiculos', icono: <FaCar aria-hidden="true" /> };
  const itemEstadoEquipos = { nombre: 'Estado de equipos', ruta: '/estado-equipos', icono: <GiFogLight aria-hidden="true" /> };
const itemArrendados = { nombre: 'Equipos arrendados', ruta: '/arrendados', icono: <FaKey aria-hidden="true" /> };


  const menuItems = esCliente
    ? [
        itemInicio,
        itemMisEventosCliente,
        itemCatalogo,
      ]
    : [
        itemInicio,
        itemEventos,
        itemPersonal,
        itemInventario,
        itemEstadoEquipos,
        itemArrendados,
        itemCatalogo,
        itemVehiculos,
      ];

  if (usuario?.rol === 'PERSONAL_EVENTUAL') {
    menuItems.splice(1, 0, { nombre: 'Mis trabajos', ruta: '/mis-trabajos', icono: <MdWork aria-hidden="true" /> });
  }

  const esJefeOperaciones =
    usuario?.rol === 'PERSONAL_OPERACIONES' &&
    usuario.personalOperaciones?.especialidad?.trim().toLowerCase() === 'jefe';

  if (usuario?.rol === 'GERENTE_GENERAL' || esJefeOperaciones) {
    menuItems.push({ nombre: 'Gestión de usuarios', ruta: '/usuarios', icono: <GrUserWorker aria-hidden="true" /> });
  }

  const inicialUsuario = (usuario?.nombre || 'U').charAt(0).toUpperCase();
  const etiquetaRol = ETIQUETAS_ROL[usuario?.rol] || usuario?.rol || '';
  const menuVisible = menuItems.filter(
    (item) =>
      usuario?.rol !== 'PERSONAL_EVENTUAL' ||
      !rutasRestringidasPersonalEventual.has(item.ruta)
  );

  return (
    <aside style={{
      width: '250px',
      background: 'linear-gradient(180deg, #523354 0%, #734b75 100%)',
      color: 'white',
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      padding: '24px 0',
      boxSizing: 'border-box',
      boxShadow: '4px 0 16px rgba(15, 23, 42, 0.08)'
    }}>
      <div style={{ textAlign: 'center', padding: '0 20px 22px', borderBottom: '1px solid rgba(255,255,255,0.16)', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <div style={{
          width: '68px',
          height: '68px',
          borderRadius: '50%',
          backgroundColor: 'rgba(255,255,255,0.14)',
          border: '2px solid rgba(255,255,255,0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 12px',
          fontSize: '26px',
          fontWeight: 'bold',
          letterSpacing: '0.02em'
        }}>
          {inicialUsuario}
        </div>
        <p style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>
          {usuario?.nombre || 'Usuario'}
        </p>
        {etiquetaRol && (
          <span style={{
            display: 'inline-block',
            marginTop: '6px',
            padding: '3px 10px',
            borderRadius: '999px',
            backgroundColor: 'rgba(255,255,255,0.16)',
            fontSize: '11px',
            fontWeight: '600',
            letterSpacing: '0.02em'
          }}>
            {etiquetaRol}
          </span>
        )}
      </div>

      {/* Menú de navegación */}
      <nav style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {menuVisible.map((item) => (
          <a
            key={item.ruta}
            href={item.ruta}
            onClick={(e) => {
              if (alSeleccionar) {
                e.preventDefault();
                alSeleccionar(item.ruta);
              }
            }}
            style={obtenerEstiloBoton(item.ruta, rutaActiva)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
              {item.icono}
              {item.nombre}
            </span>
          </a>
        ))}
      </nav>
    </aside>
  );
}