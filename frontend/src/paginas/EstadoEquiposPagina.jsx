import { useEffect, useState } from 'react';
import EstadoEquiposResumen from './EstadoEquiposResumen.jsx';
import MantencionesPagina from './MantencionesPagina.jsx';

const pestañas = [
  { id: 'estado', etiqueta: 'Estado de equipos' },
  { id: 'mantenciones', etiqueta: 'Mantenciones' },
];

export default function EstadoEquiposPagina({ vistaInicial = 'estado' }) {
  const [vistaActiva, setVistaActiva] = useState(vistaInicial);

  useEffect(() => {
    setVistaActiva(vistaInicial);
  }, [vistaInicial]);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#e9e7ec' }}>
      <nav
        aria-label="Secciones de equipos"
        style={{
          height: '64px',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '0 30px',
          backgroundColor: '#e9e7ec',
        }}
      >
        {pestañas.map((pestaña) => (
          <button
            key={pestaña.id}
            type="button"
            aria-pressed={vistaActiva === pestaña.id}
            onClick={() => setVistaActiva(pestaña.id)}
            style={{
              padding: '9px 18px',
              border: '1px solid #734b75',
              borderRadius: '20px',
              backgroundColor: vistaActiva === pestaña.id ? '#734b75' : 'white',
              color: vistaActiva === pestaña.id ? 'white' : '#734b75',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            {pestaña.etiqueta}
          </button>
        ))}
      </nav>

      <section>
        {vistaActiva === 'mantenciones' ? (
          <MantencionesPagina altoMinimo="calc(100vh - 64px)" />
        ) : (
          <EstadoEquiposResumen />
        )}
      </section>
    </div>
  );
}
