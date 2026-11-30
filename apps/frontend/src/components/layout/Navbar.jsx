import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import {
  Dropdown,
  DropdownToggle,
  DropdownMenu,
  DropdownItem
} from 'reactstrap';

import useCajaEstado from '../../hooks/useCajaEstado.js';
import { canAccessModule } from '../../routes/moduleAccess.js';
import useAlertasStock from '../../hooks/useAlertasStock.js';
import useSucursal from '../../hooks/useSucursal.js';

import SucursalModal from '../sucursal/SucursalModal.jsx';
import { cerrarSesion } from '../../api/auth.js';

import './navbar.css';

// rutas de los modulos
const links = [
  ['/pos', 'POS'],
  ['/inventario', 'Inventario'],
  ['/compras', 'Compras'],
  ['/caja', 'Caja'],
  ['/rrhh', 'RRHH']
];

// obtiene las iniciales del usuario
function obtenerIniciales(nombre) {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(palabra => palabra.charAt(0))
    .join('')
    .toUpperCase() || 'U';
}

// icono del selector de sucursales
function IconoSucursal() {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 9l2-5h14l2 5" />
      <path d="M3 9v2a3 3 0 0 0 6 0V9" />
      <path d="M9 9v2a3 3 0 0 0 6 0V9" />
      <path d="M15 9v2a3 3 0 0 0 6 0V9" />
      <path d="M5 14v7h14v-7" />
      <path d="M10 21v-5h4v5" />
    </svg>
  );
}

// icono de cambio o bloqueo
function IconoPermiso({ permitido }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {permitido ? (
        <>
          <path d="m8 9 4-4 4 4" />
          <path d="m8 15 4 4 4-4" />
        </>
      ) : (
        <>
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </>
      )}
    </svg>
  );
}

