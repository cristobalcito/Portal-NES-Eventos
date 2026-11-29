import { useEffect, useState } from 'react';
import {
  obtenerMisTrabajosServicio,
  confirmarAsistenciaServicio
} from '../servicios/misTrabajosServicio.js';

const obtenerClaveFecha = (fecha) => {
  if (!fecha) return '';
  const coincidencia = String(fecha).match(/^\d{4}-\d{2}-\d{2}/);
  return coincidencia ? coincidencia[0] : '';
};

const obtenerHoyChile = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

const formatearFecha = (fecha) => {
  const clave = obtenerClaveFecha(fecha);
  if (!clave) return 'Sin fecha';

  const [ano, mes, dia] = clave.split('-').map(Number);
  return new Date(ano, mes - 1, dia).toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
};

const formatearSueldo = (sueldo) =>
  sueldo == null
    ? 'Sueldo por definir'
    : `$${Number(sueldo).toLocaleString('es-CL')} CLP`;

const estilosBotonFiltro = (activo) => ({
  padding: '9px 16px',
  border: '1px solid #cbd5e1',
  borderRadius: '8px',
  backgroundColor: activo ? '#523354' : '#ffffff',
  color: activo ? '#ffffff' : '#334155',
  fontWeight: 600,
  cursor: 'pointer'
});

