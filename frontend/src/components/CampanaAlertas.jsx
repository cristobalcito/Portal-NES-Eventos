
import { useEffect, useRef, useState } from 'react';
import {
  EVENTO_AVISOS_ACTUALIZADOS,
  obtenerAlertasServicio,
  marcarAlertaLeidaServicio
} from '../servicios/alertasServicio.js';

export default function CampanaAlertas() {
  const [alertas, setAlertas] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [actualizandoId, setActualizandoId] = useState(null);
  const cargaEnCursoRef = useRef(false);
  const recargaPendienteRef = useRef(false);

  const cargarAlertas = async (mostrarCarga = true) => {
    if (cargaEnCursoRef.current) {
      recargaPendienteRef.current = true;
      return;
    }
    cargaEnCursoRef.current = true;
    if (mostrarCarga) setCargando(true);
    setError('');

    try {
      const respuesta = await obtenerAlertasServicio();
      setError(respuesta.aviso || '');
      const nuevasAlertas = respuesta.datos || [];
      setAlertas((anteriores) => {
        // Un listado iniciado antes de marcar una alerta puede devolver su estado anterior.
        const idsLeidos = new Set(anteriores.filter((alerta) => alerta.leida).map((alerta) => alerta.idAL));
        return nuevasAlertas.map((alerta) =>
          idsLeidos.has(alerta.idAL) ? { ...alerta, leida: true } : alerta
        );
      });
    } catch (err) {
      setError(err.message || 'No se pudieron cargar las alertas.');
    } finally {
      cargaEnCursoRef.current = false;
      if (mostrarCarga) setCargando(false);
      if (recargaPendienteRef.current) {
        recargaPendienteRef.current = false;
        cargarAlertas(false);
      }
    }
  };

  useEffect(() => {
    cargarAlertas();
    const refrescar = () => cargarAlertas(true);
    window.addEventListener(EVENTO_AVISOS_ACTUALIZADOS, refrescar);
    const intervalo = window.setInterval(() => cargarAlertas(false), 30000);
    return () => {
      window.removeEventListener(EVENTO_AVISOS_ACTUALIZADOS, refrescar);
      window.clearInterval(intervalo);
    };
  }, []);

  const marcarLeida = async (id) => {
    setActualizandoId(id);
    setError('');

    try {
      await marcarAlertaLeidaServicio(id);

      setAlertas((anteriores) =>
        anteriores.map((alerta) =>
          alerta.idAL === id
            ? { ...alerta, leida: true }
            : alerta
        )
      );
    } catch (err) {
      setError(err.message || 'No se pudo actualizar la alerta.');
    } finally {
      setActualizandoId(null);
    }
  };

  const pendientes = alertas.filter((alerta) => !alerta.leida && !alerta.resueltaEn).length;

  const formatearFecha = (fecha) => {
    if (!fecha) return 'Sin fecha';

    return new Date(fecha).toLocaleDateString('es-CL', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Santiago'
    });
  };

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        padding: '12px 24px',
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        position: 'relative',
        fontFamily: 'system-ui, sans-serif'
      }}
    >
      <button
        type="button"
        onClick={() => {
          setAbierto(!abierto);
          if (!abierto) cargarAlertas();
        }}
        aria-expanded={abierto}
        aria-label={`Notificaciones: ${pendientes} pendientes de lectura`}
        style={{
          padding: '10px 14px',
          backgroundColor: '#f1f5f9',
          border: '1px solid #cbd5e1',
          borderRadius: '10px',
          cursor: 'pointer',
          fontSize: '14px',
          fontWeight: 600
        }}
      >
        🔔 Alertas {pendientes > 0 ? `(${pendientes})` : ''}
      </button>

      {abierto && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            right: '16px',
            width: 'min(390px, calc(100vw - 32px))',
            maxHeight: '440px',
            overflowY: 'auto',
            backgroundColor: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '12px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.15)',
            zIndex: 100,
            padding: '16px'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '16px'
            }}
          >
            <strong>Notificaciones</strong>

            <button
              type="button"
              onClick={() => cargarAlertas()}
              disabled={cargando}
              style={{ cursor: 'pointer' }}
            >
              Actualizar
            </button>
          </div>

          {error && (
            <p role="alert" style={{ color: '#b91c1c' }}>
              {error}
            </p>
          )}

          {cargando ? (
            <p>Cargando alertas...</p>
          ) : alertas.length === 0 ? (
            <p style={{ color: '#64748b' }}>
              No tienes notificaciones registradas.
            </p>
          ) : (
            alertas.map((alerta) => (
              <div
                key={alerta.idAL}
                style={{
                  padding: '12px',
                  marginBottom: '10px',
                  backgroundColor: alerta.leida || alerta.resueltaEn ? '#f8fafc' : '#eff6ff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px'
                }}
              >
                <strong>{alerta.razon}</strong>
                {alerta.claveIncidencia && (
                  <small style={{ display: 'block', marginTop: '4px', color: '#475569' }}>
                    {alerta.resueltaEn ? `Resuelta el ${formatearFecha(alerta.resueltaEn)}` : 'Incidencia activa'}
                  </small>
                )}

                <p style={{ margin: '8px 0', fontSize: '14px' }}>
                  {alerta.contenido}
                </p>

                {alerta.planEspecifico && (
                  <small style={{ color: '#64748b' }}>
                    Evento: {formatearFecha(alerta.planEspecifico.fecha)}
                    {alerta.planEspecifico.lugar ? ` · Lugar: ${alerta.planEspecifico.lugar}` : ''}
                  </small>
                )}

                <div style={{ marginTop: '10px' }}>
                  {alerta.leida ? (
                    <small style={{ color: '#64748b' }}>
                      ✓ Leída
                    </small>
                  ) : (
                    <button
                      type="button"
                      disabled={actualizandoId === alerta.idAL}
                      onClick={() => marcarLeida(alerta.idAL)}
                      style={{
                        cursor: 'pointer',
                        padding: '6px 10px',
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px'
                      }}
                    >
                      {actualizandoId === alerta.idAL
                        ? 'Guardando...'
                        : 'Marcar como leída'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
