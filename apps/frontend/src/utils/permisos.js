// roles que pueden acceder a cada modulo
export const PERMISOS_MODULOS = {
  '/pos': ['ADMIN', 'GERENTE', 'CAJERO'],

  '/inventario': [
    'ADMIN',
    'GERENTE',
    'CAJERO',
    'BODEGA',
    'COMPRAS',
    //'RRHH'
  ],

  '/compras': ['ADMIN', 'GERENTE', 'COMPRAS'],

  '/caja': ['ADMIN', 'GERENTE', 'CAJERO'],

  '/rrhh': ['ADMIN', 'RRHH']
};

// pagina de inicio segun las funciones del usuario
const RUTAS_INICIALES = {
  ADMIN: '/pos',
  GERENTE: '/pos',
  CAJERO: '/pos',
  BODEGA: '/inventario',
  COMPRAS: '/compras',
  RRHH: '/rrhh'
};

// obtiene el rol del usuario
export function obtenerRol(usuario) {
  return String(
    usuario?.role || usuario?.rol || ''
  ).trim().toUpperCase();
}

// verifica si el usuario tiene alguno de los roles permitidos
export function tieneRol(usuario, roles) {
  return roles.includes(obtenerRol(usuario));
}

// verifica el acceso a un modulo
export function tienePermiso(usuario, ruta) {
  return tieneRol(
    usuario,
    PERMISOS_MODULOS[ruta] ?? []
  );
}

// obtiene la pagina inicial del usuario
export function obtenerRutaInicial(usuario) {
  return RUTAS_INICIALES[obtenerRol(usuario)] ?? null;
}

// permisos para consultar los indicadores
export function puedeConsultarCaja(usuario) {
  return tienePermiso(usuario, '/caja');
}

export function puedeConsultarStock(usuario) {
  return tienePermiso(usuario, '/inventario');
}

// permisos para administrar el inventario
export function puedeAdministrarInventario(usuario) {
  return tieneRol(usuario, ['ADMIN', 'GERENTE']);
}

// permisos para registrar movimientos de inventario
export function puedeAjustarInventario(usuario) {
  return tieneRol(usuario, ['ADMIN', 'GERENTE', 'BODEGA']);
}

// permisos para administrar productos y recetas
export function puedeAdministrarProductos(usuario) {
  return tieneRol(usuario, ['ADMIN', 'GERENTE']);
}

// permisos para anular ventas
export function puedeAnularVentas(usuario) {
  return tieneRol(usuario, ['ADMIN', 'GERENTE']);
}