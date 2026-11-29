import { useEffect, useMemo, useState } from 'react';
import {
  pedir,
  encabezadoAutorizacion,
  formatearFecha,
  Etiqueta
} from '../servicios/inventarioLogisticaServicio.jsx';

const filtros = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'disponible', etiqueta: 'Disponibles' },
  { id: 'ocupado', etiqueta: 'Ocupados' },
  { id: 'mantencion', etiqueta: 'En mantención' }
];

const obtenerEstado = (equipo) => {
  if (equipo.stock > 0 && equipo.disponible === 0) {
    return <Etiqueta color="rojo">Sin unidades disponibles</Etiqueta>;
  }
  if (equipo.mantencion > 0) {
    return <Etiqueta color="naranjo">Con unidades en mantención</Etiqueta>;
  }
  if (equipo.ocupado > 0) {
    return <Etiqueta color="morado">Parcialmente ocupado</Etiqueta>;
  }
  return <Etiqueta color="verde">Disponible</Etiqueta>;
};

export default function EstadoEquiposResumen() {
  const [equipos, setEquipos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargarEstado = async () => {
    setCargando(true);
    setError('');
    try {
      const resultado = await pedir('/api/estado-equipos', {
        headers: encabezadoAutorizacion()
      });
      setEquipos(Array.isArray(resultado) ? resultado : []);
    } catch (errorCarga) {
      setError(errorCarga.message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarEstado();
  }, []);

  const equiposFiltrados = useMemo(() => {
    const consulta = busqueda.trim().toLowerCase();
    return equipos.filter((equipo) => {
      const coincideTexto =
        `${equipo.codigo || ''} ${equipo.producto || ''} ${equipo.marca || ''}`
          .toLowerCase()
          .includes(consulta);
      const coincideFiltro =
        filtro === 'todos' ||
        (filtro === 'disponible' && equipo.disponible > 0) ||
        (filtro === 'ocupado' && equipo.ocupado > 0) ||
        (filtro === 'mantencion' && equipo.mantencion > 0);
      return coincideTexto && coincideFiltro;
    });
  }, [busqueda, equipos, filtro]);

  const totales = equipos.reduce(
    (total, equipo) => ({
      stock: total.stock + (equipo.stock || 0),
      disponible: total.disponible + (equipo.disponible || 0),
      ocupado: total.ocupado + (equipo.ocupado || 0),
      mantencion: total.mantencion + (equipo.mantencion || 0)
    }),
    { stock: 0, disponible: 0, ocupado: 0, mantencion: 0 }
  );

  const tarjeta = (titulo, valor, color) => (
    <div
      key={titulo}
      style={{
        flex: 1,
        minWidth: '150px',
        backgroundColor: 'white',
        borderRadius: '15px',
        padding: '16px 20px',
        boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
        borderLeft: `6px solid ${color}`
      }}
    >
      <div style={{ fontSize: '13px', color: '#666', fontWeight: 'bold' }}>{titulo}</div>
      <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#333', marginTop: '4px' }}>
        {valor}
      </div>
    </div>
  );

  return (
    <main style={{ padding: '30px', boxSizing: 'border-box', fontFamily: 'sans-serif' }}>
      <header style={{ marginBottom: '20px' }}>
        <h1 style={{ margin: 0, color: '#523354', fontSize: '28px' }}>Estado de equipos</h1>
        <p style={{ margin: '4px 0 0', color: '#666' }}>
          Consulta la disponibilidad, ocupación y mantención de los equipos.
        </p>
      </header>

      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {tarjeta('Unidades totales', totales.stock, '#734b75')}
        {tarjeta('Disponibles', totales.disponible, '#2e7d32')}
        {tarjeta('Ocupadas', totales.ocupado, '#8a5b96')}
        {tarjeta('En mantención', totales.mantencion, '#e08a00')}
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <input
          type="search"
          aria-label="Buscar equipos"
          placeholder="Buscar por código, producto o marca..."
          value={busqueda}
          onChange={(event) => setBusqueda(event.target.value)}
          style={{
            flex: 1,
            minWidth: '220px',
            padding: '12px 20px',
            borderRadius: '30px',
            border: '1px solid #ccc',
            fontSize: '15px'
          }}
        />
        <button
          type="button"
          onClick={cargarEstado}
          disabled={cargando}
          style={{
            backgroundColor: '#734b75',
            color: 'white',
            border: 'none',
            padding: '12px 22px',
            borderRadius: '30px',
            cursor: cargando ? 'wait' : 'pointer',
            fontWeight: 'bold'
          }}
        >
          {cargando ? 'Actualizando...' : 'Actualizar'}
        </button>
      </div>

      <nav aria-label="Filtrar equipos por estado" style={{ display: 'flex', gap: '10px', marginBottom: '15px', flexWrap: 'wrap' }}>
        {filtros.map((opcion) => (
          <button
            key={opcion.id}
            type="button"
            aria-pressed={filtro === opcion.id}
            onClick={() => setFiltro(opcion.id)}
            style={{
              padding: '8px 16px',
              borderRadius: '20px',
              border: '1px solid #734b75',
              cursor: 'pointer',
              fontWeight: 'bold',
              backgroundColor: filtro === opcion.id ? '#734b75' : 'white',
              color: filtro === opcion.id ? 'white' : '#734b75'
            }}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" style={{ color: '#b3261e', backgroundColor: '#fdecea', padding: '12px 16px', borderRadius: '10px' }}>
          {error}
        </p>
      )}

      <div style={{ backgroundColor: 'white', borderRadius: '12px', overflowX: 'auto', boxShadow: '0 4px 10px rgba(0,0,0,0.05)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', minWidth: '850px' }}>
          <thead>
            <tr style={{ backgroundColor: '#734b75', color: 'white' }}>
              {['Código', 'Producto', 'Marca', 'Stock total', 'Disponible', 'Ocupado', 'Mantención', 'Estado', 'Próximo retorno'].map((columna) => (
                <th key={columna} scope="col" style={{ padding: '16px' }}>{columna}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cargando && equipos.length === 0 && (
              <tr><td colSpan="9" style={{ padding: '18px' }}>Cargando estado de equipos...</td></tr>
            )}
            {!cargando && !error && equiposFiltrados.length === 0 && (
              <tr><td colSpan="9" style={{ padding: '18px', color: '#666' }}>No hay equipos que coincidan con la búsqueda.</td></tr>
            )}
            {equiposFiltrados.map((equipo) => (
              <tr key={equipo.id} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: '14px', color: '#666', fontFamily: 'monospace' }}>{equipo.codigo}</td>
                <td style={{ padding: '14px', textAlign: 'left', fontWeight: '500' }}>{equipo.producto}</td>
                <td style={{ padding: '14px' }}>{equipo.marca || '-'}</td>
                <td style={{ padding: '14px' }}>{equipo.stock}</td>
                <td style={{ padding: '14px', color: equipo.disponible > 0 ? '#15803d' : '#b91c1c', fontWeight: 'bold' }}>
                  {equipo.disponible}
                </td>
                <td style={{ padding: '14px' }}>{equipo.ocupado}</td>
                <td style={{ padding: '14px', color: equipo.mantencion > 0 ? '#8a4b00' : 'inherit' }}>
                  {equipo.mantencion}
                </td>
                <td style={{ padding: '14px' }}>{obtenerEstado(equipo)}</td>
                <td style={{ padding: '14px' }}>
                  {equipo.proximoRetorno ? formatearFecha(equipo.proximoRetorno) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