export default function Navbar() {

  // estados de los menus
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [perfilAbierto, setPerfilAbierto] = useState(false);
  const [modalSucursal, setModalSucursal] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  // informacion de la sesion y las sucursales
  const {
    usuario,
    sucursalId,
    sucursalAsignadaId,
    nombreSucursal,
    puedeCambiarSucursal,
    consultandoOtraSucursal,
    cambiando
  } = useSucursal();

  // indicadores de caja e inventario
  const caja = useCajaEstado();
  const stock = useAlertasStock();

  const actualizarCaja = caja.refrescar;
  const actualizarStock = stock.recargar;

  // actualiza los indicadores al navegar o cambiar de sucursal
  useEffect(() => {
    if (!usuario || !sucursalId || cambiando) return;

    actualizarCaja();
    actualizarStock();

  }, [
    location.pathname,
    usuario,
    sucursalId,
    cambiando,
    actualizarCaja,
    actualizarStock
  ]);

  // actualiza los indicadores cada 30 segundos
  useEffect(() => {
    if (!usuario || !sucursalId || cambiando) return;

    const intervalo = setInterval(() => {
      actualizarCaja();
      actualizarStock();
    }, 30000);

    return () => clearInterval(intervalo);

  }, [
    usuario,
    sucursalId,
    cambiando,
    actualizarCaja,
    actualizarStock
  ]);

  // cierra los menus cuando se pierde la sesion o el permiso
  useEffect(() => {
    if (!usuario) {
      setPerfilAbierto(false);
      setModalSucursal(false);
    }

    if (!puedeCambiarSucursal) {
      setModalSucursal(false);
    }

  }, [usuario, puedeCambiarSucursal]);

  // cierra los menus al cambiar de modulo
  useEffect(() => {
    setMenuAbierto(false);
    setPerfilAbierto(false);
  }, [location.pathname]);

  // abre el selector si el usuario tiene permiso
  function abrirSelector() {
    if (!usuario || !puedeCambiarSucursal || cambiando) {
      return;
    }

    setPerfilAbierto(false);
    setMenuAbierto(false);
    setModalSucursal(true);
  }

  // cierra el selector
  function cerrarSelector() {
    setModalSucursal(false);
  }

  // abre o cierra el perfil
  function alternarPerfil() {
    if (cambiando) return;

    setPerfilAbierto(anterior => !anterior);
  }

  // cierra la sesion del usuario
  function manejarCerrarSesion() {
    if (cambiando) return;

    cerrarSesion();

    setPerfilAbierto(false);
    setModalSucursal(false);
    setMenuAbierto(false);

    navigate('/login', { replace: true });
  }

  // datos del usuario autenticado
  const nombreUsuario = String(
    usuario?.name ||
    usuario?.nombre ||
    usuario?.email ||
    usuario?.correo ||
    'Usuario'
  );

  const correoUsuario =
    usuario?.email || usuario?.correo || '';

  const rolUsuario = String(
    usuario?.role || usuario?.rol || ''
  );

  const iniciales = obtenerIniciales(nombreUsuario);

  // nombre de la sucursal consultada
  const etiquetaSucursal =
    nombreSucursal ||
    (sucursalId
      ? `Sucursal #${sucursalId}`
      : 'Sin sucursal asignada');

  // nombre de la sucursal laboral
  const etiquetaSucursalLaboral =
    usuario?.assignedBranchName ||
    (!consultandoOtraSucursal && nombreSucursal
      ? nombreSucursal
      : sucursalAsignadaId
        ? `Sucursal #${sucursalAsignadaId}`
        : 'Sin asignación');

  // estado actual de caja
  const estadoCaja =
    cambiando || caja.cargando
      ? 'Consultando caja'
      : caja.error
        ? 'Caja sin conexión'
        : caja.abierta === true
          ? 'Caja abierta'
          : caja.abierta === false
            ? 'Caja cerrada'
            : 'Caja sin datos';

  const claseCaja =
    cambiando || caja.cargando || caja.error
      ? 'estado-neutral'
      : caja.abierta === true
        ? 'estado-abierto'
        : caja.abierta === false
          ? 'estado-cerrado'
          : 'estado-neutral';

  // cantidad de alertas de inventario
  const cantidadAlertas = stock.alertas?.length ?? 0;

  const textoAlertas =
    cambiando || stock.loading
      ? 'Consultando stock'
      : stock.error
        ? 'Stock no disponible'
        : `${cantidadAlertas} ${
            cantidadAlertas === 1 ? 'alerta' : 'alertas'
          } de stock`;

  return (
    <>
      <header className="origenes-navbar">

        <div className="origenes-navbar-contenedor">

          {/* identidad visual */}
          <div className="origenes-marca">
            orígenes<span>.</span>
          </div>

          {/* navegacion principal */}
          <nav
            id="origenes-modulos"
            className={`origenes-nav ${
              menuAbierto ? 'menu-abierto' : ''
            }`}
            aria-label="Módulos del sistema"
          >
            {links.filter(([ruta]) => canAccessModule(ruta, usuario)).map(([ruta, nombre]) => (
              <NavLink
                key={ruta}
                to={ruta}
                className={({ isActive }) =>
                  `origenes-nav-link ${
                    isActive ? 'activo' : ''
                  }`
                }
                onClick={() => setMenuAbierto(false)}
              >
                {nombre}
              </NavLink>
            ))}
          </nav>

          <div className="origenes-navbar-acciones">

            {/* selector de sucursal */}
            {usuario && (
              <button
                type="button"
                className="navbar-sucursal"
                onClick={abrirSelector}
                disabled={!puedeCambiarSucursal || cambiando}
                aria-haspopup={
                  puedeCambiarSucursal ? 'dialog' : undefined
                }
                title={
                  puedeCambiarSucursal
                    ? 'Cambiar sucursal de consulta'
                    : 'Sucursal asignada al empleado'
                }
              >
                <span className="navbar-sucursal-icono">
                  <IconoSucursal />
                </span>

                <span className="navbar-sucursal-info">
                  <small>
                    {consultandoOtraSucursal
                      ? 'SUCURSAL DE CONSULTA'
                      : 'SUCURSAL'}
                  </small>

                  <strong>
                    {cambiando
                      ? 'Cambiando...'
                      : etiquetaSucursal}
                  </strong>
                </span>

                <span className="navbar-sucursal-flecha">
                  <IconoPermiso
                    permitido={puedeCambiarSucursal}
                  />
                </span>
              </button>
            )}

            {/* perfil del usuario */}
            {usuario ? (
              <Dropdown
                isOpen={perfilAbierto}
                toggle={alternarPerfil}
                className="origenes-perfil"
              >
                <DropdownToggle
                  tag="button"
                  type="button"
                  className="origenes-perfil-boton"
                  aria-label="Abrir menú de usuario"
                  disabled={cambiando}
                >
                  <span className="origenes-avatar">
                    {iniciales}
                  </span>
                </DropdownToggle>

                <DropdownMenu
                  end
                  className="origenes-perfil-menu"
                >
                  {/* datos del usuario */}
                  <div className="origenes-perfil-datos">

                    <strong>{nombreUsuario}</strong>

                    {correoUsuario && (
                      <span>{correoUsuario}</span>
                    )}

                    {rolUsuario && (
                      <span className="origenes-perfil-rol">
                        {rolUsuario}
                      </span>
                    )}

                  </div>

                  <DropdownItem divider />

                  {/* sucursal laboral */}
                  <div className="origenes-perfil-sucursal">
                    <small>Sucursal laboral</small>
                    <strong>
                      {etiquetaSucursalLaboral}
                    </strong>
                  </div>

                  <DropdownItem divider />

                  {/* cierre de sesion */}
                  <DropdownItem
                    className="origenes-cerrar-sesion"
                    onClick={manejarCerrarSesion}
                    disabled={cambiando}
                  >
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M10 17l5-5-5-5" />
                      <path d="M15 12H3" />
                      <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
                    </svg>

                    Cerrar sesión
                  </DropdownItem>

                </DropdownMenu>
              </Dropdown>
            ) : (
              <button
                type="button"
                className="origenes-iniciar-sesion"
                onClick={() => navigate('/login')}
              >
                Iniciar sesión
              </button>
            )}

            {/* menu para pantallas pequeñas */}
            <button
              type="button"
              className="origenes-menu-movil"
              onClick={() =>
                setMenuAbierto(anterior => !anterior)
              }
              aria-label="Abrir o cerrar navegación"
              aria-expanded={menuAbierto}
              aria-controls="origenes-modulos"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {menuAbierto ? (
                  <>
                    <path d="m6 6 12 12" />
                    <path d="M18 6 6 18" />
                  </>
                ) : (
                  <>
                    <path d="M4 6h16" />
                    <path d="M4 12h16" />
                    <path d="M4 18h16" />
                  </>
                )}
              </svg>
            </button>

          </div>

        </div>

      </header>

      {/* indicadores fuera de la barra de navegacion */}
      {usuario && sucursalId && (
        <div className="origenes-indicadores">

          {canAccessModule('/caja', usuario) && <div className="origenes-indicador">
            <span
              className={`origenes-estado-punto ${claseCaja}`}
              aria-hidden="true"
            />
            <span>{estadoCaja}</span>
          </div>}

          <div className="origenes-indicador">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
              <path d="M10 21h4" />
            </svg>

            <span>{textoAlertas}</span>
          </div>

        </div>
      )}

      {/* modal de sucursales */}
      {usuario && puedeCambiarSucursal && (
        <SucursalModal
          isOpen={modalSucursal}
          toggle={cerrarSelector}
        />
      )}
    </>
  );
}
