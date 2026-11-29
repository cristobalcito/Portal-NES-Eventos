import React, { useState, useEffect, useRef } from 'react';
import {
  obtenerPlanesEspecificosServicio,
  obtenerRecursosHorarioServicio
} from '../servicios/planEspecificoServicio.js';
import { obtenerVehiculos } from '../servicios/vehiculoServicio.js';
import { calcularBloqueOperativo, detectarCrucesDelDia, extraerFechaClave } from '../utilidades/agendaOperativa.js';

const UMBRAL_EVENTO_GRANDE = 100;
const CATALOGO_ESTADOS = {
  COTIZADO: { etiqueta: 'Cotizado', bg: '#f1f5f9', color: '#475569' },
  CONFIRMADO: { etiqueta: 'Confirmado', bg: '#dcfce7', color: '#166534' },
  EN_PREPARACION: { etiqueta: 'En preparación', bg: '#fef3c7', color: '#92400e' },
  EN_EJECUCION: { etiqueta: 'En ejecución', bg: '#dbeafe', color: '#1e40af' },
  FINALIZADO: { etiqueta: 'Finalizado', bg: '#f3e8ff', color: '#6b21a8' },
};

const obtenerDatosEstado = (evento) => {
  const raw = evento.estadoCotizacion || evento.estado || evento.estadoEvento || evento.etapa || 'COTIZADO';
  const clave = String(raw)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_');

  return CATALOGO_ESTADOS[clave] || { etiqueta: raw, bg: '#e2e8f0', color: '#334155' };
};

const formatearFechaLegible = (fechaClave) => {
  if (!fechaClave || !/^\d{4}-\d{2}-\d{2}$/.test(fechaClave)) return fechaClave || '';
  const [anio, mes, dia] = fechaClave.split('-');
  return `${dia}/${mes}/${anio}`;
};

const obtenerSesionUsuario = (usuarioProp) => {
  try {
    const usuarioRaw = localStorage.getItem('usuario');
    let usuario = usuarioProp || (usuarioRaw ? JSON.parse(usuarioRaw) : null);

    const token = localStorage.getItem('token');
    if (!usuario && token) {
      const payloadBase64 = token.split('.')[1];
      if (payloadBase64) {
        usuario = JSON.parse(atob(payloadBase64));
      }
    }

    if (!usuario) return { rol: 'INTERNO', nombre: '', rut: '' };

    let rolDetectado = 'INTERNO';
    const rolTexto = (usuario.rol || usuario.tipo || '').toUpperCase();

    if (rolTexto === 'CLIENTE' || usuario.cliente) {
      rolDetectado = 'CLIENTE';
    } else if (rolTexto === 'PERSONAL_EVENTUAL' || usuario.personalEventual) {
      rolDetectado = 'PERSONAL_EVENTUAL';
    } else if (
      rolTexto === 'GERENTE_GENERAL' ||
      rolTexto === 'PERSONAL_OPERACIONES' ||
      usuario.gerenteGeneral ||
      usuario.personalOperaciones
    ) {
      rolDetectado = 'INTERNO';
    }

    return {
      rol: rolDetectado,
      nombre: (usuario.nombre || '').toLowerCase().trim(),
      rut: (usuario.rut || '').toLowerCase().trim(),
    };
  } catch {
    return { rol: 'INTERNO', nombre: '', rut: '' };
  }
};

