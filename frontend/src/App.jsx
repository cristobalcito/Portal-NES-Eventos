import React, { useCallback, useEffect, useState } from 'react';
import Login from './Login';
import InicioPagina from './paginas/InicioPagina.jsx';
import CatalogoPagina from './paginas/CatalogoPagina.jsx';
import GestionarEventos from './paginas/GestionarEventos.jsx';
import EstadoEquiposPagina from './paginas/EstadoEquiposPagina.jsx';
import InventarioPage from './paginas/InventarioPage.jsx';
import PersonalPagina from './paginas/PersonalPagina.jsx';
import GestionUsuarios from './paginas/GestionarUsuarioPage.jsx';
import HorarioCompartidoPagina from './paginas/HorarioCompartidoPagina.jsx';
import Sidebar from './componentes/SidebarComponente.jsx';
import EquiposArrendadosPagina from './paginas/EquiposArrendadosPagina.jsx';
import CampanaAlertas from './componentes/CampanaAlertas.jsx';
import VehiculoPagina from './paginas/vehiculoPagina.jsx';
import MisTrabajosPagina from './paginas/MisTrabajosPagina.jsx';
import MisEventosClientePagina from './paginas/MisEventosClientePagina.jsx';
import { rutasRestringidasPersonalEventual } from './utilidades/permisosNavegacion.js';

const normalizarRolUsuario = (datosUsuario, rolRespaldo = '') => {
    const extraerDeObjeto = (obj) => {
        if (!obj || typeof obj !== 'object') return '';
        const rolTexto = (
            obj.rol ||
            obj.Rol ||
            obj.ROL ||
            obj.tipo ||
            ''
        ).toString().toUpperCase().trim();

        if (rolTexto) return rolTexto;
        if (obj.gerenteGeneral) return 'GERENTE_GENERAL';
        if (obj.personalOperaciones) return 'PERSONAL_OPERACIONES';
        if (obj.personalEventual) return 'PERSONAL_EVENTUAL';
        if (obj.cliente) return 'CLIENTE';
        return '';
    };

    const desdeUsuario = extraerDeObjeto(datosUsuario);
    if (desdeUsuario) return desdeUsuario;

    const rolGuardado = (localStorage.getItem('rol') || '').toUpperCase().trim();
    if (rolGuardado) return rolGuardado;

    try {
        const token = localStorage.getItem('token');
        if (token) {
            const payload = JSON.parse(atob(token.split('.')[1]));
            const desdeToken = extraerDeObjeto(payload);
            if (desdeToken) return desdeToken;
        }
    } catch {
        return rolRespaldo;
    }

    return rolRespaldo;
};

const obtenerExpiracionToken = (token) => {
    const segmentoPayload = token?.split('.')[1];
    if (!segmentoPayload) return null;

    try {
        const payloadBase64 = segmentoPayload
            .replace(/-/g, '+')
            .replace(/_/g, '/');
        const payload = JSON.parse(atob(payloadBase64.padEnd(Math.ceil(payloadBase64.length / 4) * 4, '=')));
        return Number.isFinite(payload.exp) ? payload.exp * 1000 : null;
    } catch {
        return null;
    }
};