export default function MisTrabajosPagina() {
  const [trabajos, setTrabajos] = useState([]);
  const [evaluacionDesempeno, setEvaluacionDesempeno] = useState('');
  const [filtro, setFiltro] = useState('futuros');
  const [trabajoSeleccionadoId, setTrabajoSeleccionadoId] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [confirmandoId, setConfirmandoId] = useState(null);

  useEffect(() => {
    const cargarTrabajos = async () => {
      try {
        const respuesta = await obtenerMisTrabajosServicio();
        setTrabajos(Array.isArray(respuesta.trabajos) ? respuesta.trabajos : []);
        setEvaluacionDesempeno(respuesta.evaluacionDesempeno || '');
      } catch (err) {
        setError(err.message || 'No se pudieron cargar tus trabajos asignados.');
      } finally {
        setCargando(false);
      }
    };

    cargarTrabajos();
  }, []);

  const hoy = obtenerHoyChile();
  const trabajosVisibles = trabajos
    .filter((trabajo) => {
      const fechaEvento = obtenerClaveFecha(trabajo.planEspecifico?.fecha);
      return filtro === 'futuros' ? fechaEvento >= hoy : fechaEvento < hoy;
    })
    .sort((a, b) =>
      obtenerClaveFecha(a.planEspecifico?.fecha).localeCompare(
        obtenerClaveFecha(b.planEspecifico?.fecha)
      )
    );
  const trabajoSeleccionado =
    trabajosVisibles.find((trabajo) => trabajo.id === trabajoSeleccionadoId) ||
    trabajosVisibles[0] ||
    null;

  const confirmarAsistencia = async (trabajo) => {
    setConfirmandoId(trabajo.id);
    setError('');
    try {
      await confirmarAsistenciaServicio(trabajo.id);
      setTrabajos((anteriores) => anteriores.map((asignacion) =>
        asignacion.id === trabajo.id
          ? { ...asignacion, confirmadaEn: new Date().toISOString() }
          : asignacion
      ));
    } catch (err) {
      setError(err.message || 'No se pudo confirmar la asistencia.');
    } finally {
      setConfirmandoId(null);
    }
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        padding: '28px',
        boxSizing: 'border-box',
        backgroundColor: '#e5e5e5',
        fontFamily: 'system-ui, sans-serif'
      }}
    >
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 20px', color: '#523354' }}>Mis trabajos</h1>

        <section
          style={{
            marginBottom: '20px',
            padding: '20px 24px',
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
          }}
        >
          <h2 style={{ margin: '0 0 8px', color: '#334155', fontSize: '18px' }}>
            Evaluación general
          </h2>
          <p style={{ margin: 0, color: '#475569', whiteSpace: 'pre-wrap' }}>
            {evaluacionDesempeno || 'Aún no tienes una evaluación registrada.'}
          </p>
        </section>

        {error && (
          <p role="alert" style={{ color: '#b91c1c', backgroundColor: '#fee2e2', padding: '12px', borderRadius: '8px' }}>
            {error}
          </p>
        )}

        <section
          style={{
            padding: '20px 24px',
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '16px'
            }}
          >
            <div>
              <h2 style={{ margin: 0, color: '#334155' }}>Trabajos asignados</h2>
              <p style={{ margin: '5px 0 0', color: '#64748b', fontSize: '14px' }}>
                Selecciona un trabajo para ver sus detalles.
              </p>
            </div>
            {trabajoSeleccionado && (
              <div style={{ marginTop: '20px' }}>
                {trabajoSeleccionado.confirmadaEn ? (
                  <p role="status" style={{ color: '#166534', margin: 0 }}>
                    Asistencia confirmada el {new Date(trabajoSeleccionado.confirmadaEn).toLocaleString('es-CL')}.
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={confirmandoId === trabajoSeleccionado.id}
                    onClick={() => confirmarAsistencia(trabajoSeleccionado)}
                    style={{
                      padding: '10px 16px',
                      backgroundColor: '#166534',
                      color: '#fff',
                      border: 0,
                      borderRadius: '8px',
                      fontWeight: 600,
                      cursor: confirmandoId === trabajoSeleccionado.id ? 'wait' : 'pointer'
                    }}
                  >
                    {confirmandoId === trabajoSeleccionado.id ? 'Confirmando...' : 'Confirmar asistencia'}
                  </button>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                aria-pressed={filtro === 'futuros'}
                onClick={() => setFiltro('futuros')}
                style={estilosBotonFiltro(filtro === 'futuros')}
              >
                Futuros
              </button>
              <button
                type="button"
                aria-pressed={filtro === 'pasados'}
                onClick={() => setFiltro('pasados')}
                style={estilosBotonFiltro(filtro === 'pasados')}
              >
                Pasados
              </button>
            </div>
          </div>

          {cargando ? (
            <p style={{ color: '#64748b' }}>Cargando tus trabajos...</p>
          ) : trabajosVisibles.length === 0 ? (
            <p style={{ color: '#64748b', margin: 0 }}>
              No tienes trabajos {filtro === 'futuros' ? 'futuros' : 'pasados'} asignados.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {trabajosVisibles.map((trabajo) => {
                const seleccionado = trabajo.id === trabajoSeleccionado?.id;
                return (
                  <button
                    key={trabajo.id}
                    type="button"
                    aria-pressed={seleccionado}
                    onClick={() => setTrabajoSeleccionadoId(trabajo.id)}
                    style={{
                      width: '100%',
                      padding: '14px 16px',
                      textAlign: 'left',
                      border: `1px solid ${seleccionado ? '#523354' : '#e2e8f0'}`,
                      borderRadius: '10px',
                      backgroundColor: seleccionado ? '#f5f0f5' : '#ffffff',
                      cursor: 'pointer'
                    }}
                  >
                    <strong style={{ display: 'block', color: '#334155' }}>
                      {trabajo.planEspecifico?.descripcion || 'Evento sin nombre'}
                    </strong>
                    <span style={{ display: 'block', marginTop: '5px', color: '#64748b', fontSize: '14px' }}>
                      {formatearFecha(trabajo.planEspecifico?.fecha)} · {trabajo.rolAsignado || 'Operativo'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-live="polite"
          style={{
            marginTop: '20px',
            padding: '22px 24px',
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
          }}
        >
          <h2 style={{ margin: '0 0 18px', color: '#334155' }}>Detalle del trabajo</h2>
          {trabajoSeleccionado ? (
            <>
              <h3 style={{ margin: '0 0 16px', color: '#523354' }}>
                {trabajoSeleccionado.planEspecifico?.descripcion || 'Evento sin nombre'}
              </h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '18px'
                }}
              >
                <div>
                  <strong>Fecha:</strong>
                  <div>{formatearFecha(trabajoSeleccionado.planEspecifico?.fecha)}</div>
                </div>
                <div>
                  <strong>Lugar:</strong>
                  <div>{trabajoSeleccionado.planEspecifico?.lugar || 'Sin lugar registrado'}</div>
                </div>
                <div>
                  <strong>Rol asignado:</strong>
                  <div>{trabajoSeleccionado.rolAsignado || 'Operativo'}</div>
                </div>
                <div>
                  <strong>Sueldo:</strong>
                  <div>{formatearSueldo(trabajoSeleccionado.sueldoAsignado)}</div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>Tareas:</strong>
                  <div style={{ marginTop: '4px', whiteSpace: 'pre-wrap' }}>
                    {trabajoSeleccionado.descripcionTrabajo || 'No se especificaron tareas.'}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p style={{ margin: 0, color: '#64748b' }}>
              Selecciona un trabajo de la lista para ver sus detalles.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
