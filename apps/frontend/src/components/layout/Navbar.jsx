import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import {
  Dropdown,
  DropdownToggle,
  DropdownMenu,
  DropdownItem
} from 'reactstrap';

import useCajaEstado from '../../hooks/useCajaEstado.js';
import useAlertasStock from '../../hooks/useAlertasStock.js';
import useSucursal from '../../hooks/useSucursal.js';

import SucursalModal from '../sucursal/SucursalModal.jsx';
import { cerrarSesion } from '../../api/auth.js';

import {
  tienePermiso,
  puedeConsultarCaja,
  puedeConsultarStock
} from '../../utils/permisos.js';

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

// actualiza el indicador al navegar y cada 30 segundos
function useActualizarIndicador(usuario, sucursalId, cambiando, actualizar) {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!usuario || !sucursalId || cambiando) return;
    actualizar();
  }, [pathname, usuario, sucursalId, cambiando, actualizar]);

  useEffect(() => {
    if (!usuario || !sucursalId || cambiando) return;
    const intervalo = setInterval(() => actualizar(), 30000);
    return () => clearInterval(intervalo);
  }, [usuario, sucursalId, cambiando, actualizar]);
}

// solo se monta cuando el usuario puede consultar caja
// Indicador de caja y selector de turnos para ventas.
function IndicadorCaja({ usuario, sucursalId, cambiando }) {
  const caja = useCajaEstado();

  const [selectorAbierto, setSelectorAbierto] =
    useState(false);

  useActualizarIndicador(
    usuario,
    sucursalId,
    cambiando,
    caja.refrescar
  );

  const esAdmin =
    String(usuario?.role ?? '').toLowerCase() === 'admin';

  const turnos = caja.turnosVenta ?? [];
  const seleccionado = caja.turnoVenta;

  const hayTurnos = turnos.length > 0;

  // Cierra el selector al cambiar de sucursal.
  useEffect(() => {
    setSelectorAbierto(false);
  }, [sucursalId, cambiando]);

  const estadoCaja =
    cambiando || caja.cargando
      ? 'Consultando caja'
      : caja.error
        ? 'Caja sin conexión'
        : hayTurnos
          ? seleccionado
            ? 'Caja abierta'
            : 'Seleccionar caja'
          : caja.abierta === null
            ? 'Caja sin datos'
            : 'Caja cerrada';

  const claseCaja =
    cambiando || caja.cargando || caja.error
      ? 'estado-neutral'
      : hayTurnos
        ? 'estado-abierto'
        : caja.abierta === null
          ? 'estado-neutral'
          : 'estado-cerrado';

  const puedeSeleccionar =
    esAdmin &&
    turnos.length > 1 &&
    !cambiando &&
    !caja.cargando &&
    !caja.error;

  // Solo muestra el selector si hay varios turnos disponibles.
  if (puedeSeleccionar) {
    return (
      <Dropdown
        isOpen={selectorAbierto}
        toggle={() =>
          setSelectorAbierto(anterior => !anterior)
        }
      >
        <DropdownToggle
          tag="button"
          type="button"
          className="origenes-indicador bg-transparent border-0"
        >
          <span
            className={`origenes-estado-punto ${claseCaja}`}
            aria-hidden="true"
          />

          <span>
            {seleccionado
              ? `Caja ${seleccionado.numeroCaja ?? seleccionado.cajaId} abierta`
              : 'Seleccionar caja'}
          </span>

          <span aria-hidden="true">⌄</span>
        </DropdownToggle>

        <DropdownMenu end>
          <DropdownItem header>
            Turnos disponibles
          </DropdownItem>

          {turnos.map(turno => (
            <DropdownItem
              key={turno.id}
              active={seleccionado?.id === turno.id}
              onClick={() =>
                caja.seleccionarTurnoVenta(turno.id)
              }
            >
              Caja {turno.numeroCaja ?? turno.cajaId}
              {' - '}
              {turno.cajeroNombre || 'Empleado'}
              {turno.propio ? ' (Turno propio)' : ''}
            </DropdownItem>
          ))}
        </DropdownMenu>
      </Dropdown>
    );
  }

  return (
    <div
      className="origenes-indicador"
      title={
        seleccionado
          ? `Responsable: ${seleccionado.cajeroNombre ?? 'Empleado'}`
          : undefined
      }
    >
      <span
        className={`origenes-estado-punto ${claseCaja}`}
        aria-hidden="true"
      />

      <span>{estadoCaja}</span>
    </div>
  );
}

// solo se monta cuando el usuario puede consultar stock
function IndicadorStock({ usuario, sucursalId, cambiando }) {
  const stock = useAlertasStock();
  useActualizarIndicador(usuario, sucursalId, cambiando, stock.recargar);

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

  // permisos del usuario para navegar y consultar indicadores
  const linksPermitidos = links.filter(
    ([ruta]) => tienePermiso(usuario, ruta)
  );
  const mostrarCaja = puedeConsultarCaja(usuario);
  const mostrarStock = puedeConsultarStock(usuario);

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

  return (
    <>
      <header className="origenes-navbar">

        <div className="origenes-navbar-contenedor">

          {/* identidad visual */}
          <div className="origenes-marca">
            orígenes<span>.</span>
            <small className="origenes-marca-eslogan">
              De nuestra tierra, a tu mesa.
            </small>
          </div>

          {/* navegacion principal */}
          <nav
            id="origenes-modulos"
            className={`origenes-nav ${
              menuAbierto ? 'menu-abierto' : ''
            }`}
            aria-label="Módulos del sistema"
          >
            {linksPermitidos.map(([ruta, nombre]) => (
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

                  <DropdownItem onClick={() => navigate('/cambiar-password')}>
                    Cambiar contraseña
                  </DropdownItem>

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
      {usuario && sucursalId && (mostrarCaja || mostrarStock) && (
        <div className="origenes-indicadores">
          {mostrarCaja && (
            <IndicadorCaja usuario={usuario} sucursalId={sucursalId} cambiando={cambiando} />
          )}
          {mostrarStock && (
            <IndicadorStock usuario={usuario} sucursalId={sucursalId} cambiando={cambiando} />
          )}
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