function App() {
    const [usuario, setUsuario] = useState(null);
    const [seccionActual, setSeccionActual] = useState('/home');
    const [vistaPublica, setVistaPublica] = useState('inicio');

    const handleLogout = useCallback((vista = 'inicio') => {
        localStorage.removeItem('token');
        localStorage.removeItem('usuario');
        localStorage.removeItem('rol');
        setUsuario(null);
        setSeccionActual('/home');
        setVistaPublica(vista);
    }, []);

    useEffect(() => {
        const usuarioGuardado = localStorage.getItem('usuario');
        const token = localStorage.getItem('token');

        if (usuarioGuardado && token) {
            try {
                const expiracion = obtenerExpiracionToken(token);
                if (!expiracion || expiracion <= Date.now()) {
                    handleLogout('login');
                    return;
                }
                setUsuario(JSON.parse(usuarioGuardado));
            } catch {
                handleLogout('login');
            }
        }
    }, [handleLogout]);

    useEffect(() => {
        if (!usuario) return undefined;

        const expiracion = obtenerExpiracionToken(localStorage.getItem('token'));
        if (!expiracion) {
            handleLogout('login');
            return undefined;
        }

        const cerrarSesionSiExpirado = () => {
            if (Date.now() >= expiracion) {
                handleLogout('login');
            }
        };
        const temporizador = window.setTimeout(
            cerrarSesionSiExpirado,
            Math.max(0, expiracion - Date.now())
        );
        const revisarAlVolver = () => {
            if (document.visibilityState === 'visible') cerrarSesionSiExpirado();
        };
        const revisarOtraPestana = (evento) => {
            if (evento.key === 'token' && evento.newValue === null) handleLogout('login');
        };

        document.addEventListener('visibilitychange', revisarAlVolver);
        window.addEventListener('storage', revisarOtraPestana);
        return () => {
            window.clearTimeout(temporizador);
            document.removeEventListener('visibilitychange', revisarAlVolver);
            window.removeEventListener('storage', revisarOtraPestana);
        };
    }, [usuario, handleLogout]);

    const handleUpdateUsuario = (nuevoUsuario) => {
        setUsuario((prevUsuario) => {
            if (!prevUsuario) return nuevoUsuario;

            const rolPrevio = normalizarRolUsuario(prevUsuario);
            const rolMantenido = normalizarRolUsuario(nuevoUsuario, rolPrevio);

            const rutMantenido =
                nuevoUsuario.rut ||
                nuevoUsuario.Rut ||
                nuevoUsuario.RUT ||
                nuevoUsuario.rutPersona ||
                prevUsuario.rut ||
                prevUsuario.Rut ||
                'No especificado';

            const usuarioActualizado = {
                ...prevUsuario,
                ...nuevoUsuario,
                rol: rolMantenido,
                rut: rutMantenido,
            };

            localStorage.setItem('usuario', JSON.stringify(usuarioActualizado));
            return usuarioActualizado;
        });
    };

    if (!usuario) {
        if (vistaPublica === 'inicio') {
            return (
                <InicioPagina
                    alIrALogin={() => setVistaPublica('login')}
                    alIrARegistro={() => setVistaPublica('registro')}
                />
            );
        }

        return (
            <Login
                modoInicial={vistaPublica}
                alVolverInicio={() => setVistaPublica('inicio')}
                onLoginSuccess={(user) => {
                    setUsuario(user);
                    setSeccionActual('/home');
                }}
            />
        );
    }

    const rolDetectado = normalizarRolUsuario(usuario);
    const esCliente = rolDetectado === 'CLIENTE';

    const rutDetectado = 
        usuario.rut || 
        usuario.Rut || 
        usuario.RUT || 
        usuario.rutPersona || 
        usuario.run || 
        usuario.Run || 
        'No especificado';

    const usuarioNormalizado = {
        ...usuario,
        rol: rolDetectado,
        rut: rutDetectado,
    };

    const especialidad = rolDetectado === 'PERSONAL_OPERACIONES'
        ? usuario.personalOperaciones?.especialidad?.trim().toLowerCase()
        : null;
    const esJefeOperaciones = rolDetectado === 'PERSONAL_OPERACIONES' && especialidad === 'jefe';
    const puedeGestionarFichasYPlanes = rolDetectado === 'GERENTE_GENERAL' || especialidad === 'jefe';
    const puedeVerCampana = puedeGestionarFichasYPlanes || especialidad === 'produccion' || rolDetectado === 'PERSONAL_EVENTUAL';

    const propsDeNavegacion = {
        rutaActiva: seccionActual,
        alSeleccionar: setSeccionActual,
        onUpdateUsuario: handleUpdateUsuario,
        usuario: usuarioNormalizado,
        rol: rolDetectado,
        soloLectura: esCliente,
    };

    const rutasPermitidasCliente = ['/home', '/horario', '/horario-compartido', '/catalogo', '/mis-eventos-cliente'];
    const rutaEfectiva = esCliente && !rutasPermitidasCliente.includes(seccionActual)
        ? '/home'
        : seccionActual;

    const renderVistaCentral = () => {
        if (
            rolDetectado === 'PERSONAL_EVENTUAL' &&
            rutasRestringidasPersonalEventual.has(seccionActual)
        ) {
            return (
                <div style={{ padding: '2rem', color: '#721c24', backgroundColor: '#f8d7da', margin: '2rem', borderRadius: '8px' }}>
                    <h2>Acceso Denegado</h2>
                    <p>Esta sección no está disponible para el personal eventual.</p>
                </div>
            );
        }

        switch (rutaEfectiva) {
            case '/eventos':
                return <GestionarEventos {...propsDeNavegacion} />;
            case '/horario':
            case '/horario-compartido':
                return <HorarioCompartidoPagina {...propsDeNavegacion} />;
            case '/personal':
                return <PersonalPagina {...propsDeNavegacion} puedeEditarFicha={puedeGestionarFichasYPlanes} />;
            case '/mis-trabajos':
                if (rolDetectado !== 'PERSONAL_EVENTUAL') {
                    return (
                        <div style={{ padding: '2rem', color: '#721c24', backgroundColor: '#f8d7da', margin: '2rem', borderRadius: '8px' }}>
                            <h2>Acceso Denegado</h2>
                            <p>Esta sección está reservada exclusivamente para el personal eventual.</p>
                        </div>
                    );
                }
                return <MisTrabajosPagina {...propsDeNavegacion} />;
            case '/mis-eventos-cliente':
                if (!esCliente) {
                    return (
                        <div style={{ padding: '2rem', color: '#721c24', backgroundColor: '#f8d7da', margin: '2rem', borderRadius: '8px' }}>
                            <h2>Acceso Denegado</h2>
                            <p>Esta sección está reservada exclusivamente para clientes.</p>
                        </div>
                    );
                }
                return <MisEventosClientePagina />;
            case '/estado-equipos':
            case '/mantenciones':
                return (
                    <EstadoEquiposPagina
                        vistaInicial={seccionActual === '/mantenciones' ? 'mantenciones' : 'estado'}
                    />
                );
            case '/inventario':
                return <InventarioPage />;
            case '/vehiculos':
                return <VehiculoPagina {...propsDeNavegacion} />;
            case '/usuarios':
                if (rolDetectado !== 'GERENTE_GENERAL' && !esJefeOperaciones) {
                    return (
                        <div style={{ padding: '2rem', color: '#721c24', backgroundColor: '#f8d7da', margin: '2rem', borderRadius: '8px' }}>
                            <h2>Acceso Denegado</h2>
                            <p>Esta sección está reservada para Gerencia General y el Jefe de Operaciones.</p>
                        </div>
                    );
                }
                return (
                    <GestionUsuarios
                        {...propsDeNavegacion}
                        soloContratarPersonalEventual={esJefeOperaciones}
                    />
                );
            case '/home':
                return (
                    <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif', maxWidth: '1200px', margin: '0 auto' }}>
                        <div style={{ backgroundColor: '#ffffff', padding: '1.5rem 2rem', borderRadius: '16px', boxShadow: '0 4px 14px rgba(15, 23, 42, 0.06)', border: '1px solid #e2e8f0', marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '0.4rem' }}>
                                    <h1 style={{ color: '#523354', margin: 0, fontSize: '1.75rem' }}>Portal NES Eventos</h1>
                                </div>
                                <p style={{ margin: '0 0 8px 0', color: '#334155', fontSize: '1.05rem' }}>
                                    Bienvenido, <strong>{usuario.nombre || usuario.Nombre || 'Usuario'}</strong>
                                </p>
                                <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem', color: '#64748b', flexWrap: 'wrap' }}>
                                    <span><strong>RUT:</strong> {rutDetectado}</span>
                                    <span><strong>Email:</strong> {usuario.email || 'No especificado'}</span>
                                </div>
                            </div>
                            <button 
                                onClick={handleLogout}
                                style={{ backgroundColor: '#dc2626', color: 'white', border: 'none', padding: '10px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', boxShadow: '0 2px 6px rgba(220, 38, 38, 0.2)' }}
                            >
                                Cerrar Sesión
                            </button>
                        </div>

                        <div style={{ backgroundColor: '#ffffff', padding: '1.5rem', borderRadius: '16px', boxShadow: '0 4px 14px rgba(15, 23, 42, 0.06)', border: '1px solid #e2e8f0' }}>
                            <HorarioCompartidoPagina {...propsDeNavegacion} />
                        </div>
                    </div>
                );
            case '/arrendados':
                return <EquiposArrendadosPagina {...propsDeNavegacion} />;
            case '/catalogo':
            default:
                return <CatalogoPagina {...propsDeNavegacion} puedeGestionarPlanes={puedeGestionarFichasYPlanes} />;
        }
    };

    return (
        <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f1f5f9' }}>
            <Sidebar {...propsDeNavegacion} usuario={usuarioNormalizado} />
            <main style={{ flex: 1, minWidth: 0 }}>
                {puedeVerCampana && (
                    <CampanaAlertas />
                )}

                {renderVistaCentral()}
            </main>
        </div>
    );
}

export default App;