import { useEffect, useState } from 'react';
import ModalWebpayComponente from '../componentes/modalWebpayComponente.jsx';
import {
  aceptarActaConformidad,
  obtenerMisEventosCliente,
  registrarPagoEvento,
  responderEncuestaEvento
} from '../servicios/eventosClienteServicio.js';

const formatearPesos = (valor) => `$${Number(valor || 0).toLocaleString('es-CL')} CLP`;
const formatearFecha = (valor) => valor
  ? new Date(valor).toLocaleDateString('es-CL', { timeZone: 'America/Santiago' })
  : 'Sin fecha';

export default function MisEventosClientePagina() {
  const [eventos, setEventos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [pagoSeleccionado, setPagoSeleccionado] = useState(null);
  const [encuesta, setEncuesta] = useState({});
  const [actasAceptadas, setActasAceptadas] = useState({});
  const [procesandoId, setProcesandoId] = useState(null);

  const cargarEventos = async () => {
    setError('');
    try {
      const resultado = await obtenerMisEventosCliente();
      setEventos(Array.isArray(resultado) ? resultado : []);
    } catch (err) {
      setError(err.message || 'No se pudieron cargar tus eventos.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarEventos();
  }, []);

  const completarPago = async (comprobante) => {
    try {
      const resultado = await registrarPagoEvento(pagoSeleccionado.idPE, {
        monto: comprobante.monto,
        codigoAutorizacion: comprobante.codigoAutorizacion,
        metodoPago: comprobante.metodoPago,
        banco: comprobante.banco,
        ultimos4Digitos: comprobante.ultimos4Digitos,
        cuotas: comprobante.cuotas
      });
      setMensaje(resultado.mensaje);
      await cargarEventos();
    } catch (err) {
      throw new Error(err.message || 'No se pudo guardar el pago simulado.');
    }
  };

  const aceptarActa = async (evento) => {
    if (!actasAceptadas[evento.idPE]) return;
    setProcesandoId(evento.idPE);
    setError('');
    try {
      const resultado = await aceptarActaConformidad(evento.idPE);
      setMensaje(resultado.mensaje);
      await cargarEventos();
    } catch (err) {
      setError(err.message || 'No se pudo registrar la conformidad.');
    } finally {
      setProcesandoId(null);
    }
  };

  const enviarEncuesta = async (evento) => {
    const respuesta = encuesta[evento.idPE] || { nota: '5', descripcion: '' };
    setProcesandoId(evento.idPE);
    setError('');
    try {
      const resultado = await responderEncuestaEvento(evento.idPE, {
        nota: Number(respuesta.nota),
        descripcion: respuesta.descripcion
      });
      setMensaje(resultado.mensaje);
      await cargarEventos();
    } catch (err) {
      setError(err.message || 'No se pudo enviar la encuesta.');
    } finally {
      setProcesandoId(null);
    }
  };

  const actualizarEncuesta = (id, campo, valor) => {
    setEncuesta((anterior) => ({
      ...anterior,
      [id]: { nota: '5', descripcion: '', ...anterior[id], [campo]: valor }
    }));
  };

  return (
    <main style={{ minHeight: '80vh', padding: '2rem', background: '#f1f5f9', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <h1 style={{ color: '#523354' }}>Mis eventos y cotizaciones</h1>
        <p style={{ color: '#475569' }}>
          Consulta tus cotizaciones y eventos. Los pagos de esta plataforma son simulados y no generan cargos reales.
        </p>
        {mensaje && <p role="status" style={{ color: '#166534', background: '#dcfce7', padding: '12px', borderRadius: '8px' }}>{mensaje}</p>}
        {error && <p role="alert" style={{ color: '#991b1b', background: '#fee2e2', padding: '12px', borderRadius: '8px' }}>{error}</p>}
        {cargando ? (
          <p>Cargando tus eventos...</p>
        ) : eventos.length === 0 ? (
          <p>No tienes cotizaciones ni eventos asociados a tu cuenta.</p>
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            {eventos.map((evento) => {
              const pagoPermitido = ['CONFIRMADO', 'EN_PREPARACION', 'EN_EJECUCION'].includes(evento.estadoCotizacion);
              const encuestaActual = encuesta[evento.idPE] || { nota: '5', descripcion: '' };
              return (
                <article key={evento.idPE} style={{ background: '#fff', borderRadius: '12px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,.07)' }}>
                  <h2 style={{ marginTop: 0, color: '#523354' }}>{evento.descripcion}</h2>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                    <div><strong>Fecha:</strong> {formatearFecha(evento.fecha)}</div>
                    <div><strong>Lugar:</strong> {evento.lugar}</div>
                    <div><strong>Estado:</strong> {evento.estadoCotizacion}</div>
                    <div><strong>Total:</strong> {formatearPesos(evento.costoTotal)}</div>
                    <div><strong>Pagado:</strong> {formatearPesos(evento.montoPagado)}</div>
                    <div><strong>Saldo:</strong> {formatearPesos(evento.saldoPendiente)}</div>
                  </div>
                  {evento.pagos?.length > 0 && (
                    <details style={{ marginTop: '14px' }}>
                      <summary>Historial de pagos</summary>
                      <ul>
                        {evento.pagos.map((pago) => (
                          <li key={pago.id}>
                            {formatearFecha(pago.fechaPago)} · {formatearPesos(pago.monto)} · {pago.estado} ·
                            {' '}{pago.metodoPago} · código {pago.codigoAutorizacion}
                            {pago.simulado ? ' (simulado)' : ''}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {pagoPermitido && evento.saldoPendiente > 0 && (
                    <button
                      type="button"
                      onClick={() => setPagoSeleccionado(evento)}
                      style={{ marginTop: '16px', marginRight: '8px', padding: '10px 14px', border: 0, borderRadius: '8px', background: '#523354', color: '#fff', cursor: 'pointer' }}
                    >
                      Pagar saldo simulado
                    </button>
                  )}
                  {evento.estadoCotizacion === 'FINALIZADO' && (
                    <>
                      {evento.actaAceptadaEn ? (
                        <p role="status" style={{ color: '#166534' }}>
                          Conformidad registrada por {evento.actaNombre} el {new Date(evento.actaAceptadaEn).toLocaleString('es-CL')}.
                        </p>
                      ) : (
                        <div style={{ marginTop: '16px', display: 'grid', gap: '10px', justifyItems: 'start' }}>
                          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                            <input
                              type="checkbox"
                              checked={actasAceptadas[evento.idPE] === true}
                              onChange={(e) => setActasAceptadas((actuales) => ({
                                ...actuales,
                                [evento.idPE]: e.target.checked
                              }))}
                            />
                            <span>Acepto la conformidad del servicio. Esta es una constancia interna, no una firma electrónica avanzada.</span>
                          </label>
                          <button
                            type="button"
                            disabled={procesandoId === evento.idPE || !actasAceptadas[evento.idPE]}
                            onClick={() => aceptarActa(evento)}
                            style={{ padding: '10px 14px', border: 0, borderRadius: '8px', background: '#166534', color: '#fff', cursor: 'pointer', opacity: actasAceptadas[evento.idPE] ? 1 : 0.55 }}
                          >
                            Aceptar acta de conformidad
                          </button>
                        </div>
                      )}
                      {evento.encuesta ? (
                        <p>Encuesta enviada. Gracias por tu evaluación de {evento.encuesta.nota}/5.</p>
                      ) : (
                        <div style={{ marginTop: '18px', display: 'grid', gap: '8px', maxWidth: '600px' }}>
                          <label>
                            Calificación
                            <select
                              value={encuestaActual.nota}
                              onChange={(e) => actualizarEncuesta(evento.idPE, 'nota', e.target.value)}
                              style={{ display: 'block', padding: '8px', marginTop: '4px' }}
                            >
                              {[5, 4, 3, 2, 1].map((nota) => <option key={nota} value={nota}>{nota} / 5</option>)}
                            </select>
                          </label>
                          <label>
                            Comentarios (opcional)
                            <textarea
                              value={encuestaActual.descripcion}
                              maxLength={2000}
                              onChange={(e) => actualizarEncuesta(evento.idPE, 'descripcion', e.target.value)}
                              style={{ display: 'block', width: '100%', minHeight: '70px', marginTop: '4px' }}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={procesandoId === evento.idPE}
                            onClick={() => enviarEncuesta(evento)}
                            style={{ justifySelf: 'start', padding: '10px 14px', border: 0, borderRadius: '8px', background: '#2563eb', color: '#fff', cursor: 'pointer' }}
                          >
                            Enviar encuesta
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
      <ModalWebpayComponente
        abierto={Boolean(pagoSeleccionado)}
        alCerrar={() => setPagoSeleccionado(null)}
        tipoPago="EVENTO"
        monto={pagoSeleccionado?.saldoPendiente || 0}
        concepto={pagoSeleccionado ? `Evento #${pagoSeleccionado.idPE} - ${pagoSeleccionado.descripcion}` : ''}
        alCompletarPago={completarPago}
      />
    </main>
  );
}