export default function HorarioCompartidoPagina({ usuario } = {}) {
  const [eventos, setEventos] = useState([]);
  const [recursos, setRecursos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [errorApi, setErrorApi] = useState(false);
  const [errorRecursos, setErrorRecursos] = useState('');
  const [cargandoRecursos, setCargandoRecursos] = useState(false);
  const [vehiculos, setVehiculos] = useState([]);
  const [errorVehiculos, setErrorVehiculos] = useState('');
  const [cargandoVehiculos, setCargandoVehiculos] = useState(false);

  const [fechaActual, setFechaActual] = useState(new Date());
  const [diaSeleccionado, setDiaSeleccionado] = useState(null);
  const [avisoCliente, setAvisoCliente] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const cargandoEventosInicial = useRef(true);

  const sesion = obtenerSesionUsuario(usuario);
  const esCliente = sesion.rol === 'CLIENTE';
  const esPersonalEventual = sesion.rol === 'PERSONAL_EVENTUAL';
  const esEquipoInterno = sesion.rol === 'INTERNO';

  useEffect(() => {
    if (!esEquipoInterno) return undefined;

    let activo = true;
    const cargarVehiculos = async () => {
      try {
        setCargandoVehiculos(true);
        const respuesta = await obtenerVehiculos();
        if (!respuesta.exito) {
          throw new Error(respuesta.mensaje || 'No se pudo cargar la disponibilidad de vehículos.');
        }
        if (activo) {
          setVehiculos(Array.isArray(respuesta.datos) ? respuesta.datos : []);
          setErrorVehiculos('');
        }
      } catch (error) {
        if (activo) setErrorVehiculos(error.message || 'No se pudo cargar la disponibilidad de vehículos.');
      } finally {
        if (activo) setCargandoVehiculos(false);
      }
    };

    cargarVehiculos();
    const intervalo = window.setInterval(cargarVehiculos, 30000);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, [esEquipoInterno]);

  useEffect(() => {
    let activo = true;
    const cargarDatos = async () => {
      try {
        const respuesta = await obtenerPlanesEspecificosServicio();
        const lista = respuesta.datos || respuesta;
        if (activo) {
          setErrorApi(false);
          setEventos(Array.isArray(lista) ? lista : []);
        }
      } catch (err) {
        console.warn('No se pudieron obtener los datos de la API:', err);
        if (activo) {
          setErrorApi(true);
          setEventos([]);
        }
      } finally {
        if (activo && cargandoEventosInicial.current) {
          setCargando(false);
          cargandoEventosInicial.current = false;
        }
      }
    };

    setCargando(true);
    cargarDatos();
    const intervalo = window.setInterval(cargarDatos, 30000);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, []);

  useEffect(() => {
    if (!esEquipoInterno || !diaSeleccionado?.fecha) return;

    let activo = true;
    const cargarRecursos = async () => {
      try {
        setErrorRecursos('');
        const respuesta = await obtenerRecursosHorarioServicio(diaSeleccionado.fecha);
        if (activo) setRecursos(Array.isArray(respuesta) ? respuesta : []);
      } catch (error) {
        if (activo) {
          setErrorRecursos(error.message || 'No se pudo cargar la disponibilidad de recursos.');
          setRecursos([]);
        }
      } finally {
        if (activo) setCargandoRecursos(false);
      }
    };

    setCargandoRecursos(true);
    cargarRecursos();
    const intervalo = window.setInterval(cargarRecursos, 30000);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, [esEquipoInterno, diaSeleccionado?.fecha]);

  const mesAnterior = () => {
    setFechaActual(new Date(fechaActual.getFullYear(), fechaActual.getMonth() - 1, 1));
    setDiaSeleccionado(null);
    setAvisoCliente('');
  };

  const mesSiguiente = () => {
    setFechaActual(new Date(fechaActual.getFullYear(), fechaActual.getMonth() + 1, 1));
    setDiaSeleccionado(null);
    setAvisoCliente('');
  };

  const irAHoy = () => {
    const ahora = new Date();
    setFechaActual(new Date(ahora.getFullYear(), ahora.getMonth(), 1));
    setDiaSeleccionado(null);
    setAvisoCliente('');
  };

  const eventosVisibles = Array.isArray(eventos)
    ? eventos.filter((ev) => {
        if (esPersonalEventual) {
            if (!ev.asignacion) {
              const personalTexto = (ev.personal || '').toLowerCase();
              const rutAsignado = (ev.rutPersonal || ev.personalRut || '').toLowerCase();
              const coincidePersonal =
                (!sesion.nombre && !sesion.rut) ||
                (sesion.nombre && personalTexto.includes(sesion.nombre)) ||
                (sesion.rut && rutAsignado === sesion.rut);
              if (!coincidePersonal) return false;
            }
          }

        if (esEquipoInterno && filtroEstado !== 'TODOS') {
          const raw = ev.estadoCotizacion || ev.estado || ev.estadoEvento || ev.etapa || 'COTIZADO';
          const claveEstado = String(raw)
            .toUpperCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, '_');
          if (claveEstado !== filtroEstado) return false;
        }

        return true;
      })
    : [];

  const hoy = new Date();
  const claveHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;

  const ano = fechaActual.getFullYear();
  const mes = fechaActual.getMonth();
  const estaEnMesActual = ano === hoy.getFullYear() && mes === hoy.getMonth();

  const primerDiaMes = new Date(ano, mes, 1).getDay();
  const diaInicioSemana = primerDiaMes === 0 ? 6 : primerDiaMes - 1;
  const diasEnMes = new Date(ano, mes + 1, 0).getDate();

  const eventosPorFecha = {};
  eventosVisibles.forEach((ev) => {
    const fechas = Array.isArray(ev.fechasBloqueadas) && ev.fechasBloqueadas.length
      ? ev.fechasBloqueadas
      : [extraerFechaClave(ev.fecha)];
    fechas.filter(Boolean).forEach((fechaClave) => {
      if (!eventosPorFecha[fechaClave]) {
        eventosPorFecha[fechaClave] = [];
      }
      eventosPorFecha[fechaClave].push({ ...ev, fechaCalendario: fechaClave });
    });
  });

  const nombresMeses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  const calcularPorcentajeAforo = (asistentes, maximo) => {
    if (!maximo || maximo <= 0) return null;
    const pct = Math.round(((asistentes || 0) / maximo) * 100);
    return pct > 100 ? 100 : pct;
  };

  const analizarDiaOperativo = (eventosDelDia) => {
    if (!eventosDelDia || eventosDelDia.length === 0) {
      return {
        eventosEnriquecidos: [],
        cruces: [],
        alertasCapacidad: [],
        hayConflicto: false,
        resumenCapacidad: 'Libre',
        espaciosReservados: [],
        vehiculosComprometidos: 0,
        vehiculosDisponibles: 0,
      };
    }

    const conBloques = eventosDelDia.map((ev) => {
      const capacidad = ev.numPersonas || ev.capacidadMaxima || ev.aforoMaximo || 0;
      const esGrande = capacidad >= UMBRAL_EVENTO_GRANDE;
      return {
        ...ev,
        bloque: calcularBloqueOperativo(ev),
        esGrande,
        infoEstado: obtenerDatosEstado(ev),
      };
    });

    const cruces = [];
    for (const { a, b, personalRepetido } of detectarCrucesDelDia(conBloques)) {
      cruces.push(
        `Cruce operativo entre "${a.descripcion || 'Evento 1'}" (${a.bloque.textoBloqueo}) y "${b.descripcion || 'Evento 2'}" (${b.bloque.textoBloqueo}).`
      );
      if (personalRepetido.length) {
        cruces.push(
          `Personal duplicado en horario solapado: ${personalRepetido.join(', ')} asignado simult?neamente a "${a.descripcion || 'Evento 1'}" y "${b.descripcion || 'Evento 2'}".`
        );
      }
    }

    const alertasCapacidad = [];
    const cantGrandes = conBloques.filter((e) => e.esGrande).length;
    const totalEventos = conBloques.length;

    if (cantGrandes > 1) {
      alertasCapacidad.push(`Capacidad excedida: hay ${cantGrandes} eventos grandes el mismo día (máximo 1).`);
    } else if (cantGrandes === 1 && totalEventos > 1) {
      alertasCapacidad.push('Capacidad excedida: un evento grande ocupa la jornada completa y no admite eventos simultáneos.');
    } else if (totalEventos > 2) {
      alertasCapacidad.push(`Capacidad excedida: hay ${totalEventos} eventos pequeños agendados (máximo 2 por día).`);
    }

    const espaciosReservados = [
      ...new Set(
        conBloques
          .map((ev) => (ev.lugar || '').trim())
          .filter((lugar) => lugar.length > 0 && lugar.toLowerCase() !== 'no especificado')
      ),
    ];

    const resumenCapacidad =
      cantGrandes >= 1
        ? `${totalEventos} evento (Jornada completa)`
        : `${totalEventos}/2 eventos pequeños`;

    return {
      eventosEnriquecidos: conBloques,
      cruces,
      alertasCapacidad,
      hayConflicto: cruces.length > 0 || alertasCapacidad.length > 0,
      resumenCapacidad,
      espaciosReservados,
      vehiculosComprometidos: 0,
      vehiculosDisponibles: 0,
    };
  };

  const manejarClicDia = (fechaClave, tieneOcupacion, analisis) => {
    if (esCliente) {
      const fechaTexto = formatearFechaLegible(fechaClave);
      if (fechaClave < claveHoy) {
        setAvisoCliente(`El día ${fechaTexto} ya pasó y no está disponible para agendar.`);
        return;
      }

      const eventosPropios = (eventosPorFecha[fechaClave] || []).filter((evento) => evento.esPropio);
      setAvisoCliente(
        eventosPropios.length > 0
          ? `El día ${fechaTexto} corresponde a uno de tus eventos.`
          : tieneOcupacion
          ? `El día ${fechaTexto} ya se encuentra reservado. Selecciona una fecha marcada como Disponible.`
          : `El día ${fechaTexto} está disponible para agendar tu evento.`
      );
      if (eventosPropios.length > 0) {
        setDiaSeleccionado({
          fecha: fechaClave,
          analisis: analizarDiaOperativo(eventosPropios)
        });
      } else {
        setDiaSeleccionado(null);
      }
      return;
    }

    if (esEquipoInterno || tieneOcupacion) {
      setDiaSeleccionado({ fecha: fechaClave, analisis });
    }
  };

  const prefijoMesActual = `${ano}-${String(mes + 1).padStart(2, '0')}`;
  const eventosDelMesOrdenados = eventosVisibles
    .map((ev) => ({
      ...ev,
      fechaClave: extraerFechaClave(ev.fecha),
      bloque: calcularBloqueOperativo(ev),
      infoEstado: obtenerDatosEstado(ev),
    }))
    .filter((ev) => ev.fechaClave && ev.fechaClave.startsWith(prefijoMesActual))
    .sort((a, b) => {
      if (a.fechaClave !== b.fechaClave) {
        return a.fechaClave.localeCompare(b.fechaClave);
      }
      return a.bloque.inicioBase.getTime() - b.bloque.inicioBase.getTime();
    });

  const reservasVehiculosDia = diaSeleccionado
    ? vehiculos.flatMap((vehiculo) =>
        (vehiculo.reservas || [])
          .filter((reserva) =>
            reserva.estado === 'RESERVADO' &&
            (reserva.planEspecifico?.fechasBloqueadas?.includes(diaSeleccionado.fecha) ||
              extraerFechaClave(reserva.planEspecifico?.fecha || reserva.fechaReserva) === diaSeleccionado.fecha)
          )
          .map((reserva) => ({ ...reserva, patente: vehiculo.patente }))
      )
    : [];
  const patentesReservadasDia = new Set(reservasVehiculosDia.map((reserva) => reserva.patente));
  const vehiculosDisponiblesDia = vehiculos.filter(
    (vehiculo) => !vehiculo.enMantencion && !patentesReservadasDia.has(vehiculo.patente)
  ).length;
  const vehiculosEnMantencion = vehiculos.filter((vehiculo) => vehiculo.enMantencion).length;

  const fechasReservadasMes = [...new Set(eventosDelMesOrdenados.map((ev) => ev.fechaClave))];

  const itemsLeyenda = esCliente
    ? [
        { etiqueta: 'Disponible', bg: '#f0fdf4', border: '#bbf7d0' },
        { etiqueta: 'Reservado', bg: '#fde8e8', border: '#f87171' },
        { etiqueta: 'Fecha pasada', bg: '#f1f5f9', border: '#cbd5e1' },
        { etiqueta: 'Día actual', bg: '#523354', border: '#523354' },
      ]
    : esPersonalEventual
    ? [
        { etiqueta: 'Sin asignación', bg: '#f8fafc', border: '#e2e8f0' },
        { etiqueta: 'Evento asignado', bg: '#fde8e8', border: '#f87171' },
        { etiqueta: 'Día actual', bg: '#523354', border: '#523354' },
      ]
    : [
        { etiqueta: 'Sin eventos', bg: '#f8fafc', border: '#e2e8f0' },
        { etiqueta: 'Ocupado sin conflictos', bg: '#fde8e8', border: '#f87171' },
        { etiqueta: 'Conflicto operativo o capacidad', bg: '#fee2e2', border: '#dc2626' },
        { etiqueta: 'Día actual', bg: '#523354', border: '#523354' },
      ];

  return (
    <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 style={{ color: '#523354', margin: 0, fontSize: '1.8rem' }}>Horario Compartido</h1>
            <span style={{
              fontSize: '0.75rem',
              padding: '3px 10px',
              borderRadius: '12px',
              fontWeight: 'bold',
              backgroundColor: esCliente ? '#e0f2fe' : esPersonalEventual ? '#fef3c7' : '#f3e8ff',
              color: esCliente ? '#0369a1' : esPersonalEventual ? '#92400e' : '#6b21a8'
            }}>
              {esCliente ? 'Vista Cliente' : esPersonalEventual ? 'Mis Eventos Asignados' : 'Vista Operativa'}
            </span>
          </div>
          <p style={{ color: '#666', margin: '4px 0 0 0', fontSize: '0.9rem' }}>
            {esCliente
              ? 'Consulta qué fechas están disponibles u ocupadas para tu próximo evento.'
              : esPersonalEventual
              ? 'Revisa las fechas, horarios y ubicaciones de los eventos donde estás asignado.'
              : 'Consulta la ocupación, bloques operativos (±3h), estado de eventos y disponibilidad de flota.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {cargando && <span style={{ fontSize: '0.85rem', color: '#734b75', fontWeight: 'bold' }}>Cargando ocupación...</span>}
          {esEquipoInterno && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <label htmlFor="filtro-estado-evento" style={{ fontSize: '0.82rem', fontWeight: '600', color: '#475569' }}>
                Etapa:
              </label>
              <select
                id="filtro-estado-evento"
                value={filtroEstado}
                onChange={(e) => {
                  setFiltroEstado(e.target.value);
                  setDiaSeleccionado(null);
                }}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.82rem',
                  color: '#334155',
                  backgroundColor: '#fff',
                  cursor: 'pointer'
                }}
              >
                <option value="TODOS">Todas las etapas</option>
                <option value="COTIZADO">Cotizado</option>
                <option value="CONFIRMADO">Confirmado</option>
                <option value="EN_PREPARACION">En preparación</option>
                <option value="EN_EJECUCION">En ejecución</option>
                <option value="FINALIZADO">Finalizado</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {esCliente && avisoCliente && (
        <div style={{
          backgroundColor: '#f0f9ff',
          color: '#0c4a6e',
          border: '1px solid #bae6fd',
          padding: '0.75rem 1rem',
          borderRadius: '8px',
          marginBottom: '1rem',
          fontSize: '0.85rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span>{avisoCliente}</span>
          <button
            type="button"
            onClick={() => setAvisoCliente('')}
            style={{ background: 'none', border: 'none', color: '#0369a1', fontWeight: 'bold', cursor: 'pointer' }}
          >
            Cerrar
          </button>
        </div>
      )}

      {errorApi && (
        <div style={{ backgroundColor: '#fff3cd', color: '#856404', border: '1px solid #ffeeba', padding: '0.8rem 1rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.85rem' }}>
          Conexión en modo sin datos: No se pudo sincronizar la lista de eventos desde la API.
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', backgroundColor: '#fff', padding: '12px 20px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', flexWrap: 'wrap', gap: '8px' }}>
        <button type="button" onClick={mesAnterior} style={btnNavStyle}>&lt; Mes Anterior</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <h2 style={{ margin: 0, color: '#523354', fontSize: '1.2rem' }}>
            {nombresMeses[mes]} {ano}
          </h2>
          <button
            type="button"
            onClick={irAHoy}
            disabled={estaEnMesActual}
            style={{
              backgroundColor: estaEnMesActual ? '#f1f5f9' : '#f3e8ff',
              color: estaEnMesActual ? '#94a3b8' : '#523354',
              border: estaEnMesActual ? '1px solid #e2e8f0' : '1px solid #d8b4fe',
              padding: '5px 12px',
              borderRadius: '8px',
              cursor: estaEnMesActual ? 'default' : 'pointer',
              fontWeight: 'bold',
              fontSize: '0.8rem'
            }}
          >
            Hoy
          </button>
        </div>
        <button type="button" onClick={mesSiguiente} style={btnNavStyle}>Mes Siguiente &gt;</button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', marginBottom: '0.75rem', padding: '8px 14px', backgroundColor: '#fff', borderRadius: '10px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)', fontSize: '0.8rem', color: '#475569' }}>
        <span style={{ fontWeight: '600', color: '#334155' }}>Referencias:</span>
        {itemsLeyenda.map((item) => (
          <div key={item.etiqueta} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{
              display: 'inline-block',
              width: '14px',
              height: '14px',
              borderRadius: '4px',
              backgroundColor: item.bg,
              border: `1.5px solid ${item.border}`
            }} />
            <span>{item.etiqueta}</span>
          </div>
        ))}
      </div>

      <div style={{ backgroundColor: '#fff', borderRadius: '16px', padding: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', fontWeight: 'bold', color: '#734b75', paddingBottom: '10px', borderBottom: '1px solid #eee' }}>
          {diasSemana.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px', marginTop: '10px' }}>
          {Array.from({ length: diaInicioSemana }).map((_, i) => (
            <div key={`vacio-${i}`} style={{ height: '95px', backgroundColor: '#f9fafb', borderRadius: '8px' }} />
          ))}

          {Array.from({ length: diasEnMes }).map((_, i) => {
            const numeroDia = i + 1;
            const mesStr = String(mes + 1).padStart(2, '0');
            const diaStr = String(numeroDia).padStart(2, '0');
            const fechaClave = `${ano}-${mesStr}-${diaStr}`;
            const esHoy = fechaClave === claveHoy;
            const esPasado = fechaClave < claveHoy;

            const listaEventosDia = eventosPorFecha[fechaClave] || [];
            const tieneOcupacion = listaEventosDia.length > 0;
            const analisis = analizarDiaOperativo(listaEventosDia);
            const esSeleccionado = diaSeleccionado?.fecha === fechaClave;
            const mostrarAlertaConflicto = esEquipoInterno && analisis.hayConflicto;

            return (
              <div
                key={numeroDia}
                onClick={() => manejarClicDia(fechaClave, tieneOcupacion, analisis)}
                style={{
                  height: '95px',
                  borderRadius: '10px',
                  padding: '6px',
                  boxSizing: 'border-box',
                  backgroundColor: mostrarAlertaConflicto
                    ? '#fee2e2'
                    : esCliente && esPasado
                    ? '#f1f5f9'
                    : tieneOcupacion
                    ? '#fde8e8'
                    : esCliente
                    ? '#f0fdf4'
                    : '#f8fafc',
                  border: esSeleccionado
                    ? '2px solid #b3261e'
                    : mostrarAlertaConflicto
                    ? '2px solid #dc2626'
                    : esCliente && esPasado
                    ? '1px solid #cbd5e1'
                    : tieneOcupacion
                    ? '1px solid #f87171'
                    : esCliente
                    ? '1px solid #bbf7d0'
                    : '1px solid #e2e8f0',
                  outline: esHoy ? '2px solid #523354' : 'none',
                  outlineOffset: '1px',
                  cursor: tieneOcupacion || (esCliente && !esPasado) ? 'pointer' : 'default',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{
                    fontWeight: 'bold',
                    fontSize: '0.85rem',
                    width: esHoy ? '24px' : 'auto',
                    height: esHoy ? '24px' : 'auto',
                    borderRadius: esHoy ? '50%' : '0',
                    backgroundColor: esHoy ? '#523354' : 'transparent',
                    color: esHoy
                      ? '#ffffff'
                      : esCliente && esPasado
                      ? '#64748b'
                      : tieneOcupacion
                      ? '#991b1b'
                      : esCliente
                      ? '#166534'
                      : '#334155',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {numeroDia}
                  </span>

                  {tieneOcupacion ? (
                    <span style={{
                      fontSize: '10px',
                      backgroundColor: esCliente && esPasado
                        ? '#64748b'
                        : mostrarAlertaConflicto ? '#b91c1c' : '#ef4444',
                      color: '#fff',
                      borderRadius: '10px',
                      padding: '1px 6px',
                      fontWeight: 'bold'
                    }}>
                      {esCliente && esPasado
                        ? 'Pasado'
                        : mostrarAlertaConflicto
                        ? 'Conflicto'
                        : esPersonalEventual
                        ? 'Asignado'
                        : 'Ocupado'}
                    </span>
                  ) : (
                    esCliente && (
                      <span style={{
                        fontSize: '10px',
                        backgroundColor: esPasado ? '#94a3b8' : '#22c55e',
                        color: '#fff',
                        borderRadius: '10px',
                        padding: '1px 6px',
                        fontWeight: 'bold'
                      }}>
                        {esPasado ? '-----' : 'Disponible'}
                      </span>
                    )
                  )}
                </div>

                {tieneOcupacion && !esCliente && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ fontSize: '11px', color: '#991b1b', fontWeight: '600' }}>
                      {listaEventosDia.length} {listaEventosDia.length === 1 ? 'evento' : 'eventos'}
                    </div>
                    {esEquipoInterno && (
                      <div style={{ fontSize: '10px', color: '#7f1d1d', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {analisis.resumenCapacidad}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ marginTop: '1.25rem', backgroundColor: '#fff', borderRadius: '16px', padding: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
          <h3 style={{ margin: 0, color: '#523354', fontSize: '1.05rem' }}>
            {esCliente
              ? `Fechas reservadas en ${nombresMeses[mes]} ${ano}`
              : `Compromisos de ${nombresMeses[mes]} ${ano}`}
          </h3>
          <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>
            {esCliente
              ? `${fechasReservadasMes.length} ${fechasReservadasMes.length === 1 ? 'fecha ocupada' : 'fechas ocupadas'}`
              : `${eventosDelMesOrdenados.length} ${eventosDelMesOrdenados.length === 1 ? 'evento' : 'eventos'}`}
          </span>
        </div>

        {esCliente ? (
          fechasReservadasMes.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.88rem', color: '#64748b' }}>
              Todas las fechas de este mes se encuentran disponibles.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {fechasReservadasMes.map((fechaRes) => (
                <span
                  key={fechaRes}
                  style={{
                    backgroundColor: '#fef2f2',
                    color: '#991b1b',
                    border: '1px solid #fecaca',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: '600'
                  }}
                >
                  {formatearFechaLegible(fechaRes)} - Reservado
                </span>
              ))}
            </div>
          )
        ) : eventosDelMesOrdenados.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#64748b' }}>
            {esPersonalEventual
              ? 'No tienes eventos asignados durante este mes.'
              : 'No hay eventos registrados para el filtro seleccionado en este mes.'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {eventosDelMesOrdenados.map((ev, idx) => {
              const listaDia = eventosPorFecha[ev.fechaClave] || [];
              const analisisDia = analizarDiaOperativo(listaDia);
              const tieneConflictoDia = esEquipoInterno && analisisDia.hayConflicto;

              return (
                <div
                  key={ev.idPE || ev.id || `${ev.fechaClave}-${idx}`}
                  onClick={() => setDiaSeleccionado({ fecha: ev.fechaClave, analisis: analisisDia })}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#f8fafc',
                    border: tieneConflictoDia ? '1px solid #fca5a5' : '1px solid #e2e8f0',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <span style={{
                      backgroundColor: ev.fechaClave === claveHoy ? '#523354' : '#f3e8ff',
                      color: ev.fechaClave === claveHoy ? '#fff' : '#523354',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      fontWeight: 'bold',
                      fontSize: '0.82rem'
                    }}>
                      {formatearFechaLegible(ev.fechaClave)}
                    </span>
                    <div>
                      <div style={{ fontWeight: 'bold', color: '#1e293b', fontSize: '0.92rem' }}>
                        {ev.descripcion || `Evento #${ev.idPE || ev.id}`}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                        Horario: {ev.bloque.textoEvento} | Lugar: {ev.lugar || 'No especificado'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {tieneConflictoDia && (
                      <span style={{
                        fontSize: '11px',
                        padding: '2px 8px',
                        borderRadius: '10px',
                        fontWeight: 'bold',
                        backgroundColor: '#fee2e2',
                        color: '#b91c1c'
                      }}>
                        Conflicto en jornada
                      </span>
                    )}
                    <span style={{
                      fontSize: '11px',
                      padding: '3px 10px',
                      borderRadius: '10px',
                      fontWeight: 'bold',
                      backgroundColor: ev.infoEstado.bg,
                      color: ev.infoEstado.color
                    }}>
                      {ev.infoEstado.etiqueta}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {diaSeleccionado && (!esCliente || diaSeleccionado.analisis.eventosEnriquecidos.length > 0) && (
        <div style={styles.modalOverlay} onClick={() => setDiaSeleccionado(null)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, color: '#0f172a' }}>
                {esCliente ? 'Datos de tu evento' : `Eventos del ${formatearFechaLegible(diaSeleccionado.fecha)}`}
              </h3>
              {esEquipoInterno && (
                <span style={{ fontSize: '0.8rem', backgroundColor: '#f1f5f9', color: '#475569', padding: '3px 8px', borderRadius: '6px', fontWeight: '600' }}>
                  {diaSeleccionado.analisis.resumenCapacidad}
                </span>
              )}
            </div>

            {esEquipoInterno && (
              <div style={{
                marginTop: '12px',
                padding: '10px 12px',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '0.82rem',
                color: '#334155',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px'
              }}>
                <div>
                  <strong>Espacios reservados:</strong>{' '}
                  {diaSeleccionado.analisis.espaciosReservados.length > 0
                    ? diaSeleccionado.analisis.espaciosReservados.join(', ')
                    : 'Sin recintos especificados'}
                </div>
              </div>
            )}

            {esEquipoInterno && (
              <section style={{
                marginTop: '12px',
                padding: '10px 12px',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '0.82rem',
                color: '#334155'
              }}>
                <h4 style={{ margin: '0 0 8px', color: '#334155' }}>Disponibilidad actual de recursos</h4>
                {cargandoRecursos ? (
                  <p style={{ margin: 0 }}>Cargando inventario y mantenciones...</p>
                ) : errorRecursos ? (
                  <p role="alert" style={{ margin: 0, color: '#b91c1c' }}>{errorRecursos}</p>
                ) : recursos.length === 0 ? (
                  <p style={{ margin: 0 }}>No hay recursos de inventario registrados.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {recursos.map((recurso) => (
                      <div key={recurso.id} style={{ padding: '8px', backgroundColor: '#fff', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <strong>{recurso.producto}{recurso.marca ? ` - ${recurso.marca}` : ''}</strong>
                          <span>{recurso.disponibleParaFecha} disponibles para la fecha</span>
                        </div>
                        <div style={{ color: '#64748b', marginTop: '2px' }}>
                          Ocupados: {recurso.ocupado} | En mantención: {recurso.mantencion}
                          {' | Reservados en eventos: '}{recurso.reservadoEnFecha}
                        </div>
                        {recurso.mantenciones?.map((mantencion) => (
                          <div key={mantencion.id} style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #cbd5e1' }}>
                            <strong>Mantención:</strong> {mantencion.falla}
                            {mantencion.taller && ` · Taller: ${mantencion.taller}`}
                            {' · Retorno estimado: '}
                            {new Date(mantencion.fechaRetornoEstimada).toLocaleDateString('es-CL')}
                            {' · Costo registrado: '}
                            {`$${Number(mantencion.costoReparacion).toLocaleString('es-CL')}`}
                          </div>
                        ))}
                      </div>
                    ))}
                    <p style={{ margin: 0, color: '#64748b' }}>
                      La disponibilidad descuenta las asignaciones de eventos activos en la fecha seleccionada.
                    </p>
                  </div>
                )}
              </section>
            )}

            {esEquipoInterno && (
              <section style={{
                marginTop: '12px',
                padding: '10px 12px',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '0.82rem',
                color: '#334155'
              }}>
                <h4 style={{ margin: '0 0 8px', color: '#334155' }}>Disponibilidad de vehículos</h4>
                {cargandoVehiculos ? (
                  <p style={{ margin: 0 }}>Actualizando disponibilidad de flota...</p>
                ) : errorVehiculos ? (
                  <p role="alert" style={{ margin: 0, color: '#b91c1c' }}>{errorVehiculos}</p>
                ) : vehiculos.length === 0 ? (
                  <p style={{ margin: 0 }}>No hay vehículos registrados.</p>
                ) : (
                  <>
                    <p style={{ margin: '0 0 8px' }}>
                      Disponibles: {vehiculosDisponiblesDia} · Reservados: {patentesReservadasDia.size} · En mantención: {vehiculosEnMantencion}
                    </p>
                    {reservasVehiculosDia.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {reservasVehiculosDia.map((reserva) => (
                          <div key={reserva.id} style={{ padding: '7px 8px', backgroundColor: '#fff', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <strong>{reserva.patente}</strong>
                            {' · '}
                            {reserva.planEspecifico?.descripcion || `Evento #${reserva.planEspecificoId}`}
                            {reserva.conductor?.nombre ? ` · Conductor: ${reserva.conductor.nombre}` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {esEquipoInterno && diaSeleccionado.analisis.hayConflicto && (
              <div style={{
                backgroundColor: '#fdecea',
                border: '1px solid #c0392b',
                color: '#991b1b',
                padding: '10px 14px',
                borderRadius: '10px',
                marginTop: '12px',
                fontSize: '0.85rem'
              }}>
                <strong>Alerta de Coordinación Operativa:</strong>
                <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                  {[...diaSeleccionado.analisis.cruces, ...diaSeleccionado.analisis.alertasCapacidad].map((msg, idx) => (
                    <li key={idx} style={{ marginBottom: '2px' }}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '380px', overflowY: 'auto', margin: '1rem 0' }}>
              {diaSeleccionado.analisis.eventosEnriquecidos.map((ev, index) => {
                const max = ev.numPersonas || ev.capacidadMaxima || ev.aforoMaximo;
                const asis = ev.asistentesConfirmados ?? ev.personasConfirmadas ?? ev.asistentes ?? ev.asistentesEstimados ?? 0;
                const pct = calcularPorcentajeAforo(asis, max);

                return (
                  <div key={ev.idPE || ev.id || index} style={{ backgroundColor: '#f8fafc', borderRadius: '8px', padding: '12px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                      <h4 style={{ margin: 0, color: '#523354' }}>{ev.descripcion || `Evento #${ev.idPE || ev.id}`}</h4>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: '10px',
                          fontWeight: 'bold',
                          backgroundColor: ev.infoEstado.bg,
                          color: ev.infoEstado.color,
                          whiteSpace: 'nowrap'
                        }}>
                          {ev.infoEstado.etiqueta}
                        </span>
                        {esEquipoInterno && (
                          <span style={{
                            fontSize: '11px',
                            padding: '2px 8px',
                            borderRadius: '10px',
                            fontWeight: 'bold',
                            backgroundColor: ev.esGrande ? '#fef3c7' : '#e0f2fe',
                            color: ev.esGrande ? '#92400e' : '#075985',
                            whiteSpace: 'nowrap'
                          }}>
                            {ev.esGrande ? 'Evento Grande' : 'Evento Pequeño'}
                          </span>
                        )}
                      </div>
                    </div>

                    <p style={{ margin: '4px 0', fontSize: '0.9rem' }}><strong>Lugar:</strong> {ev.lugar || 'No especificado'}</p>
                    {esCliente ? (
                      <>
                        <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                          <strong>Estado de cotización:</strong> {ev.infoEstado.etiqueta}
                        </p>
                        <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                          <strong>Invitados:</strong> {ev.numPersonas}
                        </p>
                        <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                          <strong>Costo total:</strong> ${Number(ev.costoTotal || 0).toLocaleString('es-CL')}
                        </p>
                      </>
                    ) : (
                      <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                        <strong>Encargado/Personal:</strong> {ev.personal || 'Sin asignar'}
                      </p>
                    )}

                    <div style={{ marginTop: '8px', padding: '8px 10px', backgroundColor: '#faf5ff', borderRadius: '6px', border: '1px solid #e9d5ff' }}>
                      <p style={{ margin: '0 0 4px 0', fontSize: '0.85rem', color: '#3b0764' }}>
                        <strong>Horario del evento:</strong> {ev.bloque.textoEvento}
                      </p>
                      <p style={{ margin: 0, fontSize: '0.82rem', color: '#6b21a8' }}>
                        <strong>Bloqueo operativo (±3h traslado/montaje/desmontaje):</strong> {ev.bloque.textoBloqueo}
                      </p>
                    </div>

                    {esEquipoInterno && (
                      <div style={{ marginTop: '8px', padding: '8px', backgroundColor: '#fff', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                        <p style={{ margin: '0 0 4px 0', fontSize: '0.85rem', fontWeight: 'bold', color: '#334155' }}>Capacidad y Aforo</p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#475569' }}>
                          <span>Asistentes confirmados / Invitados:</span>
                          <strong>{max ? `${asis} / ${max} personas` : 'No especificado'}</strong>
                        </div>
                        {pct !== null && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed #cbd5e1', fontSize: '0.8rem' }}>
                            <span>Ocupación confirmada:</span>
                            <span style={{ backgroundColor: '#eff6ff', color: '#2563eb', padding: '1px 6px', borderRadius: '4px', fontWeight: 'bold' }}>{pct}%</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button style={styles.btnCerrar} onClick={() => setDiaSeleccionado(null)}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const btnNavStyle = {
  backgroundColor: '#734b75',
  color: '#fff',
  border: 'none',
  padding: '8px 14px',
  borderRadius: '8px',
  cursor: 'pointer',
  fontWeight: 'bold',
  fontSize: '0.85rem'
};

const styles = {
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    padding: '1.5rem',
    borderRadius: '12px',
    maxWidth: '540px',
    width: '90%',
    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
  },
  btnCerrar: {
    width: '100%',
    padding: '0.75rem',
    backgroundColor: '#734b75',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontWeight: '600',
    cursor: 'pointer',
  },
};
