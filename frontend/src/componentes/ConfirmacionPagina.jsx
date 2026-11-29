export default function ConfirmacionPagina({
  isOpen,
  titulo,
  mensaje,
  textoConfirmar = 'Confirmar',
  textoCancelar = 'Cancelar',
  variante = 'danger',
  cargando = false,
  onConfirmar,
  onCancelar
}) {
  if (!isOpen) return null;

  const colorConfirmar = variante === 'danger' ? '#b91c1c' : '#523354';

  return (
    <div style={estilos.fondo}>
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="titulo-confirmacion-pagina"
        aria-describedby="mensaje-confirmacion-pagina"
        style={estilos.dialogo}
      >
        <h2 id="titulo-confirmacion-pagina" style={estilos.titulo}>{titulo}</h2>
        <p id="mensaje-confirmacion-pagina" style={estilos.mensaje}>{mensaje}</p>
        <div style={estilos.acciones}>
          <button type="button" onClick={onCancelar} disabled={cargando} style={estilos.cancelar}>
            {textoCancelar}
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={cargando}
            style={{ ...estilos.confirmar, backgroundColor: colorConfirmar }}
          >
            {cargando ? 'Procesando…' : textoConfirmar}
          </button>
        </div>
      </section>
    </div>
  );
}

const estilos = {
  fondo: {
    position: 'fixed',
    inset: 0,
    zIndex: 3000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    backgroundColor: 'rgba(15, 23, 42, 0.58)'
  },
  dialogo: {
    width: '100%',
    maxWidth: '440px',
    padding: '24px',
    borderRadius: '16px',
    backgroundColor: '#ffffff',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.24)',
    fontFamily: 'system-ui, sans-serif'
  },
  titulo: {
    margin: '0 0 10px',
    color: '#523354',
    fontSize: '1.2rem'
  },
  mensaje: {
    margin: '0',
    color: '#475569',
    lineHeight: 1.55,
    whiteSpace: 'pre-wrap'
  },
  acciones: {
    display: 'flex',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: '10px',
    marginTop: '22px'
  },
  cancelar: {
    padding: '9px 16px',
    border: '1px solid #cbd5e1',
    borderRadius: '9px',
    backgroundColor: '#ffffff',
    color: '#334155',
    fontWeight: 600,
    cursor: 'pointer'
  },
  confirmar: {
    padding: '9px 16px',
    border: 'none',
    borderRadius: '9px',
    color: '#ffffff',
    fontWeight: 700,
    cursor: 'pointer'
  }
};
