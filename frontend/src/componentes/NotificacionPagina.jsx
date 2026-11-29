export default function NotificacionPagina({ mensaje, tipo = 'error', onCerrar }) {
  if (!mensaje) return null;

  const esError = tipo === 'error';

  return (
    <div
      role={esError ? 'alert' : 'status'}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        marginBottom: '16px',
        padding: '12px 16px',
        border: `1px solid ${esError ? '#fecaca' : '#bbf7d0'}`,
        borderLeft: `5px solid ${esError ? '#b91c1c' : '#15803d'}`,
        borderRadius: '10px',
        backgroundColor: esError ? '#fef2f2' : '#f0fdf4',
        color: esError ? '#991b1b' : '#166534',
        fontFamily: 'system-ui, sans-serif',
        fontWeight: 600
      }}
    >
      <span>{mensaje}</span>
      {onCerrar && (
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar notificación"
          style={{
            border: 'none',
            borderRadius: '50%',
            background: 'transparent',
            color: 'inherit',
            fontSize: '20px',
            lineHeight: 1,
            cursor: 'pointer'
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}
