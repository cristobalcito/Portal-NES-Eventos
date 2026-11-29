import React, { useState, useEffect } from 'react';
import { mostrarPago } from '../componentes/datosTransferencia';
import ConfirmacionPagina from '../componentes/ConfirmacionPagina';
import ModalPersonalEventual from '../componentes/ModalPersonalEventual';
import ModalWebpayComponente from '../componentes/modalWebpayComponente.jsx';
import { obtenerCurriculumServicio } from '../servicios/personalExternoServicio.js';
import { API_ROOT_URL as API_URL } from '../servicios/configuracionApi.js';

export default function PersonalPagina({ puedeEditarFicha = false }) {
  const [personal, setPersonal] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [ordenPersonal, setOrdenPersonal] = useState('nombre');
  const [ordenAscendente, setOrdenAscendente] = useState(true);
  const [personalSeleccionado, setPersonalSeleccionado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mostrarModal, setMostrarModal] = useState(false);
  const [personalAEliminar, setPersonalAEliminar] = useState(null);
  const [eliminandoPersonal, setEliminandoPersonal] = useState(false);

  // Estados modal asignacion
  const [mostrarModalAsignar, setMostrarModalAsignar] = useState(false);
  const [eventoSeleccionadoId, setEventoSeleccionadoId] = useState('');
  const [rolAsignadoInput, setRolAsignadoInput] = useState('Operativo');
  const [descripcionTrabajoInput, setDescripcionTrabajoInput] = useState('');
  const [sueldoAsignadoInput, setSueldoAsignadoInput] = useState('');
  const [guardandoAsignacion, setGuardandoAsignacion] = useState(false);
  const [mensajeExito, setMensajeExito] = useState('');
  const [alertaFlotante, setAlertaFlotante] = useState('');

  // Estados para pago individual de sueldo
  const [trabajadorAPagar, setTrabajadorAPagar] = useState(null);
  const [montoSueldoInput, setMontoSueldoInput] = useState('450000');

  // Estados para pago masivo ("Pagar a todos")
  const [modalPagoMasivoAbierto, setModalPagoMasivoAbierto] = useState(false);
  const [simularFechaHabilitada, setSimularFechaHabilitada] = useState(false);
  const [sueldosBaseMasivos, setSueldosBaseMasivos] = useState({});

  // Estado compartido para Webpay
  const [modalWebpayAbierto, setModalWebpayAbierto] = useState(false);
  const [configWebpay, setConfigWebpay] = useState({
    modo: 'INDIVIDUAL',
    monto: 0,
    concepto: ''
  });
  const [sueldosPagados, setSueldosPagados] = useState({});


  const mostrarErrorFlotante = (textoError) => {
    setAlertaFlotante(textoError);
  };

  // Validar si el usuario logueado es Gerente General o Jefe de Operaciones
  let puedePagarSueldos = false;
  try {
    const usuarioRaw = localStorage.getItem('usuario');
    if (usuarioRaw) {
      const usuario = JSON.parse(usuarioRaw);
      const rol = (usuario.rol || '').toUpperCase();
      const nombre = (usuario.nombre || '').toLowerCase();
      puedePagarSueldos =
        rol === 'GERENTE_GENERAL' ||
        rol === 'JEFE_OPERACIONES' ||
        rol === 'PERSONAL_OPERACIONES' ||
        nombre.includes('gerente') ||
        nombre.includes('jefe');
    }
  } catch (e) {
    console.error('Error al leer rol de sesión:', e);
  }

  // Verificar si hoy es principio (días 1-5) o fin de mes (últimos 5 días del mes)
  const verificarPeriodoPago = () => {
    const hoy = new Date();
    const diaActual = hoy.getDate();
    const ultimoDiaMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();

    const esPrincipioDeMes = diaActual >= 1 && diaActual <= 5;
    const esFinDeMes = diaActual >= ultimoDiaMes - 4;

    return {
      habilitado: esPrincipioDeMes || esFinDeMes || simularFechaHabilitada,
      diaActual,
      ultimoDiaMes,
      fechaTexto: hoy.toLocaleDateString('es-CL')
    };
  };

  const obtenerRut = (p) => {
    if (!p) return 'No especificado';
    return (
      p.rut ||
      p.Rut ||
      p.RUT ||
      p.rutPersona ||
      p.usuario?.rut ||
      p.usuario?.Rut ||
      'No especificado'
    );
  };

  const obtenerNombre = (p) => {
    if (!p) return 'Sin nombre';
    return p.nombre || p.Nombre || p.usuario?.nombre || 'Sin nombre';
  };

  const obtenerRol = (p) => {
    if (!p) return 'No especificado';
    return (
      p.rol ||
      p.Rol ||
      p.ROL ||
      p.tipoPersona ||
      p.usuario?.rol ||
      'No especificado'
    );
  };

  // Calcular en cuántos eventos participó un trabajador
  const contarEventosParticipados = (trabajador) => {
    if (!trabajador) return 0;

    if (Array.isArray(trabajador.eventos)) return trabajador.eventos.length;
    if (Array.isArray(trabajador.asignaciones)) return trabajador.asignaciones.length;

    const nombreTrabajador = obtenerNombre(trabajador).toLowerCase().trim();
    const rutTrabajador = obtenerRut(trabajador).toLowerCase().trim();

    if (!Array.isArray(eventos) || eventos.length === 0) return 0;

    return eventos.filter((ev) => {
      const campoPersonal = (ev.personal || '').toLowerCase();
      const coincideTexto =
        (nombreTrabajador && nombreTrabajador !== 'sin nombre' && campoPersonal.includes(nombreTrabajador)) ||
        (rutTrabajador && rutTrabajador !== 'no especificado' && campoPersonal.includes(rutTrabajador));

      const coincideLista =
        Array.isArray(ev.trabajadores) &&
        ev.trabajadores.some((t) => (t.rut || t).toString().toLowerCase() === rutTrabajador);

      return coincideTexto || coincideLista;
    }).length;
  };

  // Calcular sueldo base + bono del 3% por cada evento participado
  const calcularLiquidacion = (trabajador, sueldoBaseRaw) => {
    const sueldoBase = Math.max(0, Number(sueldoBaseRaw) || 0);
    const cantEventos = contarEventosParticipados(trabajador);
    const porcentajeBono = cantEventos * 3;
    const montoBono = Math.round(sueldoBase * (porcentajeBono / 100));
    const totalAPagar = sueldoBase + montoBono;

    return {
      sueldoBase,
      cantEventos,
      porcentajeBono,
      montoBono,
      totalAPagar
    };
  };

  const cargarPersonal = () => {
    setCargando(true);
    setError('');
    const opciones = {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
      },
    };
    fetch(`${API_URL}/api/personal-externo`, opciones)
      .then((respuesta) => {
        if (respuesta.status === 401 || respuesta.status === 403) {
          return fetch(`${API_URL}/api/personal`, opciones);
        }
        return respuesta;
      })
      .then(async (respuesta) => {
        const datos = await respuesta.json();
        if (!respuesta.ok) {
          throw new Error(datos.mensaje || datos.error || 'No se pudo cargar el personal.');
        }
        return Array.isArray(datos) ? datos : (datos.datos || []);
      })
      .then((datos) => {
        setPersonal(datos);
        setPersonalSeleccionado((actual) => datos.find((p) => p.rut === actual?.rut) ?? datos[0] ?? null);
      })
      .catch((errorCarga) => {
        console.error('Error al cargar personal:', errorCarga);
        setError(errorCarga.message);
        setPersonal([]);
      })
      .finally(() => setCargando(false));
  };

  const cargarEventos = () => {
    fetch(`${API_URL}/api/eventos`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
      },
    })
      .then(async (res) => {
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? data : (data.datos || []);
      })
      .then((lista) => setEventos(lista))
      .catch(() => setEventos([]));
  };

  useEffect(() => {
    cargarPersonal();
    cargarEventos();
  }, []);

  const personalFiltrado = personal.filter((p) => {
    const termino = busqueda.toLowerCase().trim();
    const nombre = obtenerNombre(p).toLowerCase();
    const rol = obtenerRol(p).toLowerCase();
    const rut = obtenerRut(p).toLowerCase();

    return nombre.includes(termino) || rol.includes(termino) || rut.includes(termino);
  });

  const personalOrdenado = [...personalFiltrado].sort((a, b) => {
    const compararNombre = obtenerNombre(a).localeCompare(obtenerNombre(b), 'es', { sensitivity: 'base' });
    const comparacion = ordenPersonal === 'rendimiento'
      ? contarEventosParticipados(a) - contarEventosParticipados(b) || compararNombre
      : compararNombre;
    return ordenAscendente ? comparacion : -comparacion;
  });

  const handleEditar = (p) => {
    setAlertaFlotante('');
    setPersonalSeleccionado(p);
    setMostrarModal(true);
  };

  const handleAbrirAsignar = (p) => {
    setAlertaFlotante('');
    setPersonalSeleccionado(p);
    setRolAsignadoInput(p.rol || 'Operativo');
    setDescripcionTrabajoInput('');
    setSueldoAsignadoInput('');
    setEventoSeleccionadoId('');
    setMostrarModalAsignar(true);
  };

  // --- PAGO INDIVIDUAL ---
  const handleAbrirPagoSueldo = (p) => {
    if (!puedePagarSueldos) {
      mostrarErrorFlotante('Acceso denegado: Solo el Gerente General o el Jefe de Operaciones pueden pagar sueldos.');
      return;
    }
    setAlertaFlotante('');
    setPersonalSeleccionado(p);
    setTrabajadorAPagar(p);
    setMontoSueldoInput('450000');
  };

  const handleConfirmarMontoIndividualYWebpay = (e) => {
    e.preventDefault();
    if (!trabajadorAPagar) return;

    const liq = calcularLiquidacion(trabajadorAPagar, montoSueldoInput);
    if (liq.totalAPagar <= 0) {
      mostrarErrorFlotante('Ingresa un monto de sueldo válido mayor a $0.');
      return;
    }

    setAlertaFlotante('');
    setConfigWebpay({
      modo: 'INDIVIDUAL',
      monto: liq.totalAPagar,
      concepto: `Sueldo + Bono (${liq.cantEventos} ev.) - ${obtenerNombre(trabajadorAPagar)}`
    });
    setModalWebpayAbierto(true);
  };

  // --- PAGO MASIVO ("PAGAR A TODOS") ---
  const handleAbrirPagoMasivo = () => {
    if (!puedePagarSueldos) {
      mostrarErrorFlotante('Acceso denegado: Solo el Gerente General o el Jefe de Operaciones pueden pagar sueldos.');
      return;
    }
    if (personal.length === 0) {
      mostrarErrorFlotante('No hay trabajadores registrados para procesar el pago.');
      return;
    }

    setAlertaFlotante('');
    const iniciales = {};
    personal.forEach((p) => {
      const rut = obtenerRut(p);
      iniciales[rut] = sueldosBaseMasivos[rut] ?? 450000;
    });
    setSueldosBaseMasivos(iniciales);
    setModalPagoMasivoAbierto(true);
  };

  const handleCambiarSueldoBaseMasivo = (rut, valor) => {
    setSueldosBaseMasivos((prev) => ({
      ...prev,
      [rut]: valor
    }));
  };

  const planillaMasiva = personal.map((p) => {
    const rut = obtenerRut(p);
    const nombre = obtenerNombre(p);
    const liq = calcularLiquidacion(p, sueldosBaseMasivos[rut] ?? 450000);
    return {
      trabajador: p,
      rut,
      nombre,
      ...liq
    };
  });

  const granTotalMasivo = planillaMasiva.reduce((acc, item) => acc + item.totalAPagar, 0);

  const handleConfirmarPagoMasivoYWebpay = () => {
    const estadoFecha = verificarPeriodoPago();
    if (!estadoFecha.habilitado) {
      mostrarErrorFlotante(
        `El pago masivo ("Pagar a todos") solo está permitido a principios de mes (días 1 al 5) o a fin de mes (días ${estadoFecha.ultimoDiaMes - 4} al ${estadoFecha.ultimoDiaMes}).`
      );
      return;
    }

    if (granTotalMasivo <= 0) {
      mostrarErrorFlotante('El monto total de la planilla debe ser mayor a $0.');
      return;
    }

    setAlertaFlotante('');
    setConfigWebpay({
      modo: 'MASIVO',
      monto: granTotalMasivo,
      concepto: `Pago Planilla Mensual (${planillaMasiva.length} trabajadores + Bonos 3%/evento)`
    });
    setModalWebpayAbierto(true);
  };

  // --- CALLBACK AL COMPLETAR WEBPAY ---
  const handlePagoCompletado = (comprobante) => {
    if (configWebpay.modo === 'INDIVIDUAL' && trabajadorAPagar) {
      const rut = obtenerRut(trabajadorAPagar);
      const nombre = obtenerNombre(trabajadorAPagar);
      const liq = calcularLiquidacion(trabajadorAPagar, montoSueldoInput);

      setSueldosPagados((prev) => ({
        ...prev,
        [rut]: { comprobante, detalle: liq }
      }));

      setMensajeExito(
        `✅ Sueldo pagado a ${nombre}: Base $${liq.sueldoBase.toLocaleString('es-CL')} + Bono ${liq.porcentajeBono}% ($${liq.montoBono.toLocaleString('es-CL')} por ${liq.cantEventos} evento(s)) = $${liq.totalAPagar.toLocaleString('es-CL')} (Cód: ${comprobante.codigoAutorizacion}).`
      );
      setTimeout(() => setMensajeExito(''), 7000);
    } else if (configWebpay.modo === 'MASIVO') {
      const nuevosPagados = { ...sueldosPagados };
      planillaMasiva.forEach((item) => {
        nuevosPagados[item.rut] = {
          comprobante,
          detalle: item
        };
      });
      setSueldosPagados(nuevosPagados);

      setMensajeExito(
        `✅ Pago masivo aprobado para ${planillaMasiva.length} trabajadores por un total de $${granTotalMasivo.toLocaleString('es-CL')} CLP (incluye bonos del 3% por evento). Cód: ${comprobante.codigoAutorizacion}.`
      );
      setTimeout(() => setMensajeExito(''), 8000);
    }
  };

  const handleConfirmarAsignacion = async (e) => {
    e.preventDefault();
    if (!personalSeleccionado || !eventoSeleccionadoId) {
      mostrarErrorFlotante('No se puede asignar: debes seleccionar un evento.');
      return;
    }

    try {
      setGuardandoAsignacion(true);
      setAlertaFlotante('');
      const rutTrabajador = obtenerRut(personalSeleccionado);
      const respuesta = await fetch(`${API_URL}/api/personal/asignar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          rut: rutTrabajador,
          idPE: eventoSeleccionadoId,
          rolAsignado: rolAsignadoInput,
          descripcionTrabajo: descripcionTrabajoInput,
          sueldoAsignado: sueldoAsignadoInput || null
        })
      });

      const resultado = await respuesta.json();
      if (!respuesta.ok) {
        throw new Error(resultado.error || resultado.mensaje || 'Error al asignar el personal.');
      }

      setMensajeExito(resultado.mensaje || 'Personal asignado correctamente.');
      setTimeout(() => setMensajeExito(''), 4000);
      setMostrarModalAsignar(false);
      cargarPersonal();
      cargarEventos();
    } catch (err) {
      mostrarErrorFlotante(err.message);
    } finally {
      setGuardandoAsignacion(false);
    }
  };

  const handleEliminar = (p) => {
    setAlertaFlotante('');
    setPersonalAEliminar(p);
  };

  const confirmarEliminarPersonal = async () => {
    if (!personalAEliminar || eliminandoPersonal) return;
    const rutAEliminar = obtenerRut(personalAEliminar);

    setEliminandoPersonal(true);
    try {
      setAlertaFlotante('');
      const usuarioSesion = JSON.parse(localStorage.getItem('usuario') || '{}');
      const respuesta = await fetch(`${API_URL}/api/usuarios/${encodeURIComponent(rutAEliminar)}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
          'x-usuario-rut': usuarioSesion.rut || ''
        }
      });

      const resultado = await respuesta.json();
      if (!respuesta.ok || (!resultado.exito && !resultado.success)) {
        throw new Error(resultado.mensaje || 'Error al eliminar el trabajador.');
      }

      setMensajeExito('Trabajador eliminado correctamente de la base de datos.');
      setTimeout(() => setMensajeExito(''), 4000);
      const nuevaLista = personal.filter((item) => obtenerRut(item) !== rutAEliminar);
      setPersonal(nuevaLista);

      if (personalSeleccionado && obtenerRut(personalSeleccionado) === rutAEliminar) {
        setPersonalSeleccionado(nuevaLista[0] || null);
      }
    } catch (err) {
      console.error('Error al eliminar personal:', err);
      mostrarErrorFlotante(err.message);
    } finally {
      setPersonalAEliminar(null);
      setEliminandoPersonal(false);
    }
  };

  const handleGuardarNuevoPersonal = async (formulario, curriculum) => {
    if (!personalSeleccionado) {
      mostrarErrorFlotante('Primero debes seleccionar un trabajador.');
      return;
    }

    try {
      setAlertaFlotante('');
      const rutTrabajador = obtenerRut(personalSeleccionado);
      const usuarioSesion = JSON.parse(localStorage.getItem('usuario') || '{}');

      let cuerpo = JSON.stringify(formulario);
      if (curriculum) {
        cuerpo = new FormData();
        for (const [campo, valor] of Object.entries(formulario)) {
          if (Array.isArray(valor)) {
            cuerpo.append(campo, JSON.stringify(valor));
          } else {
            cuerpo.append(campo, valor);
          }
        }
        cuerpo.append('curriculum', curriculum);
      }

      const respuesta = await fetch(
        `${API_URL}/api/personal-externo/${encodeURIComponent(rutTrabajador)}`,
        {
          method: 'PATCH',
          headers: {
            ...(curriculum ? {} : { 'Content-Type': 'application/json' }),
            'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
            'x-usuario-rut': usuarioSesion.rut || ''
          },
          body: cuerpo
        }
      );

      const resultado = await respuesta.json();
      if (!respuesta.ok) {
        throw new Error(resultado.mensaje || resultado.error || 'Error al actualizar la ficha.');
      }

      const fichaActualizada = resultado.datos;
      if (fichaActualizada?.rut === rutTrabajador) {
        setPersonal((actual) => actual.map((p) => (p.rut === rutTrabajador ? { ...p, ...fichaActualizada } : p)));
        setPersonalSeleccionado((actual) => (actual?.rut === rutTrabajador ? { ...actual, ...fichaActualizada } : actual));
      } else {
        cargarPersonal();
      }
      setMostrarModal(false);
      setMensajeExito('Ficha actualizada con éxito.');
      setTimeout(() => setMensajeExito(''), 4000);
    } catch (error) {
      console.error('Error al actualizar personal eventual:', error);
      mostrarErrorFlotante(error.message);
    }
  };

  const handleActualizarAsignacion = async (id, datos) => {
    const respuesta = await fetch(`${API_URL}/api/personal/asignaciones/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('token') || ''}`
      },
      body: JSON.stringify(datos)
    });
    const resultado = await respuesta.json();
    if (!respuesta.ok) {
      throw new Error(resultado.mensaje || 'No se pudo actualizar la asignación.');
    }

    const { asignacion: actualizada, disponibilidad } = resultado.datos;
    const rutTrabajador = personalSeleccionado?.rut;
    if (rutTrabajador) {
      const actualizarTrabajador = trabajador => ({
        ...trabajador,
        disponibilidad,
        estado: disponibilidad,
        Estado: disponibilidad,
        asignaciones: (trabajador.asignaciones || []).map(asignacion =>
          asignacion.id === id ? actualizada : asignacion
        )
      });
      setPersonal(actual => actual.map(trabajador =>
        trabajador.rut === rutTrabajador ? actualizarTrabajador(trabajador) : trabajador
      ));
      setPersonalSeleccionado(actual =>
        actual?.rut === rutTrabajador ? actualizarTrabajador(actual) : actual
      );
    }
    return actualizada;
  };

  const handleEliminarAsignacion = async id => {
    const respuesta = await fetch(`${API_URL}/api/personal/asignaciones/${id}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${localStorage.getItem('token') || ''}`
      }
    });
    const resultado = await respuesta.json();
    if (!respuesta.ok) {
      throw new Error(resultado.mensaje || 'No se pudo eliminar la asignación.');
    }

    const { personalRut, asignaciones, disponibilidad } = resultado.datos;
    const actualizarTrabajador = trabajador => ({
      ...trabajador,
      asignaciones,
      disponibilidad,
      estado: disponibilidad,
      Estado: disponibilidad
    });
    setPersonal(actual => actual.map(trabajador =>
      trabajador.rut === personalRut ? actualizarTrabajador(trabajador) : trabajador
    ));
    setPersonalSeleccionado(actual =>
      actual?.rut === personalRut ? actualizarTrabajador(actual) : actual
    );
    return resultado.datos;
  };

  const handleVerCurriculum = async (persona) => {
    const pestana = window.open('about:blank', '_blank');
    if (!pestana) {
      mostrarErrorFlotante('Permite las ventanas emergentes para ver el PDF.');
      return;
    }
    pestana.opener = null;

    try {
      const pdf = await obtenerCurriculumServicio(obtenerRut(persona), true);
      if (pestana.closed) return;

      const url = URL.createObjectURL(pdf);
      const revisarCierre = window.setInterval(() => {
        if (pestana.closed) {
          URL.revokeObjectURL(url);
          window.clearInterval(revisarCierre);
        }
      }, 1000);
      pestana.location.replace(url);
    } catch (error) {
      pestana.close();
      mostrarErrorFlotante(error.message);
    }
  };

  const estadoFechaActual = verificarPeriodoPago();

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#e5e5e5', fontFamily: 'sans-serif' }}>
      {/* Banner flotante superior de error (visible sobre modales) */}
      {alertaFlotante && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            top: '22px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 2000,
            width: '90%',
            maxWidth: '580px',
            backgroundColor: '#dc2626',
            color: '#ffffff',
            padding: '15px 22px',
            borderRadius: '16px',
            border: '2px solid #991b1b',
            boxShadow: '0 10px 25px rgba(0, 0, 0, 0.35)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
            fontSize: '15px',
            fontWeight: '700',
            lineHeight: '1.4'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '18px' }}>⚠️</span>
            <span>{alertaFlotante}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlertaFlotante('')}
            aria-label="Cerrar alerta"
            style={{
              background: 'rgba(255, 255, 255, 0.2)',
              border: 'none',
              color: '#ffffff',
              borderRadius: '9999px',
              width: '28px',
              height: '28px',
              fontSize: '16px',
              fontWeight: 'bold',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            ×
          </button>
        </div>
      )}

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '30px' }}>
        {/* Barra superior */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
          <div
            style={{
              flex: 1,
              minWidth: '250px',
              maxWidth: '600px',
              backgroundColor: 'white',
              borderRadius: '25px',
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}
          >
            <input
              type="text"
              placeholder="Buscar persona..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                textAlign: 'center',
                fontStyle: 'italic',
                color: '#333',
                fontSize: '16px'
              }}
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                style={{ background: 'none', border: 'none', fontSize: '14px', cursor: 'pointer', color: '#888' }}
              >
                Limpiar
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setOrdenPersonal((actual) => actual === 'nombre' ? 'rendimiento' : 'nombre')}
              style={{
                backgroundColor: '#734b75',
                color: 'white',
                border: 'none',
                padding: '10px 18px',
                fontSize: '14px',
                borderRadius: '25px',
                fontWeight: 'bold',
                cursor: 'pointer'
              }}
            >
              Ordenar por: {ordenPersonal === 'nombre' ? 'Alfabético' : 'Rendimiento'}
            </button>
            <button
              type="button"
              onClick={() => setOrdenAscendente((actual) => !actual)}
              aria-label={`Cambiar a orden ${ordenAscendente ? 'descendente' : 'ascendente'}`}
              style={{
                backgroundColor: '#734b75',
                color: 'white',
                border: 'none',
                padding: '10px 18px',
                fontSize: '14px',
                borderRadius: '25px',
                fontWeight: 'bold',
                cursor: 'pointer'
              }}
            >
              {ordenAscendente ? 'Ascendente ↑' : 'Descendente ↓'}
            </button>
            {puedePagarSueldos && (
              <button
                type="button"
                onClick={handleAbrirPagoMasivo}
                style={{
                  backgroundColor: '#15803d',
                  color: 'white',
                  border: 'none',
                  padding: '10px 20px',
                  fontSize: '14px',
                  borderRadius: '25px',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
                }}
              >
                💳 Pagar a todos (Fin/Principio de mes)
              </button>
            )}

            {puedeEditarFicha && (
              <button
                type="button"
                onClick={() => {
                  if (personalSeleccionado) {
                    setAlertaFlotante('');
                    setMostrarModal(true);
                  } else {
                    mostrarErrorFlotante('Selecciona una persona de la lista primero.');
                  }
                }}
                style={{
                  backgroundColor: '#8a5b96',
                  color: 'white',
                  border: 'none',
                  padding: '10px 18px',
                  fontSize: '14px',
                  borderRadius: '25px',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                }}
              >
                Completar ficha laboral
              </button>
            )}
          </div>
        </div>

        {mensajeExito && (
          <div style={{ backgroundColor: '#d1e7dd', color: '#0f5132', padding: '12px 20px', borderRadius: '15px', marginBottom: '15px', fontWeight: 'bold' }}>
            {mensajeExito}
          </div>
        )}

        {/* Lista de Personal */}
        <div
          style={{
            backgroundColor: '#8a5b96',
            padding: '20px',
            border: '3px solid black',
            height: '270px',
            maxHeight: '270px',
            flex: '0 1 270px',
            minHeight: 0,
            overflowY: 'auto',
            marginBottom: '20px'
          }}
        >
          {cargando ? (
            <p style={{ color: 'white', textAlign: 'center', fontSize: '18px' }}>Cargando personal desde la base de datos...</p>
          ) : error ? (
            <p role="alert" style={{ color: 'white', textAlign: 'center', fontSize: '18px' }}>{error}</p>
          ) : personalOrdenado.length === 0 ? (
            <p style={{ color: 'white', textAlign: 'center', fontSize: '18px' }}>
              {busqueda ? `No se encontraron resultados para "${busqueda}"` : 'No hay personal registrado.'}
            </p>
          ) : (
            personalOrdenado.map((p, index) => {
              const rutActual = obtenerRut(p);
              const registroPago = sueldosPagados[rutActual];
              const cantEventos = contarEventosParticipados(p);

              return (
                <div
                  key={p.id || rutActual || index}
                  onClick={() => setPersonalSeleccionado(p)}
                  style={{
                    backgroundColor: '#d499a7',
                    borderRadius: '30px',
                    padding: '15px 25px',
                    marginBottom: '15px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    border: '1px solid black',
                    boxShadow: '0 2px 5px rgba(0,0,0,0.3)',
                    cursor: 'pointer'
                  }}
                >
                  <span style={{ color: 'white', fontWeight: 'bold', fontSize: '17px', flex: 1, textAlign: 'center' }}>
                    {obtenerNombre(p)} | {obtenerRol(p)} | Eventos: {cantEventos} (+{cantEventos * 3}% bono)
                    {registroPago && (
                      <span
                        style={{
                          marginLeft: '10px',
                          backgroundColor: '#15803d',
                          color: 'white',
                          fontSize: '12px',
                          padding: '3px 10px',
                          borderRadius: '12px'
                        }}
                      >
                        ✓ Pagado (${Number(registroPago.detalle.totalAPagar).toLocaleString('es-CL')})
                      </span>
                    )}
                  </span>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    {puedePagarSueldos && (
                      <button
                        title="Pagar sueldo vía Webpay"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAbrirPagoSueldo(p);
                        }}
                        style={{ backgroundColor: '#15803d', color: 'white', border: 'none', borderRadius: '15px', padding: '5px 12px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        💳 Pagar Sueldo
                      </button>
                    )}
                    <button
                      title="Asignar a evento"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAbrirAsignar(p);
                      }}
                      style={{ backgroundColor: 'white', color: '#1e40af', border: 'none', borderRadius: '15px', padding: '5px 12px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      Asignar a Evento
                    </button>
                    {puedeEditarFicha && (
                      <button
                        title="Editar ficha"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditar(p);
                        }}
                        style={{ backgroundColor: 'white', color: '#523354', border: 'none', borderRadius: '15px', padding: '5px 12px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        Editar
                      </button>
                    )}
                    <button
                      title="Eliminar usuario"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEliminar(p);
                      }}
                      style={{ backgroundColor: 'white', color: '#c0392b', border: 'none', borderRadius: '15px', padding: '5px 12px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tarjeta inferior de Detalles */}
        <div
          style={{
            backgroundColor: 'white',
            borderRadius: '15px',
            padding: '20px 30px',
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
            minHeight: '150px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          {personalSeleccionado ? (
            <div style={{ width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '15px' }}>
                  <h2 style={{ fontSize: '28px', margin: 0 }}>{obtenerNombre(personalSeleccionado)}</h2>
                  {personalSeleccionado.curriculum && (
                    <button
                      type="button"
                      onClick={() => handleVerCurriculum(personalSeleccionado)}
                      title="Abrir currículum en otra pestaña"
                      style={{ backgroundColor: '#734b75', color: 'white', border: 'none', padding: '8px 18px', borderRadius: '15px', cursor: 'pointer', fontWeight: 'bold' }}
                    >
                      Ver PDF
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  {puedePagarSueldos && (
                    <button
                      type="button"
                      onClick={() => handleAbrirPagoSueldo(personalSeleccionado)}
                      style={{ backgroundColor: '#15803d', color: 'white', border: 'none', padding: '8px 18px', borderRadius: '15px', cursor: 'pointer', fontWeight: 'bold' }}
                    >
                      💳 Pagar Sueldo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleAbrirAsignar(personalSeleccionado)}
                    style={{ backgroundColor: '#1e40af', color: 'white', border: 'none', padding: '8px 18px', borderRadius: '15px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    Asignar a Evento
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '18px 30px',
                  fontSize: '16px',
                  lineHeight: '1.5'
                }}
              >
                <div>
                  <strong>RUT:</strong>
                  <div>{obtenerRut(personalSeleccionado)}</div>
                </div>

                <div>
                  <strong>Rol Base:</strong>
                  <div>{obtenerRol(personalSeleccionado)}</div>
                </div>

                <div>
                  <strong>Eventos participados (Bono acumulado):</strong>
                  <div>
                    {contarEventosParticipados(personalSeleccionado)} evento(s) — Bono del{' '}
                    <span style={{ color: '#15803d', fontWeight: 'bold' }}>
                      {contarEventosParticipados(personalSeleccionado) * 3}%
                    </span>{' '}
                    sobre sueldo base
                  </div>
                </div>

                <div>
                  <strong>Estado / Disponibilidad:</strong>
                  {Array.isArray(personalSeleccionado.asignaciones) && personalSeleccionado.asignaciones.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                      {personalSeleccionado.asignaciones.map((asig) => (
                        <div key={asig.id} style={{ fontSize: '14px', color: '#1e40af', fontWeight: '600' }}>
                          • Evento #{asig.planEspecifico?.idPE} - {asig.planEspecifico?.descripcion} (
                          {asig.planEspecifico?.fecha
                            ? new Date(asig.planEspecifico.fecha).toLocaleDateString('es-CL')
                            : 'Sin fecha'}
                          ) — Rol: {asig.rolAsignado || 'Operativo'}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div>
                      {personalSeleccionado.disponibilidad || personalSeleccionado.estado || 'No especificada'}
                    </div>
                  )}
                </div>

                <div>
                  <strong>Datos de transferencia:</strong>
                  <div style={{ whiteSpace: 'pre-line' }}>{mostrarPago(personalSeleccionado.datosDePago)}</div>
                </div>

                <div>
                  <strong>Evaluacion de desempeno:</strong>
                  <div>
                    {personalSeleccionado.evaluacionDesempeno || 'Sin calificar'}
                  </div>
                </div>

                <div>
                  <strong>Licencias:</strong>
                  <div>
                    {Array.isArray(personalSeleccionado.licencias) && personalSeleccionado.licencias.length > 0
                      ? personalSeleccionado.licencias.join(', ')
                      : 'Sin licencia de manejo'}
                  </div>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>Experiencia (con la productora):</strong>
                  <div>{personalSeleccionado.experiencia === 'Sin registrar' ? 'Sin registro' : personalSeleccionado.experiencia || 'Sin registro'}</div>
                </div>
              </div>
            </div>
          ) : (
            <p style={{ color: '#666', fontStyle: 'italic' }}>Selecciona una persona para ver sus detalles</p>
          )}
        </div>
      </main>

      <ModalPersonalEventual
        isOpen={mostrarModal && puedeEditarFicha}
        personalSeleccionado={personalSeleccionado}
        onClose={() => {
          setAlertaFlotante('');
          setMostrarModal(false);
        }}
        onGuardar={handleGuardarNuevoPersonal}
        onActualizarAsignacion={handleActualizarAsignacion}
        onEliminarAsignacion={handleEliminarAsignacion}
      />
      <ConfirmacionPagina
        isOpen={Boolean(personalAEliminar)}
        titulo="Eliminar trabajador"
        mensaje={`¿Está seguro de eliminar a ${obtenerNombre(personalAEliminar)} (RUT: ${obtenerRut(personalAEliminar)})?`}
        textoConfirmar="Eliminar trabajador"
        cargando={eliminandoPersonal}
        onConfirmar={confirmarEliminarPersonal}
        onCancelar={() => setPersonalAEliminar(null)}
      />

      {/* Modal Pago Individual de Sueldo */}
      {trabajadorAPagar && !modalWebpayAbierto && (() => {
        const liqIndividual = calcularLiquidacion(trabajadorAPagar, montoSueldoInput);
        return (
          <div
            onClick={() => {
              setAlertaFlotante('');
              setTrabajadorAPagar(null);
            }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 1000
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: 'white',
                borderRadius: '20px',
                width: '90%',
                maxWidth: '440px',
                padding: '25px 30px',
                boxShadow: '0 4px 15px rgba(0,0,0,0.3)',
                boxSizing: 'border-box'
              }}
            >
              <h2 style={{ margin: '0 0 8px 0', color: '#15803d', fontSize: '22px' }}>💳 Pagar Sueldo Individual</h2>
              <p style={{ margin: '0 0 14px 0', fontSize: '14px', color: '#555' }}>
                Trabajador: <strong>{obtenerNombre(trabajadorAPagar)}</strong> ({obtenerRut(trabajadorAPagar)})
              </p>

              <form onSubmit={handleConfirmarMontoIndividualYWebpay}>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold', fontSize: '14px' }}>
                    Sueldo Base (CLP):
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={montoSueldoInput}
                    onChange={(e) => setMontoSueldoInput(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #ccc', fontSize: '16px', boxSizing: 'border-box' }}
                    required
                  />
                </div>

                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '12px 15px',
                    marginBottom: '18px',
                    fontSize: '13px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Eventos participados:</span>
                    <strong>{liqIndividual.cantEventos} evento(s)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#15803d' }}>
                    <span>Bono ({liqIndividual.porcentajeBono}% = 3% × evento):</span>
                    <strong>+ ${liqIndividual.montoBono.toLocaleString('es-CL')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #cbd5e1', paddingTop: '6px', fontSize: '15px', color: '#523354' }}>
                    <strong>Total a transferir:</strong>
                    <strong>${liqIndividual.totalAPagar.toLocaleString('es-CL')} CLP</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setAlertaFlotante('');
                      setTrabajadorAPagar(null);
                    }}
                    style={{ backgroundColor: '#aaa', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    style={{ backgroundColor: '#6b1d5c', color: 'white', border: 'none', padding: '10px 22px', borderRadius: '20px', fontWeight: 'bold', cursor: 'pointer' }}
                  >
                    Ir a Webpay →
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal Pago Masivo ("Pagar a todos") */}
      {modalPagoMasivoAbierto && !modalWebpayAbierto && (
        <div
          onClick={() => {
            setAlertaFlotante('');
            setModalPagoMasivoAbierto(false);
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.55)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'white',
              borderRadius: '20px',
              width: '94%',
              maxWidth: '720px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '25px 30px',
              boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
              boxSizing: 'border-box'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h2 style={{ margin: 0, color: '#523354', fontSize: '22px' }}>
                💳 Pago Masivo de Remuneraciones ("Pagar a todos")
              </h2>
              <button
                type="button"
                onClick={() => {
                  setAlertaFlotante('');
                  setModalPagoMasivoAbierto(false);
                }}
                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#888' }}
              >
                ×
              </button>
            </div>

            <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#555' }}>
              Regla aplicada: <strong>Bono del 3% sobre el sueldo base por cada evento participado</strong>. Solo habilitado a principios (días 1–5) o fin de mes (días {estadoFechaActual.ultimoDiaMes - 4}–{estadoFechaActual.ultimoDiaMes}).
            </p>

            {!estadoFechaActual.habilitado ? (
              <div
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  marginBottom: '15px',
                  fontSize: '13px'
                }}
              >
                <strong>⚠️ Fuera de fecha de pago masivo:</strong> Hoy es <strong>{estadoFechaActual.fechaTexto}</strong>. El pago masivo a todo el personal solo puede ejecutarse a principios o fin de mes.
                <div style={{ marginTop: '8px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: '#523354', fontWeight: 'bold' }}>
                    <input
                      type="checkbox"
                      checked={simularFechaHabilitada}
                      onChange={(e) => setSimularFechaHabilitada(e.target.checked)}
                    />
                    Simular fecha de fin de mes para probar el flujo ahora
                  </label>
                </div>
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  marginBottom: '15px',
                  fontSize: '13px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span>✅ Periodo válido para pago masivo de sueldos ({estadoFechaActual.fechaTexto}).</span>
                {simularFechaHabilitada && (
                  <button
                    type="button"
                    onClick={() => setSimularFechaHabilitada(false)}
                    style={{ background: 'none', border: 'none', color: '#166534', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px' }}
                  >
                    Volver a fecha real
                  </button>
                )}
              </div>
            )}

            <div style={{ overflowX: 'auto', marginBottom: '16px', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ backgroundColor: '#523354', color: 'white' }}>
                    <th style={{ padding: '10px 12px' }}>Trabajador</th>
                    <th style={{ padding: '10px 12px' }}>Sueldo Base (CLP)</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>Eventos</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Bono (3%/ev.)</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total a Pagar</th>
                  </tr>
                </thead>
                <tbody>
                  {planillaMasiva.map((item, idx) => (
                    <tr key={item.rut || idx} style={{ borderBottom: '1px solid #eee', backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <strong>{item.nombre}</strong>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{item.rut}</div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={sueldosBaseMasivos[item.rut] ?? 450000}
                          onChange={(e) => handleCambiarSueldoBaseMasivo(item.rut, e.target.value)}
                          style={{ width: '110px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                        />
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 'bold' }}>
                        {item.cantEventos}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', color: '#15803d', fontWeight: '600' }}>
                        +${item.montoBono.toLocaleString('es-CL')} ({item.porcentajeBono}%)
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 'bold', color: '#1e293b' }}>
                        ${item.totalAPagar.toLocaleString('es-CL')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#fdf4ff',
                border: '1px solid #e9d5ff',
                padding: '12px 18px',
                borderRadius: '12px',
                marginBottom: '18px'
              }}
            >
              <span style={{ fontWeight: 'bold', color: '#523354', fontSize: '15px' }}>
                Total Planilla ({planillaMasiva.length} trabajadores):
              </span>
              <span style={{ fontWeight: '800', color: '#6b1d5c', fontSize: '20px' }}>
                ${granTotalMasivo.toLocaleString('es-CL')} CLP
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  setAlertaFlotante('');
                  setModalPagoMasivoAbierto(false);
                }}
                style={{ backgroundColor: '#aaa', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!estadoFechaActual.habilitado}
                onClick={handleConfirmarPagoMasivoYWebpay}
                style={{
                  backgroundColor: estadoFechaActual.habilitado ? '#6b1d5c' : '#cbd5e1',
                  color: 'white',
                  border: 'none',
                  padding: '10px 24px',
                  borderRadius: '20px',
                  fontWeight: 'bold',
                  cursor: estadoFechaActual.habilitado ? 'pointer' : 'not-allowed'
                }}
              >
                Pagar Planilla en Webpay →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Simulador Webpay */}
      <ModalWebpayComponente
        abierto={modalWebpayAbierto}
        alCerrar={() => {
          setModalWebpayAbierto(false);
          setTrabajadorAPagar(null);
          setModalPagoMasivoAbierto(false);
        }}
        tipoPago="SUELDO"
        monto={configWebpay.monto}
        concepto={configWebpay.concepto}
        alCompletarPago={handlePagoCompletado}
      />

      {/* Modal Asignar a Evento */}
      {mostrarModalAsignar && personalSeleccionado && (
        <div
          onClick={() => {
            if (!guardandoAsignacion) {
              setAlertaFlotante('');
              setMostrarModalAsignar(false);
            }
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'white',
              borderRadius: '20px',
              width: '90%',
              maxWidth: '450px',
              padding: '25px 30px',
              boxShadow: '0 4px 15px rgba(0,0,0,0.3)',
              boxSizing: 'border-box'
            }}
          >
            <h2 style={{ margin: '0 0 10px 0', color: '#1e40af', fontSize: '22px' }}>Asignar a Evento</h2>
            <p style={{ margin: '0 0 15px 0', fontSize: '14px', color: '#666' }}>
              Trabajador: <strong>{obtenerNombre(personalSeleccionado)}</strong>
            </p>

            <form onSubmit={handleConfirmarAsignacion}>
              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '14px' }}>
                  Seleccionar Evento:
                </label>
                <select
                  value={eventoSeleccionadoId}
                  onChange={(e) => setEventoSeleccionadoId(e.target.value)}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                  required
                >
                  <option value="">-- Selecciona un evento --</option>
                  {eventos.map((ev) => {
                    const fechaEv = ev.fecha ? new Date(ev.fecha).toLocaleDateString('es-CL') : '';
                    const ocupadoEseDia = (personalSeleccionado.asignaciones || []).some(
                      (a) =>
                        a.planEspecifico?.fecha &&
                        new Date(a.planEspecifico.fecha).toLocaleDateString('es-CL') === fechaEv
                    );
                    return (
                      <option key={ev.idPE || ev.id} value={ev.idPE || ev.id} disabled={ocupadoEseDia}>
                        #{ev.idPE || ev.id} - {ev.descripcion} ({fechaEv || 'Sin fecha'})
                        {ocupadoEseDia ? ' — [Ocupado este día]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '14px' }}>
                  Rol en el Evento:
                </label>
                <input
                  type="text"
                  value={rolAsignadoInput}
                  onChange={(e) => setRolAsignadoInput(e.target.value)}
                  placeholder="Ej. Garzon, Chofer, Tecnico"
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                  required
                />
              </div>

              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '14px' }}>
                  Tareas (opcional):
                </label>
                <textarea
                  value={descripcionTrabajoInput}
                  onChange={(e) => setDescripcionTrabajoInput(e.target.value)}
                  placeholder="Describe brevemente las tareas del trabajador"
                  rows={3}
                  maxLength={1000}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #ccc', boxSizing: 'border-box', resize: 'vertical' }}
                />
              </div>

              <div style={{ marginBottom: '15px' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '14px' }}>
                  Sueldo por este evento (opcional):
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={sueldoAsignadoInput}
                  onChange={(e) => setSueldoAsignadoInput(e.target.value)}
                  placeholder="Sueldo por definir"
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                />
                <small style={{ display: 'block', marginTop: '5px', color: '#666' }}>
                  Si lo dejas vacío, aparecerá como sueldo por definir.
                </small>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setAlertaFlotante('');
                    setMostrarModalAsignar(false);
                  }}
                  disabled={guardandoAsignacion}
                  style={{ backgroundColor: '#aaa', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoAsignacion}
                  style={{
                    backgroundColor: '#1e40af',
                    color: 'white',
                    border: 'none',
                    padding: '10px 25px',
                    borderRadius: '20px',
                    fontWeight: 'bold',
                    cursor: guardandoAsignacion ? 'wait' : 'pointer',
                    opacity: guardandoAsignacion ? 0.7 : 1
                  }}
                >
                  {guardandoAsignacion ? 'Asignando...' : 'Confirmar Asignacion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}